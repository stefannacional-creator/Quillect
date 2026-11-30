from datetime import datetime, timezone

import pytest
from fastapi import HTTPException

from routes.usage import router as usage_router
from services.billing_service import BillingService
from services.plans import PLANS

billing = BillingService()


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def usage(user_id: str, tokens: int, cost: float = 0.01) -> dict:
    return {"user_id": user_id, "provider": "groq", "model": "m", "input_tokens": tokens,
            "output_tokens": 0, "total_tokens": tokens, "estimated_cost_usd": cost,
            "created_at": now_iso()}


def test_user_without_a_plan_row_gets_free_limits_and_a_row(db):
    assert billing.get_quota("u1") == PLANS["free"].monthly_tokens
    assert [r["user_id"] for r in db.tables["user_plans"]] == ["u1"]


def test_missing_row_is_created_once_not_duplicated(db):
    billing.get_quota("u1")
    billing.get_quota("u1")
    assert len(db.tables["user_plans"]) == 1


def test_failure_creating_the_row_does_not_fail_the_request(db):
    db.fail_tables.add("user_plans")  # reading would fail too, so only test the helper
    billing._create_free_plan("u1")  # logs, must not raise


def test_paid_user_gets_the_pro_quota(db):
    db.seed("user_plans", {"user_id": "u1", "plan": "pro", "status": "active"})
    assert billing.get_quota("u1") == PLANS["pro"].monthly_tokens


def test_override_replaces_the_plan_quota(db):
    db.seed("user_plans", {"user_id": "u1", "plan": "free", "status": "active",
                           "monthly_token_quota": 750_000})
    assert billing.get_quota("u1") == 750_000


def test_quota_check_blocks_exactly_at_the_limit(db, monkeypatch):
    monkeypatch.setenv("DAILY_TOKEN_CEILING", "0")  # this test is about the month, not the day
    quota = PLANS["free"].monthly_tokens
    db.seed("usage_logs", usage("u1", quota - 1))
    billing.check_quota("u1")  # one token left: allowed

    db.seed("usage_logs", usage("u1", 1))
    with pytest.raises(HTTPException) as caught:
        billing.check_quota("u1")
    assert caught.value.status_code == 402


def test_other_users_usage_does_not_count(db):
    db.seed("usage_logs", usage("someone-else", PLANS["free"].monthly_tokens * 5))
    billing.check_quota("u1")


def test_usage_endpoint_returns_totals_and_plan(db, make_client):
    db.seed("usage_logs", usage("user-a", 1_000, cost=0.5), usage("user-a", 500, cost=0.25),
            usage("user-b", 99_999))
    body = make_client(usage_router, "/api/usage").get("/api/usage/me").json()
    assert body == {"used": 1_500, "quota": PLANS["free"].monthly_tokens, "cost_usd": 0.75,
                    "plan": {"id": "free", "name": "Free"}}
