from datetime import datetime, timedelta, timezone

import pytest
from fastapi import HTTPException

from services.billing_service import BillingService

A, B = "aaaaaaaa-0000-0000-0000-00000000000a", "bbbbbbbb-0000-0000-0000-00000000000b"


def use(db, user, tokens, when=None):
    row = {"user_id": user, "provider": "x", "model": "x", "total_tokens": tokens}
    if when:
        row["created_at"] = when.isoformat()
    db.table("usage_logs").insert(row).execute()


def test_the_ceiling_stops_a_runaway_day_with_a_429(db):
    use(db, A, 150_000)
    with pytest.raises(HTTPException) as err:
        BillingService().check_quota(A)
    assert err.value.status_code == 429 and "midnight UTC" in err.value.detail


def test_under_the_ceiling_is_fine_and_other_users_are_unaffected(db):
    use(db, A, 149_999)
    use(db, B, 400_000)  # B is over the ceiling and over the monthly quota; that must not touch A
    BillingService().check_quota(A)


def test_yesterdays_tokens_do_not_count_towards_today(db):
    yesterday = datetime.now(timezone.utc) - timedelta(days=1, hours=1)
    use(db, A, 140_000, yesterday)
    use(db, A, 20_000)
    # Monthly use is 160k of 200k, today's is 20k: still allowed (unless the month just rolled over)
    if datetime.now(timezone.utc).day > 1:
        BillingService().check_quota(A)


def test_the_monthly_402_comes_first_and_the_ceiling_can_be_turned_off(db, monkeypatch):
    use(db, A, 250_000)
    with pytest.raises(HTTPException) as err:
        BillingService().check_quota(A)
    assert err.value.status_code == 402
    monkeypatch.setenv("DAILY_TOKEN_CEILING", "0")
    db.reset()
    use(db, A, 190_000)
    BillingService().check_quota(A)  # over the default ceiling but the ceiling is off
