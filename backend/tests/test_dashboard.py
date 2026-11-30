"""GET /api/dashboard and GET /api/usage/history (QUI-021)."""

from datetime import date, datetime, timedelta, timezone

import pytest

from routes import dashboard
from routes import usage as usage_routes
from services import plans, storage_service
from services.billing_service import next_month_start, zero_fill_days

A, B = "aaaaaaaa-0000-0000-0000-00000000000a", "bbbbbbbb-0000-0000-0000-00000000000b"
FREE = plans.PLANS["free"]


def now() -> datetime:
    return datetime.now(timezone.utc)


def month_start() -> datetime:
    return now().replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def log(user, tokens, at, cost=0.01):
    return {"user_id": user, "provider": "groq", "model": "m", "input_tokens": tokens,
            "output_tokens": 0, "total_tokens": tokens, "estimated_cost_usd": cost,
            "created_at": at.isoformat()}


def doc(user, title, at=None):
    saved = storage_service.save_document(title, "Report", "topic", "professional", "x" * 10, user)
    if at is not None:
        from conftest import FAKE_DB
        FAKE_DB.table("documents").update({"created_at": at.isoformat()}).eq("id", saved["id"]).execute()
    return saved


@pytest.fixture
def get_dashboard(make_client):
    return lambda user=A: make_client(dashboard.router, "/api/dashboard", user_id=user).get("/api/dashboard")


@pytest.fixture
def get_history(make_client):
    def call(user=A, **params):
        return make_client(usage_routes.router, "/api/usage", user_id=user).get(
            "/api/usage/history", params=params)
    return call


# ---------------------------------------------------------------- pure helpers


def test_next_month_start_handles_december_and_short_months():
    assert next_month_start(datetime(2026, 12, 15, 9, tzinfo=timezone.utc)) == datetime(2027, 1, 1, tzinfo=timezone.utc)
    assert next_month_start(datetime(2026, 1, 31, 23, 59, tzinfo=timezone.utc)) == datetime(2026, 2, 1, tzinfo=timezone.utc)
    assert next_month_start(datetime(2026, 11, 1, tzinfo=timezone.utc)) == datetime(2026, 12, 1, tzinfo=timezone.utc)


def test_zero_fill_days_is_ordered_complete_and_fills_gaps():
    rows = [{"day": "2026-11-03", "total_tokens": 50, "estimated_cost_usd": 0.5, "generations": 2},
            {"day": "2026-11-01", "total_tokens": 10, "estimated_cost_usd": 0.1, "generations": 1}]
    points = zero_fill_days(rows, date(2026, 11, 1), 4)
    assert [p["date"] for p in points] == ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04"]
    assert [p["total_tokens"] for p in points] == [10, 0, 50, 0]
    assert points[1] == {"date": "2026-11-02", "total_tokens": 0, "estimated_cost_usd": 0.0, "generations": 0}


# ---------------------------------------------------------------- dashboard


def test_a_new_user_gets_zeros_and_an_empty_list(db, get_dashboard):
    body = get_dashboard().json()
    assert body["plan"] == {"id": "free", "name": "Free", "status": "active"}
    assert body["tokens"] == {"used": 0, "quota": FREE.monthly_tokens, "cost_usd": 0.0,
                              "resets_at": next_month_start(now()).isoformat()}
    assert body["storage"] == {"used_bytes": 0, "document_count": 0,
                               "max_storage_bytes": FREE.max_storage_bytes,
                               "max_documents": FREE.max_documents}
    assert body["documents_this_month"] == 0 and body["recent_documents"] == []


def test_tokens_agree_with_the_usage_endpoint(db, get_dashboard, make_client):
    db.seed("usage_logs", log(A, 1_000, now(), 0.5), log(A, 500, now(), 0.25))
    tokens = get_dashboard().json()["tokens"]
    me = make_client(usage_routes.router, "/api/usage", user_id=A).get("/api/usage/me").json()
    assert (tokens["used"], tokens["quota"], tokens["cost_usd"]) == (me["used"], me["quota"], me["cost_usd"]) == (1_500, FREE.monthly_tokens, 0.75)


def test_the_plan_reflects_the_users_subscription(db, get_dashboard):
    db.seed("user_plans", {"user_id": A, "plan": "pro", "status": "past_due",
                           "current_period_end": (now() + timedelta(days=2)).isoformat()})
    body = get_dashboard().json()
    assert body["plan"] == {"id": "pro", "name": "Pro", "status": "past_due"}
    assert body["tokens"]["quota"] == plans.PLANS["pro"].monthly_tokens
    assert body["storage"]["max_documents"] == plans.PLANS["pro"].max_documents


def test_recent_documents_are_the_newest_five_of_the_callers_own(db, get_dashboard):
    base = now() - timedelta(days=60)
    for i in range(7):
        doc(A, f"mine {i}", at=base + timedelta(days=i))
    doc(B, "someone elses", at=now())
    body = get_dashboard().json()
    assert [d["title"] for d in body["recent_documents"]] == [f"mine {i}" for i in (6, 5, 4, 3, 2)]
    assert body["storage"]["document_count"] == 7 and body["storage"]["used_bytes"] == 70


def test_documents_this_month_counts_from_the_first_instant_of_the_month(db, get_dashboard):
    doc(A, "first moment", at=month_start())
    doc(A, "just before", at=month_start() - timedelta(seconds=1))
    doc(B, "not mine", at=month_start())
    assert get_dashboard().json()["documents_this_month"] == 1


def test_no_other_users_data_appears_in_the_response(db, get_dashboard):
    doc(B, "Quarterly secrets")
    db.seed("usage_logs", log(B, 99_999, now()))
    response = get_dashboard()
    assert "Quarterly secrets" not in response.text and B not in response.text
    assert response.json()["tokens"]["used"] == 0


def test_the_dashboard_makes_a_fixed_number_of_queries(db, get_dashboard):
    for i in range(12):
        doc(A, f"d{i}")
        db.seed("usage_logs", log(A, 10, now()))
    get_dashboard()          # the first call may create the user's plan row
    db.queries.clear()
    assert get_dashboard().status_code == 200
    assert len(db.queries) <= 5, db.queries


# ---------------------------------------------------------------- history


def test_history_defaults_to_30_zero_filled_days_ending_today(db, get_history):
    body = get_history().json()
    assert body["range"] == "30d" and len(body["points"]) == 30
    dates = [p["date"] for p in body["points"]]
    assert dates == sorted(dates) and dates[-1] == now().date().isoformat()
    assert dates[0] == (now().date() - timedelta(days=29)).isoformat()
    assert all(p["total_tokens"] == 0 and p["generations"] == 0 for p in body["points"])


def test_history_90_days(db, get_history):
    assert len(get_history(range="90d").json()["points"]) == 90


@pytest.mark.parametrize("value", ["7d", "365d", "30", "", "all"])
def test_history_rejects_other_ranges(db, get_history, value):
    assert get_history(range=value).status_code == 422


def test_history_groups_by_utc_day_and_sums(db, get_history):
    day = now().replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=3)
    db.seed("usage_logs", log(A, 100, day + timedelta(hours=1), 0.1),
            log(A, 50, day + timedelta(hours=23, minutes=59), 0.05),
            log(A, 7, day + timedelta(days=1, minutes=1), 0.01))
    points = {p["date"]: p for p in get_history().json()["points"]}
    d1, d2 = day.date().isoformat(), (day + timedelta(days=1)).date().isoformat()
    assert (points[d1]["total_tokens"], points[d1]["generations"], points[d1]["estimated_cost_usd"]) == (150, 2, 0.15)
    assert (points[d2]["total_tokens"], points[d2]["generations"]) == (7, 1)


def test_history_is_only_the_callers(db, get_history):
    db.seed("usage_logs", log(B, 5_000, now()))
    assert sum(p["total_tokens"] for p in get_history().json()["points"]) == 0


def test_history_leaves_out_days_older_than_the_range(db, get_history):
    db.seed("usage_logs", log(A, 123, now() - timedelta(days=45)))
    assert sum(p["total_tokens"] for p in get_history(range="30d").json()["points"]) == 0
    assert sum(p["total_tokens"] for p in get_history(range="90d").json()["points"]) == 123


def test_month_total_equals_the_sum_of_that_months_points(db, get_dashboard, get_history):
    last_second_of_last_month = month_start() - timedelta(seconds=1)
    db.seed("usage_logs", log(A, 400, last_second_of_last_month), log(A, 30, month_start()),
            log(A, 20, now()))
    used = get_dashboard().json()["tokens"]["used"]
    points = get_history(range="90d").json()["points"]  # 90d always reaches back past the month start
    this_month = [p for p in points if p["date"] >= month_start().date().isoformat()]
    assert used == 50 == sum(p["total_tokens"] for p in this_month)
    # the previous month's last day is in the history, but not in this month's total
    assert any(p["date"] == last_second_of_last_month.date().isoformat() and p["total_tokens"] == 400 for p in points)
