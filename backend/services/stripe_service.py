"""
services/stripe_service.py
--------------------------
The only module that talks to Stripe. Configuration is read when a function is called, never at
import, so the app starts and every other route works with no Stripe variables set; a billing
route then answers 503 (BillingNotConfigured) instead.

Environment: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_PRO_MONTHLY, and
FRONTEND_URL (where Checkout and the Customer Portal send people back to).
"""

from __future__ import annotations

import json
import os
from typing import Any

import stripe

from services import plans


class BillingNotConfigured(Exception):
    """A Stripe setting is missing. The message names the variable, never a value."""


class InvalidWebhook(Exception):
    """The webhook body or its signature could not be trusted."""


def _env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise BillingNotConfigured(f"{name} is not set")
    return value


def _api_key() -> str:
    return _env("STRIPE_SECRET_KEY")


def _frontend() -> str:
    return _env("FRONTEND_URL").rstrip("/")


def create_customer(user_id: str, email: str) -> str:
    """A Stripe customer for this user. Returns its id."""
    customer = stripe.Customer.create(
        api_key=_api_key(), email=email or None, metadata={"user_id": user_id}
    )
    return str(customer.id)


def create_checkout_session(customer_id: str, user_id: str, plan_id: str) -> str:
    """A hosted Checkout page that starts a subscription. Returns its URL."""
    price_id = plans.price_for_plan(plan_id)
    if not price_id:
        raise BillingNotConfigured(f"{plans.PRICE_ENV.get(plan_id, 'a price')} is not set")
    base = _frontend()
    session = stripe.checkout.Session.create(
        api_key=_api_key(),
        mode="subscription",
        customer=customer_id,
        client_reference_id=user_id,
        line_items=[{"price": price_id, "quantity": 1}],
        metadata={"user_id": user_id},
        subscription_data={"metadata": {"user_id": user_id}},
        success_url=f"{base}/billing?checkout=success",
        cancel_url=f"{base}/billing?checkout=canceled",
    )
    return str(session.url)


def create_portal_session(customer_id: str) -> str:
    """The hosted page where a customer manages their card, plan and cancellation."""
    session = stripe.billing_portal.Session.create(
        api_key=_api_key(), customer=customer_id, return_url=f"{_frontend()}/billing"
    )
    return str(session.url)


def retrieve_subscription(subscription_id: str) -> dict[str, Any]:
    """The subscription as Stripe has it right now, as a plain dict."""
    return stripe.Subscription.retrieve(subscription_id, api_key=_api_key()).to_dict()


def cancel_subscription(subscription_id: str) -> None:
    """Cancel at once. A subscription Stripe no longer knows about counts as already cancelled."""
    try:
        stripe.Subscription.cancel(subscription_id, api_key=_api_key())
    except stripe.InvalidRequestError as exc:
        if exc.code != "resource_missing":
            raise


def construct_event(payload: bytes, signature: str) -> dict[str, Any]:
    """Check the Stripe-Signature header against the raw body, then return the event as a dict.

    Nothing is parsed before the signature is verified.
    """
    secret = _env("STRIPE_WEBHOOK_SECRET")
    try:
        stripe.Webhook.construct_event(payload, signature, secret)
        return json.loads(payload)
    except (ValueError, stripe.SignatureVerificationError) as exc:
        raise InvalidWebhook("Invalid webhook") from exc
