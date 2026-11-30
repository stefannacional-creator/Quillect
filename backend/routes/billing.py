"""
routes/billing.py
-----------------
GET  /api/billing/plans          the plan catalogue (public)
GET  /api/billing/subscription   the caller's plan and subscription state
POST /api/billing/checkout       start a subscription: returns a Stripe Checkout URL
POST /api/billing/portal         manage it: returns a Stripe Customer Portal URL
POST /api/billing/webhook        Stripe's events (verified by signature, not by login)

Payment details are only ever entered on Stripe's own pages. Without Stripe configured, the
routes that need it answer 503 "billing_not_configured" and everything else keeps working.
"""

from __future__ import annotations

import logging
from typing import Literal

import stripe
from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from middleware.auth import CurrentUser
from services import plans, stripe_service, subscription_service
from services.billing_service import BillingService
from services.stripe_service import BillingNotConfigured, InvalidWebhook
from services.supabase_client import get_client

logger: logging.Logger = logging.getLogger(__name__)

router: APIRouter = APIRouter()
billing: BillingService = BillingService()

_PAID_STATUSES = ("active", "trialing", "past_due")


class PlanOut(BaseModel):
    id: str
    name: str
    price_usd_month: int | None
    monthly_tokens: int
    max_documents: int
    max_storage_bytes: int


class SubscriptionOut(BaseModel):
    plan: str
    status: str
    current_period_end: str | None
    cancel_at_period_end: bool
    can_manage: bool


class CheckoutRequest(BaseModel):
    plan: Literal["pro"]


class UrlOut(BaseModel):
    url: str


def _not_configured(exc: BillingNotConfigured) -> HTTPException:
    logger.error("Billing is not configured: %s", exc)  # names the variable, never a value
    return HTTPException(status_code=503, detail="billing_not_configured")


def _provider_error(exc: Exception) -> HTTPException:
    logger.exception("Stripe request failed")
    return HTTPException(status_code=502, detail="The payment provider could not be reached. Try again.")


def _plan_row(user_id: str) -> dict:
    billing.get_entitlements(user_id)  # makes sure a row exists
    rows = get_client().table("user_plans").select("*").eq("user_id", user_id).limit(1).execute().data or []
    return rows[0] if rows else {}


@router.get("/plans", response_model=list[PlanOut])
def list_plans() -> list[dict]:
    return [
        {
            "id": p.id,
            "name": p.name,
            "price_usd_month": p.price_usd_month,
            "monthly_tokens": p.monthly_tokens,
            "max_documents": p.max_documents,
            "max_storage_bytes": p.max_storage_bytes,
        }
        for p in plans.PLANS.values()
    ]


@router.get("/subscription", response_model=SubscriptionOut)
def my_subscription(user: CurrentUser) -> dict:
    user_id = str(user.id)
    entitlements = billing.get_entitlements(user_id)
    row = _plan_row(user_id)
    return {
        "plan": entitlements.plan_id,
        "status": entitlements.status,
        "current_period_end": row.get("current_period_end"),
        "cancel_at_period_end": bool(row.get("cancel_at_period_end")),
        "can_manage": bool(row.get("stripe_customer_id")),
    }


@router.post("/checkout", response_model=UrlOut)
def start_checkout(body: CheckoutRequest, user: CurrentUser) -> dict:
    user_id = str(user.id)
    row = _plan_row(user_id)
    if row.get("stripe_subscription_id") and row.get("status") in _PAID_STATUSES:
        raise HTTPException(
            status_code=409,
            detail="You already have a subscription. Manage it from the billing portal.",
        )
    try:
        customer_id = row.get("stripe_customer_id")
        if not customer_id:
            customer_id = stripe_service.create_customer(user_id, str(getattr(user, "email", "") or ""))
            # Stored at once, so a second click (or a failed Checkout) reuses this customer.
            get_client().table("user_plans").upsert(
                {"user_id": user_id, "stripe_customer_id": customer_id}, on_conflict="user_id"
            ).execute()
        return {"url": stripe_service.create_checkout_session(customer_id, user_id, body.plan)}
    except BillingNotConfigured as exc:
        raise _not_configured(exc) from exc
    except stripe.StripeError as exc:
        raise _provider_error(exc) from exc


@router.post("/portal", response_model=UrlOut)
def open_portal(user: CurrentUser) -> dict:
    row = _plan_row(str(user.id))
    if not row.get("stripe_customer_id"):
        raise HTTPException(status_code=409, detail="There is no billing account to manage yet.")
    try:
        return {"url": stripe_service.create_portal_session(row["stripe_customer_id"])}
    except BillingNotConfigured as exc:
        raise _not_configured(exc) from exc
    except stripe.StripeError as exc:
        raise _provider_error(exc) from exc


def _process_webhook(payload: bytes, signature: str) -> None:
    try:
        event = stripe_service.construct_event(payload, signature)
    except BillingNotConfigured as exc:
        raise _not_configured(exc) from exc
    except InvalidWebhook as exc:
        raise HTTPException(status_code=400, detail="Invalid signature.") from exc

    if event.get("type") not in subscription_service.HANDLED_EVENTS:
        return  # not ours to act on; acknowledge so Stripe stops retrying it
    if not subscription_service.claim_event(event["id"], event["type"]):
        return  # a repeat delivery of something already handled
    try:
        subscription_service.handle_event(event)
    except Exception as exc:
        subscription_service.release_event(event["id"])  # let Stripe's retry run it again
        logger.exception("Could not handle Stripe event %s (%s)", event["id"], event["type"])
        raise HTTPException(status_code=500, detail="Could not process the event.") from exc


@router.post("/webhook")
async def stripe_webhook(request: Request) -> dict:
    # The raw bytes are needed for the signature, so the body is read before anything parses it.
    payload = await request.body()
    signature = request.headers.get("stripe-signature", "")
    await run_in_threadpool(_process_webhook, payload, signature)
    return {}
