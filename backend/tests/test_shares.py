from datetime import datetime, timedelta, timezone

import pytest

from routes import documents, public
from services import share_service, storage_service

A, B = "aaaaaaaa-0000-0000-0000-00000000000a", "bbbbbbbb-0000-0000-0000-00000000000b"


@pytest.fixture
def client_a(make_client):
    return make_client(documents.router, "/api/documents", user_id=A)


@pytest.fixture
def client_b(make_client):
    return make_client(documents.router, "/api/documents", user_id=B)


@pytest.fixture
def anon(make_client):
    """The public route, called without signing in."""
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()
    app.include_router(public.router, prefix="/api/public")
    return TestClient(app)


def add(user=A, content="# Shared\n\nHello <script>alert(1)</script>"):
    return storage_service.save_document("Report", "Business Report", "t", "professional", content, user)


def share(client, doc, days=None):
    res = client.post(f"/api/documents/{doc['id']}/shares", json={"expires_in_days": days})
    assert res.status_code == 201, res.text
    return res.json()


def token_of(created):
    return created["path"].removeprefix("/s/")


def read(anon, token):
    return anon.get(f"/api/public/shares/{token}")


# ---------------------------------------------------------------- creating


def test_the_token_is_random_long_and_only_its_hash_is_stored(db, client_a):
    doc = add()
    created = share(client_a, doc)
    token = token_of(created)
    assert len(token) >= 43 and created["url"].endswith(created["path"])
    [row] = db.tables["document_shares"]
    assert row["token_hash"] == share_service.hash_token(token) and token not in str(row)
    assert share(client_a, doc)["path"] != created["path"]


def test_the_listing_never_contains_a_token_or_a_hash(db, client_a):
    doc = add()
    share(client_a, doc, 7)
    [item] = client_a.get(f"/api/documents/{doc['id']}/shares").json()
    assert set(item) == {"id", "created_at", "expires_at", "last_viewed_at", "views"} and item["expires_at"]


def test_expiry_choices_and_the_five_link_limit(db, client_a):
    doc = add()
    for bad in (1, 14, 365, 0):
        assert client_a.post(f"/api/documents/{doc['id']}/shares", json={"expires_in_days": bad}).status_code == 422
    for _ in range(5):
        share(client_a, doc)
    res = client_a.post(f"/api/documents/{doc['id']}/shares", json={"expires_in_days": None})
    assert res.status_code == 409 and "at most 5" in res.json()["detail"]


def test_a_revoked_link_frees_a_place(db, client_a):
    doc = add()
    links = [share(client_a, doc) for _ in range(5)]
    assert client_a.delete(f"/api/documents/{doc['id']}/shares/{links[0]['id']}").status_code == 204
    share(client_a, doc)


# ---------------------------------------------------------------- reading


def test_a_link_shows_the_current_text_and_counts_views(db, client_a, anon):
    doc = add(content="# First")
    token = token_of(share(client_a, doc))
    assert read(anon, token).json()["content"] == "# First"
    client_a.put(f"/api/documents/{doc['id']}/content", json={"content": "# Second", "base_version": 1})
    body = read(anon, token).json()
    assert body == {"title": "Report", "content": "# Second", "updated_at": body["updated_at"]}
    [item] = client_a.get(f"/api/documents/{doc['id']}/shares").json()
    assert item["views"] == 2 and item["last_viewed_at"]


def test_what_a_reader_gets_has_no_account_information(db, client_a, anon):
    doc = add()
    body = read(anon, token_of(share(client_a, doc))).json()
    assert set(body) == {"title", "content", "updated_at"}
    assert A not in str(body) and "email" not in str(body)


def test_the_response_is_never_cached_or_indexed(db, client_a, anon):
    doc = add()
    ok = read(anon, token_of(share(client_a, doc)))
    missing = read(anon, "x" * 43)
    for res in (ok, missing):
        assert res.headers["x-robots-tag"] == "noindex, nofollow"
        assert res.headers["referrer-policy"] == "no-referrer"
        assert res.headers["cache-control"] == "private, no-store"


def test_unknown_revoked_expired_and_malformed_links_look_exactly_alike(db, client_a, anon):
    doc = add()
    live = share(client_a, doc)
    revoked = share(client_a, doc)
    expiring = share(client_a, doc, 7)
    client_a.delete(f"/api/documents/{doc['id']}/shares/{revoked['id']}")
    for row in db.tables["document_shares"]:
        if row["id"] == expiring["id"]:
            row["expires_at"] = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()
    assert read(anon, token_of(live)).status_code == 200
    bodies = set()
    for token in ("A" * 43, token_of(revoked), token_of(expiring), "short", "a/b" * 20, "%00" * 20):
        res = read(anon, token)
        assert res.status_code == 404, token
        bodies.add(res.text)
    assert len(bodies) == 1


def test_revoking_takes_effect_at_once(db, client_a, anon):
    doc = add()
    link = share(client_a, doc)
    assert read(anon, token_of(link)).status_code == 200
    client_a.delete(f"/api/documents/{doc['id']}/shares/{link['id']}")
    assert read(anon, token_of(link)).status_code == 404
    assert client_a.get(f"/api/documents/{doc['id']}/shares").json() == []


def test_deleting_the_document_removes_its_links(db, client_a, anon):
    doc = add()
    token = token_of(share(client_a, doc))
    client_a.delete(f"/api/documents/{doc['id']}")
    assert db.tables["document_shares"] == [] and read(anon, token).status_code == 404


def test_reads_are_limited_per_address(db, client_a, anon):
    doc = add()
    token = token_of(share(client_a, doc))
    codes = [read(anon, token).status_code for _ in range(61)]
    assert codes[:60] == [200] * 60 and codes[60] == 429
    other = anon.get(f"/api/public/shares/{token}", headers={"x-forwarded-for": "203.0.113.9"})
    assert other.status_code == 200  # another address is not affected


# ---------------------------------------------------------------- ownership


def test_only_the_owner_can_make_list_or_revoke_links(db, client_a, client_b, anon):
    doc = add()
    link = share(client_a, doc)
    i = doc["id"]
    assert client_b.post(f"/api/documents/{i}/shares", json={"expires_in_days": None}).status_code == 404
    assert client_b.get(f"/api/documents/{i}/shares").status_code == 404
    assert client_b.delete(f"/api/documents/{i}/shares/{link['id']}").status_code == 404
    assert read(anon, token_of(link)).status_code == 200  # still works, still the owner's
    other = add(user=B)
    assert client_b.delete(f"/api/documents/{other['id']}/shares/{link['id']}").status_code == 404
