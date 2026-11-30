"""
services/subscription_service.py
--------------------------------
Keeps `user_plans` in step with Stripe. Every handler asks Stripe for the subscription as it is
now instead of trusting the event, so events arriving late or out of order cannot leave the
wrong plan behind. Documents are never touched here: when a plan ends, only the limits change.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

from services import plans, stripe_service
from services.supabase_client import get_client

logger: logging.Logger = logging.getLogger(__name__)

HANDLED_EVENTS: frozenset[str] = frozenset(
    {
        "checkout.session.completed",
        "customer.subscription.created",
        "customer.subscription.updated",
        "customer.subscription.deleted",
        "invoice.payment_failed",
        "invoice.paid",
    }
)

# Stripe status -> our status. "incomplete" is left out on purpose: the first payment has not
# gone through, so nothing is granted yet.
_STATUS: dict[str, str] = {
    "active": "active",
    "trialing": "trialing",
    "past_due": "past_due",
    "unpaid": "canceled",
    "canceled": "canceled",
    "paused": "canceled",
    "incomplete_expired": "canceled",
}


def _iso(seconds: Any) -> str | None:
    return datetime.fromtimestamp(int(seconds), timezone.utc).isoformat() if seconds else None


def _items(sub: dict[str, Any]) -> list[dict[str, Any]]:
    return list((sub.get("items") or {}).get("data") or [])


def _period_end(sub: dict[str, Any]) -> str | None:
    """When the paid period ends. Newer Stripe API versions keep this on the items."""
    seconds = sub.get("current_period_end")
    if not seconds:
        ends = [i.get("current_period_end") for i in _items(sub) if i.get("current_period_end")]
        seconds = max(ends) if ends else None
    return _iso(seconds)


def _price_id(sub: dict[str, Any]) -> str | None:
    items = _items(sub)
    price = items[0].get("price") if items else None
    return price.get("id") if isinstance(price, dict) else price


def _invoice_subscription(invoice: dict[str, Any]) -> str | None:
    """The subscription an invoice belongs to (the field moved in newer API versions)."""
    parent = (invoice.get("parent") or {}).get("subscription_details") or {}
    return invoice.get("subscription") or parent.get("subscription")


def _row(column: str, value: str) -> dict[str, Any] | None:
    rows = (
        get_client().table("user_plans").select("*").eq(column, value).limit(1).execute().data or []
    )
    return rows[0] if rows else None


def _find_user(sub: dict[str, Any]) -> str | None:
    """Our user for this subscription: the id we put in its metadata, else a stored Stripe id."""
    user_id = (sub.get("metadata") or {}).get("user_id")
    if user_id:
        return str(user_id)
    for column, value in (("stripe_subscription_id", sub.get("id")), ("stripe_customer_id", sub.get("customer"))):
        row = _row(column, str(value)) if value else None
        if row:
            return str(row["user_id"])
    return None


def _save(user_id: str, changes: dict[str, Any]) -> None:
    get_client().table("user_plans").upsert(
        {"user_id": user_id, **changes, "updated_at": datetime.now(timezone.utc).isoformat()},
        on_conflict="user_id",
    ).execute()


def _end(user_id: str, subscription_id: str, customer_id: Any) -> None:
    """Back to the free plan. The customer id stays so they can come back."""
    row = _row("user_id", user_id) or {}
    current = row.get("stripe_subscription_id")
    if current and current != subscription_id:
        logger.info("Ignoring the end of an older subscription for user %s", user_id)
        return  # they have since subscribed again; this event is about the old one
    changes: dict[str, Any] = {
        "plan": plans.DEFAULT_PLAN_ID,
        "status": "active",
        "stripe_subscription_id": None,
        "current_period_end": None,
        "cancel_at_period_end": False,
    }
    if customer_id:
        changes["stripe_customer_id"] = str(customer_id)
    _save(user_id, changes)


def sync_subscription(subscription_id: str) -> None:
    """Make the user's plan match the subscription as Stripe has it now."""
    sub = stripe_service.retrieve_subscription(subscription_id)
    user_id = _find_user(sub)
    if not user_id:
        logger.warning("Subscription %s belongs to no known user", subscription_id)
        return
    if sub.get("status") == "incomplete":
        return
    status = _STATUS.get(str(sub.get("status")))
    if status is None:
        logger.warning("Subscription %s has an unknown status %r", subscription_id, sub.get("status"))
        return
    if status == "canceled":
        _end(user_id, subscription_id, sub.get("customer"))
        return
    plan_id = plans.plan_for_price(_price_id(sub))
    if plan_id is None:
        logger.warning("Subscription %s uses a price that is not one of ours; plan left as it was", subscription_id)
        return
    _save(
        user_id,
        {
            "plan": plan_id,
            "status": status,
            "stripe_customer_id": str(sub.get("customer")),
            "stripe_subscription_id": str(sub["id"]),
            "current_period_end": _period_end(sub),
            "cancel_at_period_end": bool(sub.get("cancel_at_period_end")),
        },
    )


def handle_event(event: dict[str, Any]) -> None:
    """Apply one verified Stripe event."""
    kind = event["type"]
    obj = event["data"]["object"]
    if kind in ("customer.subscription.created", "customer.subscription.updated"):
        sync_subscription(obj["id"])
    elif kind == "customer.subscription.deleted":
        user_id = _find_user(obj)
        if user_id:
            _end(user_id, obj["id"], obj.get("customer"))
    elif kind == "checkout.session.completed":
        if obj.get("mode") == "subscription" and obj.get("subscription"):
            sync_subscription(obj["subscription"])
    elif kind in ("invoice.payment_failed", "invoice.paid"):
        subscription_id = _invoice_subscription(obj)
        if subscription_id:
            sync_subscription(subscription_id)


def claim_event(event_id: str, kind: str) -> bool:
    """Record that this event is being handled. False if it already was (a repeat delivery)."""
    rows = (
        get_client()
        .table("stripe_events")
        .upsert({"id": event_id, "type": kind}, on_conflict="id", ignore_duplicates=True)
        .execute()
        .data
    )
    return bool(rows)


def release_event(event_id: str) -> None:
    """Forget an event whose handling failed, so Stripe's retry is processed."""
    get_client().table("stripe_events").delete().eq("id", event_id).execute()
