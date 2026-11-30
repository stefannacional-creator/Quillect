"""Storage limits (QUI-019): the usage endpoint and enforcement when saving."""

import dataclasses
import json

import pytest

from routes import documents, generate
from routes import storage as storage_routes
from services import plans, storage_service
from services.storage_service import StorageQuotaExceeded
from test_generate_stream import BODY, COMPLETE, USAGE, ScriptedAgent

A, B = "aaaaaaaa-0000-0000-0000-00000000000a", "bbbbbbbb-0000-0000-0000-00000000000b"
FREE = plans.PLANS["free"]


def limit(monkeypatch, plan="free", **changes):
    monkeypatch.setitem(plans.PLANS, plan, dataclasses.replace(plans.PLANS[plan], **changes))


def save(user=A, content="x", title="doc"):
    return storage_service.save_document(title, "Report", "topic", "professional", content, user)


def test_usage_endpoint_is_zero_for_a_user_with_no_documents(db, make_client):
    body = make_client(storage_routes.router, "/api/storage", user_id=A).get("/api/storage/usage").json()
    assert body == {"used_bytes": 0, "document_count": 0,
                    "max_storage_bytes": FREE.max_storage_bytes, "max_documents": FREE.max_documents}


def test_usage_endpoint_counts_only_the_callers_documents(db, make_client):
    save(A, "12345")
    save(A, "123")
    save(B, "x" * 1000)
    body = make_client(storage_routes.router, "/api/storage", user_id=A).get("/api/storage/usage").json()
    assert (body["document_count"], body["used_bytes"]) == (2, 8)


def test_usage_endpoint_reports_the_limits_of_the_users_plan(db, make_client):
    db.seed("user_plans", {"user_id": A, "plan": "pro", "status": "active"})
    body = make_client(storage_routes.router, "/api/storage", user_id=A).get("/api/storage/usage").json()
    assert body["max_documents"] == plans.PLANS["pro"].max_documents


def test_the_document_limit_blocks_exactly_at_the_limit(db, monkeypatch):
    limit(monkeypatch, max_documents=2)
    save()
    save()  # 1 of 2 existed before this one: allowed, now 2 of 2
    with pytest.raises(StorageQuotaExceeded) as caught:
        save()
    assert caught.value.reason == "documents" and "2 saved documents" in str(caught.value)


def test_the_byte_limit_allows_exactly_the_limit_and_blocks_one_byte_more(db, monkeypatch):
    limit(monkeypatch, max_storage_bytes=100)
    save(content="a" * 60)
    save(content="b" * 40)  # 100 of 100 bytes
    with pytest.raises(StorageQuotaExceeded) as caught:
        save(content="c")
    assert caught.value.reason == "bytes"


def test_a_blocked_save_uploads_nothing(db, monkeypatch):
    limit(monkeypatch, max_documents=1)
    save()
    with pytest.raises(StorageQuotaExceeded):
        save()
    assert len(db.storage.buckets[storage_service.BUCKET_NAME]) == 1
    assert len(db.tables["documents"]) == 1


def test_other_users_documents_do_not_use_up_my_quota(db, monkeypatch):
    limit(monkeypatch, max_documents=1)
    save(B)
    save(A)


def test_deleting_a_document_frees_quota_straight_away(db, monkeypatch, make_client):
    limit(monkeypatch, max_documents=1)
    first = save()
    with pytest.raises(StorageQuotaExceeded):
        save()
    assert make_client(documents.router, "/api/documents", user_id=A).delete(
        f"/api/documents/{first['id']}").status_code == 204
    save()


def test_a_user_over_the_limit_after_a_downgrade_can_still_read_and_delete(db, monkeypatch, make_client):
    docs = [save(content=f"doc {i}") for i in range(3)]
    limit(monkeypatch, max_documents=2)  # the plan shrank below what they already have
    client = make_client(documents.router, "/api/documents", user_id=A)

    assert len(client.get("/api/documents").json()["items"]) == 3
    assert client.get(f"/api/documents/{docs[0]['id']}").json()["content"] == "doc 0"
    assert client.get(f"/api/documents/{docs[0]['id']}/download").status_code == 200
    with pytest.raises(StorageQuotaExceeded):
        save()
    # still blocked at 2 of 2, allowed again once under the limit
    assert client.delete(f"/api/documents/{docs[0]['id']}").status_code == 204
    with pytest.raises(StorageQuotaExceeded):
        save()
    assert client.delete(f"/api/documents/{docs[1]['id']}").status_code == 204
    save()


def test_manual_save_returns_402_with_a_plain_message(db, monkeypatch, make_client):
    limit(monkeypatch, max_documents=1)
    client = make_client(generate.router, "/api/generate", user_id=A)
    body = {"title": "t", "document_type": "d", "topic": "x", "content": "# hi"}
    assert client.post("/api/generate/save", json=body).status_code == 200
    res = client.post("/api/generate/save", json=body)
    assert res.status_code == 402 and "saved documents" in res.json()["detail"]


def test_manual_save_does_not_leak_internal_errors(db, make_client):
    db.storage.fail.add("upload")
    client = make_client(generate.router, "/api/generate", user_id=A)
    res = client.post("/api/generate/save", json={"title": "t", "document_type": "d",
                                                  "topic": "x", "content": "# hi"})
    assert res.status_code == 500 and res.json()["detail"] == "Could not save the document."


def test_stream_reports_a_full_library_without_losing_the_document(db, monkeypatch, make_client):
    limit(monkeypatch, max_documents=1)
    save()
    monkeypatch.setattr(generate, "DocumentAgentService", lambda llm: ScriptedAgent([COMPLETE, USAGE]))
    client = make_client(generate.router, "/api/generate", user_id=A)
    client.app.state.llm = object()

    res = client.post("/api/generate/stream", json=BODY)
    events = [json.loads(b[6:]) for b in res.text.split("\n\n") if b.startswith("data: {")]
    assert [e["type"] for e in events if e["type"] != "job"] == ["complete", "save_failed", "usage"]
    events = [e for e in events if e["type"] != "job"]
    assert events[1]["reason"] == "storage_quota" and "saved documents" in events[1]["message"]
    assert events[0]["document"]  # the user still gets the document
    assert len(db.tables["documents"]) == 1  # nothing new was saved
    assert db.tables["usage_logs"][-1]["document_id"] is None
