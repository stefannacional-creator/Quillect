import pytest

from routes import generate
from services import estimate_service

A, B = "aaaaaaaa-0000-0000-0000-00000000000a", "bbbbbbbb-0000-0000-0000-00000000000b"


@pytest.fixture
def client(make_client):
    return make_client(generate.router, "/api/generate", user_id=A)


def ask(client, **body):
    return client.post("/api/generate/estimate", json={"document_type": "Business Report", **body})


def add_history(db, user, document_type, totals):
    for total in totals:
        doc = db.table("documents").insert({"user_id": user, "title": "t", "document_type": document_type, "topic": "t",
                                            "style": "professional", "file_name": f"f{len(db.tables['documents'])}", "file_size": 1}).execute().data[0]
        db.table("usage_logs").insert({"user_id": user, "document_id": doc["id"], "provider": "x", "model": "x",
                                       "total_tokens": total}).execute()


def test_without_history_the_table_is_used_and_it_is_called_rough(db, client):
    body = ask(client).json()
    assert body["confidence"] == "rough" and (body["low"], body["high"]) == (int(14_000 * 0.7), int(14_000 * 1.5))
    assert body["remaining"] == 200_000 and body["share_of_remaining"] == 0.07


def test_the_users_own_median_is_used_from_three_documents_of_the_same_type(db, client):
    add_history(db, A, "Business Report", [10_000, 20_000, 40_000])
    add_history(db, A, "Case Study", [1, 1, 1])        # another type is ignored
    add_history(db, B, "Business Report", [90_000] * 5)  # another user is ignored
    body = ask(client).json()
    assert body["confidence"] == "typical" and body["low"] == int(20_000 * 0.7) and body["high"] == int(20_000 * 1.5)


def test_two_documents_are_not_enough_for_typical(db, client):
    add_history(db, A, "Business Report", [10_000, 20_000])
    assert ask(client).json()["confidence"] == "rough"


def test_input_size_adds_tokens_because_it_is_sent_with_every_call(db, client):
    plain = ask(client).json()
    with_file = ask(client, input_chars=12_000).json()
    assert with_file["low"] - plain["low"] == int((14_000 + 3_000 * 8) * 0.7) - int(14_000 * 0.7)


def test_remaining_follows_the_quota_and_a_full_month_has_no_share(db, client):
    db.seed("usage_logs", {"user_id": A, "provider": "x", "model": "x", "total_tokens": 195_000})
    body = ask(client).json()
    assert body["remaining"] == 5_000 and body["share_of_remaining"] == 2.8
    db.seed("usage_logs", {"user_id": A, "provider": "x", "model": "x", "total_tokens": 50_000})
    body = ask(client).json()
    assert body["remaining"] == 0 and body["share_of_remaining"] is None


def test_unknown_types_use_the_default_and_input_is_capped(db, client):
    assert ask(client, document_type="Poem").json()["low"] == int(estimate_service.DEFAULT_BASE * 0.7)
    assert ask(client, input_chars=2_000_001).status_code == 422
    assert ask(client, input_chars=-1).status_code == 422
