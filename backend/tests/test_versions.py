import pytest

from conftest import FAKE_DB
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


def add(user_id=A, content="# Hello"):
    return storage_service.save_document("Report", "Business Report", "t", "professional", content, user_id)


def put(client, doc_id, content, base, **extra):
    return client.put(f"/api/documents/{doc_id}/content", json={"content": content, "base_version": base, **extra})


def test_a_new_document_is_version_one_with_no_history(db, client_a):
    doc = add()
    assert doc["version"] == 1
    versions = client_a.get(f"/api/documents/{doc['id']}/versions").json()
    assert [(v["version"], v["current"], v["source"]) for v in versions] == [(1, True, "generated")]


def test_saving_keeps_the_old_text_as_a_version(db, client_a):
    doc = add(content="# First")
    res = put(client_a, doc["id"], "# Second", 1, note="fix title")
    assert res.status_code == 200 and res.json()["version"] == 2 and res.json()["content"] == "# Second"
    assert client_a.get(f"/api/documents/{doc['id']}").json()["content"] == "# Second"
    assert db.tables["documents"][0]["file_size"] == len(b"# Second")
    versions = client_a.get(f"/api/documents/{doc['id']}/versions").json()
    assert [(v["version"], v["current"], v["source"]) for v in versions] == [(2, True, "edit"), (1, False, "generated")]
    assert versions[0]["note"] == "fix title"
    old = client_a.get(f"/api/documents/{doc['id']}/versions/1").json()
    assert old["content"] == "# First" and old["current"] is False
    assert client_a.get(f"/api/documents/{doc['id']}/versions/2").json()["content"] == "# Second"


def test_a_stale_base_version_is_a_conflict_and_changes_nothing(db, client_a):
    doc = add()
    assert put(client_a, doc["id"], "# Mine", 1).status_code == 200
    res = put(client_a, doc["id"], "# Theirs", 1)
    assert res.status_code == 409 and res.json() == {"detail": "version_conflict", "current_version": 2}
    assert client_a.get(f"/api/documents/{doc['id']}").json()["content"] == "# Mine"


def test_identical_content_makes_no_new_version(db, client_a):
    doc = add(content="# Same")
    assert put(client_a, doc["id"], "# Same", 1).json()["version"] == 1
    assert len(db.tables.get("document_versions", [])) == 0


def test_empty_and_oversized_content(db, client_a):
    doc = add()
    assert put(client_a, doc["id"], "   ", 1).status_code == 422
    assert put(client_a, doc["id"], "x" * (200 * 1024 + 1), 1).status_code == 413
    assert put(client_a, doc["id"], "x" * (200 * 1024), 1).status_code == 200


def test_history_is_capped_at_thirty_versions(db, client_a):
    doc = add(content="v1")
    for i in range(2, 36):
        assert put(client_a, doc["id"], f"v{i}", i - 1).status_code == 200
    versions = client_a.get(f"/api/documents/{doc['id']}/versions").json()
    assert len(db.tables["document_versions"]) == 30
    assert versions[0]["version"] == 35 and versions[-1]["version"] == 5


def test_restore_is_itself_undoable(db, client_a):
    doc = add(content="# One")
    put(client_a, doc["id"], "# Two", 1)
    res = client_a.post(f"/api/documents/{doc['id']}/versions/1/restore", json={"base_version": 2})
    assert res.status_code == 200 and res.json()["content"] == "# One" and res.json()["version"] == 3
    versions = client_a.get(f"/api/documents/{doc['id']}/versions").json()
    assert versions[0]["source"] == "restore" and versions[0]["note"] == "Restored version 1"
    assert client_a.get(f"/api/documents/{doc['id']}/versions/2").json()["content"] == "# Two"


def test_overwrite_failure_leaves_the_document_and_a_retry_works(db, client_a):
    doc = add(content="# Safe")
    db.storage.fail.add("upload")
    assert put(client_a, doc["id"], "# New", 1).status_code == 502
    db.storage.fail.clear()
    assert db.tables.get("document_versions", []) == []
    assert client_a.get(f"/api/documents/{doc['id']}").json()["content"] == "# Safe"
    assert put(client_a, doc["id"], "# New", 1).status_code == 200


def test_a_growing_edit_respects_the_storage_limit(db, client_a, monkeypatch):
    doc = add(content="short")
    limits = storage_service._billing.get_entitlements(A)
    monkeypatch.setattr(storage_service._billing, "get_entitlements",
                        lambda _u: type("L", (), {"max_storage_bytes": 10, "max_documents": limits.max_documents})())
    assert put(client_a, doc["id"], "this is far longer than ten bytes", 1).status_code == 402
    assert put(client_a, doc["id"], "tiny", 1).status_code == 200


def test_other_users_get_404_on_every_route(db, client_a, client_b):
    doc = add()
    put(client_a, doc["id"], "# Two", 1)
    i = doc["id"]
    assert put(client_b, i, "# Hack", 2).status_code == 404
    assert client_b.get(f"/api/documents/{i}/versions").status_code == 404
    assert client_b.get(f"/api/documents/{i}/versions/1").status_code == 404
    assert client_b.post(f"/api/documents/{i}/versions/1/restore", json={"base_version": 2}).status_code == 404
    assert client_a.get(f"/api/documents/{i}/versions/9").status_code == 404
    assert client_a.get(f"/api/documents/{i}").json()["content"] == "# Two"


def test_deleting_a_document_deletes_its_versions(db, client_a):
    doc = add()
    put(client_a, doc["id"], "# Two", 1)
    assert client_a.delete(f"/api/documents/{doc['id']}").status_code == 204
    assert db.tables["document_versions"] == []


def test_downloads_use_the_current_text(db, client_a):
    doc = add(content="# Old")
    put(client_a, doc["id"], "# New", 1)
    assert client_a.get(f"/api/documents/{doc['id']}/download").content == b"# New"
