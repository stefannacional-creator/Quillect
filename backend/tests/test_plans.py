from datetime import datetime, timedelta, timezone

from services.plans import DEFAULT_PLAN_ID, PLANS, resolve_entitlements

NOW = datetime(2026, 11, 30, 12, 0, tzinfo=timezone.utc)
FREE = PLANS["free"]
PRO = PLANS["pro"]


def row(**values):
    return {"plan": "free", "status": "active", "monthly_token_quota": None,
            "current_period_end": None, **values}


def test_no_row_means_free():
    e = resolve_entitlements(None, NOW)
    assert (e.plan_id, e.monthly_tokens) == ("free", FREE.monthly_tokens)
    assert e.max_documents == FREE.max_documents
    assert e.max_storage_bytes == FREE.max_storage_bytes


def test_active_pro_gets_pro_limits():
    e = resolve_entitlements(row(plan="pro"), NOW)
    assert (e.plan_id, e.monthly_tokens, e.max_documents) == (
        "pro", PRO.monthly_tokens, PRO.max_documents)


def test_trialing_counts_as_paid():
    assert resolve_entitlements(row(plan="pro", status="trialing"), NOW).plan_id == "pro"


def test_canceled_falls_back_to_free():
    e = resolve_entitlements(row(plan="pro", status="canceled"), NOW)
    assert (e.plan_id, e.monthly_tokens) == ("free", FREE.monthly_tokens)
    assert e.status == "canceled"  # the raw status is still reported for the UI


def test_past_due_keeps_pro_until_the_paid_period_ends():
    soon = (NOW + timedelta(days=3)).isoformat()
    ended = (NOW - timedelta(days=1)).isoformat()
    assert resolve_entitlements(row(plan="pro", status="past_due", current_period_end=soon), NOW).plan_id == "pro"
    assert resolve_entitlements(row(plan="pro", status="past_due", current_period_end=ended), NOW).plan_id == "free"


def test_past_due_without_a_period_end_is_free():
    assert resolve_entitlements(row(plan="pro", status="past_due"), NOW).plan_id == "free"


def test_unknown_plan_id_falls_back_to_free():
    assert resolve_entitlements(row(plan="enterprise"), NOW).plan_id == DEFAULT_PLAN_ID


def test_override_wins_over_the_plan_default():
    assert resolve_entitlements(row(monthly_token_quota=500_000), NOW).monthly_tokens == 500_000
    # ...also when the paid plan has lapsed and the user is back on free
    lapsed = row(plan="pro", status="canceled", monthly_token_quota=500_000)
    assert resolve_entitlements(lapsed, NOW).monthly_tokens == 500_000


def test_zero_override_is_respected_not_treated_as_missing():
    assert resolve_entitlements(row(monthly_token_quota=0), NOW).monthly_tokens == 0


def test_period_end_accepts_z_suffix_and_naive_datetimes():
    assert resolve_entitlements(
        row(plan="pro", status="past_due", current_period_end="2026-12-01T00:00:00Z"), NOW
    ).plan_id == "pro"
    naive = datetime(2026, 12, 1)
    assert resolve_entitlements(
        row(plan="pro", status="past_due", current_period_end=naive), NOW
    ).plan_id == "pro"


def test_garbage_period_end_does_not_crash():
    assert resolve_entitlements(
        row(plan="pro", status="past_due", current_period_end="not a date"), NOW
    ).plan_id == "free"


def test_catalogue_is_sane():
    assert DEFAULT_PLAN_ID in PLANS
    for plan in PLANS.values():
        assert plan.monthly_tokens > 0 and plan.max_documents > 0 and plan.max_storage_bytes > 0
    assert PRO.monthly_tokens > FREE.monthly_tokens
