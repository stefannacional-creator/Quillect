"""GET /api/account/export and DELETE /api/account (QUI-024)."""

import base64
import csv
import io
import json
import time
import zipfile

import pytest

from routes import account
from services import storage_service

A, B = "aaaaaaaa-0000-0000-0000-00000000000a", "bbbbbbbb-0000-0000-0000-00000000000b"
BUCKET = storage_service.BUCKET_NAME


def jwt(**claims) -> str:
    def part(data):
        return base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip("=")
    return f"{part({'alg': 'HS256'})}.{part(claims)}.signature"


def fresh_token():
    return jwt(iat=int(time.time()), amr=[{"method": "password", "timestamp": int(time.time()) - 30}])


def headers(token=None):
    return {"Authorization": f"Bearer {token or fresh_token()}"}


@pytest.fixture(autouse=True)
def reset_cooldown():
    account._last_export.clear()
    yield
    account._last_export.clear()


@pytest.fixture
def client_a(make_client):
    return make_client(account.router, "/api/account", user_id=A, email="ada@example.com")


@pytest.fixture
def client_b(make_client):
    return make_client(account.router, "/api/account", user_id=B, email="bob@example.com")


def save(user, title, content="# body"):
    return storage_service.save_document(title, "Report", "topic", "professional", content, user)


def seed_user(db, user, n_docs=2):
    docs = [save(user, f"Doc {i}", f"# {user[:4]} document {i}") for i in range(n_docs)]
    db.seed("usage_logs", {"user_id": user, "provider": "groq", "model": "m", "input_tokens": 10,
                           "output_tokens": 5, "total_tokens": 15, "estimated_cost_usd": 0.001,
                           "created_at": "2026-11-01T10:00:00+00:00", "document_id": docs[0]["id"]})
    db.seed("user_settings", {"user_id": user, "display_name": f"name-{user[:4]}"})
    db.seed("user_plans", {"user_id": user, "plan": "free", "status": "active"})
    return docs


def zip_of(response) -> zipfile.ZipFile:
    return zipfile.ZipFile(io.BytesIO(response.content))


# ---------------------------------------------------------------- export


def test_export_contains_the_callers_data_and_nobody_elses(db, client_a):
    seed_user(db, A)
    seed_user(db, B)
    res = client_a.get("/api/account/export")
    assert res.status_code == 200 and res.headers["content-type"] == "application/zip"
    assert res.headers["content-disposition"] == 'attachment; filename="quillect-export.zip"'

    archive = zip_of(res)
    names = archive.namelist()
    assert {"profile.json", "settings.json", "usage.csv", "documents/index.json"} <= set(names)
    assert json.loads(archive.read("profile.json"))["email"] == "ada@example.com"
    settings = json.loads(archive.read("settings.json"))
    assert settings["display_name"] == "name-aaaa" and "user_id" not in settings
    docs = [n for n in names if n.startswith("documents/") and n.endswith(".md")]
    assert len(docs) == 2
    assert all(b"aaaa document" in archive.read(n) for n in docs)
    assert b"bbbb" not in b"".join(archive.read(n) for n in names)

    rows = list(csv.DictReader(io.StringIO(archive.read("usage.csv").decode())))
    assert len(rows) == 1 and rows[0]["total_tokens"] == "15"
    index = json.loads(archive.read("documents/index.json"))
    assert {e["title"] for e in index} == {"Doc 0", "Doc 1"}


def test_documents_with_the_same_title_get_different_file_names(db, client_a):
    save(A, "Same title", "# one")
    save(A, "Same title", "# two")
    names = [n for n in zip_of(client_a.get("/api/account/export")).namelist() if n.endswith(".md")]
    assert len(names) == len(set(names)) == 2


def test_titles_are_made_safe_for_file_names(db, client_a):
    save(A, "../../etc/passwd & <script>", "# x")
    [name] = [n for n in zip_of(client_a.get("/api/account/export")).namelist() if n.endswith(".md")]
    assert name.startswith("documents/etc-passwd-script-") and ".." not in name


def test_an_unreadable_document_is_listed_not_fatal(db, client_a):
    ok, broken = save(A, "Fine"), save(A, "Broken")
    path = next(r["storage_path"] for r in db.tables["documents"] if r["id"] == broken["id"])
    db.storage.buckets[BUCKET].pop(path)
    archive = zip_of(client_a.get("/api/account/export"))
    assert any(n.endswith(".md") for n in archive.namelist())
    assert "Broken" in archive.read("not-exported.txt").decode() and ok["title"] not in archive.read("not-exported.txt").decode()


def test_export_pages_through_more_than_one_page_of_usage(db, client_a, monkeypatch):
    from services import account_service
    monkeypatch.setattr(account_service, "_PAGE", 3)
    for i in range(8):
        db.seed("usage_logs", {"user_id": A, "provider": "g", "model": "m", "total_tokens": i,
                               "created_at": f"2026-11-0{i + 1}T10:00:00+00:00"})
    rows = list(csv.DictReader(io.StringIO(zip_of(client_a.get("/api/account/export")).read("usage.csv").decode())))
    assert [r["total_tokens"] for r in rows] == [str(i) for i in range(8)]


def test_a_second_export_within_a_minute_is_429(db, client_a):
    assert client_a.get("/api/account/export").status_code == 200
    res = client_a.get("/api/account/export")
    assert res.status_code == 429 and int(res.headers["retry-after"]) > 0
    assert "wait" in res.json()["detail"]


def test_the_limit_is_per_user_and_ends(db, client_a, client_b, monkeypatch):
    client_a.get("/api/account/export")
    assert client_b.get("/api/account/export").status_code == 200
    monkeypatch.setattr(account, "EXPORT_COOLDOWN_SECONDS", 0)
    assert client_a.get("/api/account/export").status_code == 200


def test_a_failed_export_does_not_start_the_wait(db, client_a):
    seed_user(db, A)
    db.fail_tables.add("usage_logs")
    assert client_a.get("/api/account/export").status_code == 502
    db.fail_tables.clear()
    assert client_a.get("/api/account/export").status_code == 200


# ---------------------------------------------------------------- delete


def delete(client, email="ada@example.com", token=None):
    return client.request("DELETE", "/api/account", json={"confirm_email": email}, headers=headers(token))


def test_deleting_removes_everything_of_the_callers_and_nothing_of_anyone_elses(db, client_a):
    seed_user(db, A)
    seed_user(db, B)
    db.storage.from_(BUCKET).upload(f"{A}/stray-file.md", b"orphan")   # a file no row points to

    assert delete(client_a).status_code == 204

    for table in ("documents", "usage_logs", "user_settings", "user_plans"):
        assert all(r["user_id"] != A for r in db.tables[table]), table
        assert any(r["user_id"] == B for r in db.tables[table]), f"{table} lost B's rows"
    assert not any(p.startswith(f"{A}/") for p in db.storage.buckets[BUCKET])
    assert sum(p.startswith(f"{B}/") for p in db.storage.buckets[BUCKET]) == 2
    assert db.auth.admin.deleted == [A]


def test_the_typed_email_must_match_case_and_spaces_aside(db, client_a):
    seed_user(db, A)
    assert delete(client_a, "someone@else.com").status_code == 400
    assert delete(client_a, "").status_code == 400
    assert db.auth.admin.deleted == [] and len(db.tables["documents"]) == 2
    assert delete(client_a, "  ADA@Example.com ").status_code == 204


def test_an_old_sign_in_needs_signing_in_again(db, client_a):
    seed_user(db, A)
    old = jwt(iat=int(time.time()) - 30, amr=[{"method": "password", "timestamp": int(time.time()) - 3600}])
    res = delete(client_a, token=old)
    assert res.status_code == 403 and res.json()["detail"] == "reauth_required"
    assert db.auth.admin.deleted == [] and len(db.tables["documents"]) == 2


def test_a_refreshed_token_does_not_hide_an_old_sign_in(db, client_a):
    # iat is brand new (the session was just refreshed) but the password sign-in was a day ago
    token = jwt(iat=int(time.time()), amr=[{"method": "password", "timestamp": int(time.time()) - 86400}])
    assert delete(client_a, token=token).status_code == 403


def test_without_amr_the_token_age_is_used_and_a_missing_claim_fails_closed(db, client_a):
    assert delete(client_a, token=jwt(iat=int(time.time()) - 60)).status_code == 204
    assert delete(client_a, token=jwt(iat=int(time.time()) - 7200)).status_code == 403
    assert delete(client_a, token=jwt(sub="x")).status_code == 403
    assert delete(client_a, token="not-a-jwt").status_code == 403


def test_the_newest_sign_in_counts_when_there_are_several(db, client_a):
    now = int(time.time())
    token = jwt(iat=now, amr=[{"method": "password", "timestamp": now - 86400},
                              {"method": "otp", "timestamp": now - 20}])
    assert delete(client_a, token=token).status_code == 204


def test_without_billing_configured_a_subscription_blocks_deletion(db, client_a, monkeypatch):
    for name in ("STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "FRONTEND_URL"):
        monkeypatch.delenv(name, raising=False)
    seed_user(db, A)
    db.tables["user_plans"][0].update(plan="pro", stripe_subscription_id="sub_123")
    res = delete(client_a)
    assert res.status_code == 409 and "subscription" in res.json()["detail"].lower()
    assert db.auth.admin.deleted == [] and len(db.tables["documents"]) == 2


def test_a_failed_storage_step_keeps_the_data_and_a_retry_finishes(db, client_a):
    seed_user(db, A)
    db.storage.fail.add("remove")
    assert delete(client_a).status_code == 502
    assert len(db.tables["documents"]) == 2 and db.auth.admin.deleted == []   # nothing half-deleted
    db.storage.fail.clear()
    assert delete(client_a).status_code == 204
    assert db.tables["documents"] == [] and db.auth.admin.deleted == [A]


def test_a_failed_login_removal_is_repeatable(db, client_a):
    seed_user(db, A)
    db.auth.admin.fail = True
    assert delete(client_a).status_code == 502
    assert db.tables["documents"] == []          # the data is already gone
    db.auth.admin.fail = False
    assert delete(client_a).status_code == 204 and db.auth.admin.deleted == [A]


def test_more_than_a_hundred_files_are_all_removed(db, client_a):
    for i in range(130):
        db.storage.from_(BUCKET).upload(f"{A}/file-{i:03}.md", b"x")
    assert delete(client_a).status_code == 204
    assert not any(p.startswith(f"{A}/") for p in db.storage.buckets[BUCKET])


def test_the_body_is_required(db, client_a):
    assert client_a.request("DELETE", "/api/account", headers=headers()).status_code == 422
