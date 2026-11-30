"""
services/plans.py
-----------------
The plan catalogue and the rules that turn a user_plans row into limits.

Pure on purpose: no database, no network, and nothing read from the environment at import
(the Stripe price lookups read it when called). It imports anywhere and its rules are
unit-tested without Supabase.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Final

_MB: Final[int] = 1024 * 1024

DEFAULT_PLAN_ID: Final[str] = "free"

# Statuses in which the plan's own limits apply. `past_due` is handled in _plan_in_force.
_ACTIVE_STATUSES: Final[frozenset[str]] = frozenset({"active", "trialing"})


@dataclass(frozen=True)
class Plan:
    """One purchasable (or free) plan."""

    id: str
    name: str
    monthly_tokens: int
    max_documents: int
    max_storage_bytes: int
    price_usd_month: int | None  # None until the price is decided


# shortcut: the catalogue lives in code. Move it to a table if prices or limits change often.
# The numbers are placeholders from the QUI-013 epic; change them here.
PLANS: Final[dict[str, Plan]] = {
    "free": Plan(
        id="free",
        name="Free",
        monthly_tokens=200_000,
        max_documents=25,
        max_storage_bytes=25 * _MB,
        price_usd_month=0,
    ),
    "pro": Plan(
        id="pro",
        name="Pro",
        monthly_tokens=2_000_000,
        max_documents=1_000,
        max_storage_bytes=500 * _MB,
        price_usd_month=None,
    ),
}


# The environment variable that holds each paid plan's Stripe price id.
PRICE_ENV: Final[dict[str, str]] = {"pro": "STRIPE_PRICE_PRO_MONTHLY"}


def price_for_plan(plan_id: str) -> str | None:
    """The Stripe price id configured for a paid plan, or None if it is not set."""
    return os.environ.get(PRICE_ENV.get(plan_id, ""), "").strip() or None


def plan_for_price(price_id: str | None) -> str | None:
    """Which plan a Stripe price id belongs to, or None if it is not one of ours."""
    if not price_id:
        return None
    for plan_id in PRICE_ENV:
        if price_for_plan(plan_id) == price_id:
            return plan_id
    return None


@dataclass(frozen=True)
class Entitlements:
    """What a user may do right now."""

    plan_id: str
    plan_name: str
    status: str
    monthly_tokens: int
    max_documents: int
    max_storage_bytes: int


def _as_datetime(value: Any) -> datetime | None:
    """Parse a timestamptz value as returned by Supabase (ISO string) or a datetime."""
    if value is None:
        return None
    if isinstance(value, datetime):
        parsed = value
    else:
        try:
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except ValueError:
            return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def _plan_in_force(status: str, period_end: datetime | None, now: datetime) -> bool:
    """True if the user's paid plan should still apply."""
    if status in _ACTIVE_STATUSES:
        return True
    if status == "past_due":
        # Payment failed: keep the plan until the period that was already paid for ends.
        return period_end is not None and period_end > now
    return False  # canceled or anything unknown


def resolve_entitlements(row: dict[str, Any] | None, now: datetime | None = None) -> Entitlements:
    """Turn a user_plans row (or None) into limits.

    A missing row, an unknown plan id and a plan that is no longer in force all fall back to
    the free plan. `monthly_token_quota` on the row is an optional per-user override.
    """
    moment = now or datetime.now(timezone.utc)
    free = PLANS[DEFAULT_PLAN_ID]
    plan = free
    status = "active"
    override: Any = None

    if row:
        status = str(row.get("status") or "active")
        override = row.get("monthly_token_quota")
        candidate = PLANS.get(str(row.get("plan") or DEFAULT_PLAN_ID))
        period_end = _as_datetime(row.get("current_period_end"))
        if candidate is not None and _plan_in_force(status, period_end, moment):
            plan = candidate

    return Entitlements(
        plan_id=plan.id,
        plan_name=plan.name,
        status=status,
        monthly_tokens=int(override) if override is not None else plan.monthly_tokens,
        max_documents=plan.max_documents,
        max_storage_bytes=plan.max_storage_bytes,
    )
