import base64

import pytest

from routes.documents import router
from services import storage_service

BUCKET = storage_service.BUCKET_NAME
A, B = "aaaaaaaa-0000-0000-0000-00000000000a", "bbbbbbbb-0000-0000-0000-00000000000b"


@pytest.fixture
def client_a(make_client):
    return make_client(router, "/api/documents", user_id=A)


@pytest.fixture
def client_b(make_client):
    return make_client(router, "/api/documents", user_id=B)


def add(user_id, title="Q3 report", content="# Hello", created_at=None, **extra):
    """Save a document through the service, optionally with a fixed timestamp."""
    doc = storage_service.save_document(title, "Business Report", "topic", "professional",
                                        content, user_id)
    if created_at:
        from conftest import FAKE_DB
        FAKE_DB.table("documents").update({"created_at": created_at}).eq("id", doc["id"]).execute()
        doc["created_at"] = created_at
    return doc


# ---------------------------------------------------------------- saving


def test_save_stores_the_file_in_the_owners_folder_and_hides_the_path(db):
    doc = add(A, "Q3 report")
    row = db.tables["documents"][0]
    assert row["storage_path"].startswith(f"{A}/q3-report_") and row["storage_path"].endswith(".md")
    assert row["storage_path"] in db.storage.buckets[BUCKET]
    assert db.storage.buckets[BUCKET][row["storage_path"]] == b"# Hello"
    assert set(doc) == {"id", "title", "document_type", "topic", "style", "file_size", "created_at",
                    "version", "updated_at", "pdf_template", "favorite", "tags"}


def test_a_failed_insert_does_not_leave_an_orphan_file(db):
    db.fail_tables.add("documents")
    with pytest.raises(RuntimeError):
        add(A)
    assert db.storage.buckets[BUCKET] == {}


def test_a_title_with_no_letters_still_gets_a_file_name(db):
    add(A, "???")
    assert db.tables["documents"][0]["file_name"].startswith("document_")


# ---------------------------------------------------------------- list


def test_list_returns_only_the_callers_documents_newest_first(db, client_a):
    add(A, "old", created_at="2026-11-01T10:00:00+00:00")
    add(A, "new", created_at="2026-11-02T10:00:00+00:00")
    add(B, "someone elses")
    body = client_a.get("/api/documents").json()
    assert [d["title"] for d in body["items"]] == ["new", "old"]
    assert body["next_cursor"] is None


def test_pagination_walks_every_document_once(db, client_a):
    for day in (1, 2, 3, 4, 5):
        add(A, f"doc {day}", created_at=f"2026-11-0{day}T10:00:00+00:00")
    first = client_a.get("/api/documents?limit=2").json()
    second = client_a.get(f"/api/documents?limit=2&cursor={first['next_cursor']}").json()
    third = client_a.get(f"/api/documents?limit=2&cursor={second['next_cursor']}").json()
    titles = [d["title"] for page in (first, second, third) for d in page["items"]]
    assert titles == ["doc 5", "doc 4", "doc 3", "doc 2", "doc 1"]
    assert third["next_cursor"] is None


def test_limit_is_clamped(db, client_a):
    add(A, "one")
    add(A, "two")
    assert len(client_a.get("/api/documents?limit=0").json()["items"]) == 1
    assert len(client_a.get("/api/documents?limit=100000").json()["items"]) == 2


@pytest.mark.parametrize("cursor", [
    "%%%", "not-base64!", base64.urlsafe_b64encode(b"not a timestamp").decode(), "====",
])
def test_garbage_cursor_is_a_422(db, client_a, cursor):
    assert client_a.get("/api/documents", params={"cursor": cursor}).status_code == 422


def test_search_is_case_insensitive_and_wildcards_are_literal(db, client_a):
    add(A, "Quarterly REPORT")
    add(A, "100% done")
    add(A, "a_b")
    add(A, "axb")
    titles = lambda q: [d["title"] for d in client_a.get("/api/documents", params={"q": q}).json()["items"]]  # noqa: E731
    assert titles("report") == ["Quarterly REPORT"]
    assert titles("%") == ["100% done"]          # a literal percent sign, not "match everything"
    assert titles("a_b") == ["a_b"]              # underscore does not match the x in "axb"
    assert titles("   ") != []                   # blank search = no filter


def test_search_never_crosses_users(db, client_a):
    add(B, "secret report")
    assert client_a.get("/api/documents", params={"q": "secret"}).json()["items"] == []


# ---------------------------------------------------------------- get


def test_get_returns_the_content(db, client_a):
    doc = add(A, content="# Body text")
    body = client_a.get(f"/api/documents/{doc['id']}").json()
    assert body["content"] == "# Body text" and body["title"] == "Q3 report"


def test_another_users_document_is_a_404_not_a_leak(db, client_a, client_b):
    doc = add(A)
    unknown = client_b.get("/api/documents/00000000-0000-0000-0000-000000000000")
    foreign = client_b.get(f"/api/documents/{doc['id']}")
    assert foreign.status_code == 404 and foreign.json() == unknown.json()


def test_malformed_id_is_rejected(client_a):
    assert client_a.get("/api/documents/not-a-uuid").status_code == 422


def test_legacy_rows_without_a_storage_path_are_still_readable(db, client_a):
    db.storage.from_(BUCKET).upload("legacy_ab12cd34.md", b"# Old one")
    db.seed("documents", {"id": "11111111-1111-1111-1111-111111111111", "user_id": A,
                          "title": "Legacy", "document_type": "x", "topic": "t", "style": "s",
                          "file_name": "legacy_ab12cd34.md", "file_size": 9})
    body = client_a.get("/api/documents/11111111-1111-1111-1111-111111111111").json()
    assert body["content"] == "# Old one"


def test_missing_object_is_a_502_not_a_crash(db, client_a):
    doc = add(A)
    db.storage.buckets[BUCKET].clear()
    assert client_a.get(f"/api/documents/{doc['id']}").status_code == 502


# ---------------------------------------------------------------- rename


def test_rename_trims_and_keeps_the_file(db, client_a):
    doc = add(A)
    before = db.tables["documents"][0]["storage_path"]
    res = client_a.patch(f"/api/documents/{doc['id']}", json={"title": "  New name  "})
    assert res.status_code == 200 and res.json()["title"] == "New name"
    assert db.tables["documents"][0]["storage_path"] == before


@pytest.mark.parametrize("title", ["", "   ", "x" * 201])
def test_rename_rejects_empty_and_overlong_titles(db, client_a, title):
    doc = add(A)
    assert client_a.patch(f"/api/documents/{doc['id']}", json={"title": title}).status_code == 422


def test_cannot_rename_someone_elses_document(db, client_a, client_b):
    doc = add(A, "Mine")
    assert client_b.patch(f"/api/documents/{doc['id']}", json={"title": "Hacked"}).status_code == 404
    assert db.tables["documents"][0]["title"] == "Mine"


# ---------------------------------------------------------------- delete


def test_delete_removes_the_file_and_the_row_then_404s(db, client_a):
    doc = add(A)
    assert client_a.delete(f"/api/documents/{doc['id']}").status_code == 204
    assert db.tables["documents"] == [] and db.storage.buckets[BUCKET] == {}
    assert client_a.delete(f"/api/documents/{doc['id']}").status_code == 404


def test_if_the_file_cannot_be_deleted_the_row_is_kept(db, client_a):
    doc = add(A)
    db.storage.fail.add("remove")
    assert client_a.delete(f"/api/documents/{doc['id']}").status_code == 502
    assert len(db.tables["documents"]) == 1 and len(db.storage.buckets[BUCKET]) == 1


def test_cannot_delete_someone_elses_document(db, client_a, client_b):
    doc = add(A)
    assert client_b.delete(f"/api/documents/{doc['id']}").status_code == 404
    assert len(db.tables["documents"]) == 1 and len(db.storage.buckets[BUCKET]) == 1


# ---------------------------------------------------------------- download


def test_download_markdown(db, client_a):
    doc = add(A, "Q3 report", content="# Hello")
    res = client_a.get(f"/api/documents/{doc['id']}/download")
    assert res.status_code == 200 and res.content == b"# Hello"
    assert res.headers["content-type"].startswith("text/markdown")
    assert res.headers["content-disposition"] == 'attachment; filename="Q3 report.md"'


def test_download_pdf_is_built_from_the_stored_markdown(db, client_a):
    doc = add(A, content="# Hello")
    res = client_a.get(f"/api/documents/{doc['id']}/download?format=pdf")
    assert res.headers["content-type"] == "application/pdf"
    assert res.content == b"%PDF-fake:# Hello"


def test_download_pdf_uses_the_stored_style_and_type(db, client_a):
    from conftest import _pdf
    doc = add(A, content="# Hello")
    client_a.get(f"/api/documents/{doc['id']}/download?format=pdf")
    assert _pdf.calls[-1] == ("professional", "Business Report", None)


def test_download_filename_is_ascii_safe(db, client_a):
    doc = add(A, 'Отчёт "Q3"/..\\x')
    res = client_a.get(f"/api/documents/{doc['id']}/download")
    assert res.status_code == 200
    assert res.headers["content-disposition"] == 'attachment; filename="Q3x.md"'
    assert client_a.get(f"/api/documents/{add(A, 'Отчёт')['id']}/download").headers[
        "content-disposition"] == 'attachment; filename="document.md"'


def test_download_rejects_unknown_formats_and_foreign_documents(db, client_a, client_b):
    doc = add(A)
    assert client_a.get(f"/api/documents/{doc['id']}/download?format=exe").status_code == 422
    assert client_b.get(f"/api/documents/{doc['id']}/download").status_code == 404


def test_cursor_round_trip():
    ts = "2026-11-30T12:00:00.123456+00:00"
    assert storage_service.decode_cursor(storage_service.encode_cursor(ts)) == ts
    assert base64.urlsafe_b64decode(storage_service.encode_cursor(ts)).decode() == ts
