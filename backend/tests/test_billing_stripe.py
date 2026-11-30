"""Stripe billing (QUI-026): checkout, portal, webhook and the plan state they keep."""

import hashlib
import hmac
import json
import logging
import time
from types import SimpleNamespace

import pytest
import stripe

from routes import account, billing
from services import plans, stripe_service

A = "aaaaaaaa-0000-0000-0000-00000000000a"
B = "bbbbbbbb-0000-0000-0000-00000000000b"
SECRET = "whsec_test_secret"
KEY = "sk_test_123"
PRO_PRICE = "price_pro_monthly"
PERIOD_END = 1_798_761_600          # 2027-01-01T00:00:00Z


@pytest.fixture
def configured(monkeypatch):
    monkeypatch.setenv("STRIPE_SECRET_KEY", KEY)
    monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", SECRET)
    monkeypatch.setenv("STRIPE_PRICE_PRO_MONTHLY", PRO_PRICE)
    monkeypatch.setenv("FRONTEND_URL", "https://app.example.com/")


@pytest.fixture
def unconfigured(monkeypatch):
    for name in ("STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_PRICE_PRO_MONTHLY", "FRONTEND_URL"):
        monkeypatch.delenv(name, raising=False)


class FakeStripe:
    """Stands in for the Stripe SDK: records calls and serves subscriptions from a dict."""

    def __init__(self):
        self.subs: dict[str, dict] = {}
        self.calls: dict[str, list] = {"customer": [], "checkout": [], "portal": [], "cancel": [], "retrieve": []}
        self.fail_retrieve = False
        self.fail_checkout = False

    def install(self, monkeypatch):
        def retrieve(sub_id, **kwargs):
            self.calls["retrieve"].append(sub_id)
            if self.fail_retrieve:
                raise RuntimeError("stripe is down")
            if sub_id not in self.subs:
                raise stripe.InvalidRequestError("No such subscription", "id", code="resource_missing")
            return SimpleNamespace(to_dict=lambda: json.loads(json.dumps(self.subs[sub_id])))

        def cancel(sub_id, **kwargs):
            self.calls["cancel"].append(sub_id)
            if sub_id not in self.subs:
                raise stripe.InvalidRequestError("No such subscription", "id", code="resource_missing")

        def customer(**kwargs):
            self.calls["customer"].append(kwargs)
            return SimpleNamespace(id="cus_new")

        def checkout(**kwargs):
            self.calls["checkout"].append(kwargs)
            if self.fail_checkout:
                raise stripe.APIConnectionError("cannot connect")
            return SimpleNamespace(url="https://checkout.stripe.test/c/pay_1")

        def portal(**kwargs):
            self.calls["portal"].append(kwargs)
            return SimpleNamespace(url="https://billing.stripe.test/p/session_1")

        monkeypatch.setattr(stripe.Subscription, "retrieve", retrieve)
        monkeypatch.setattr(stripe.Subscription, "cancel", cancel)
        monkeypatch.setattr(stripe.Customer, "create", customer)
        monkeypatch.setattr(stripe.checkout.Session, "create", checkout)
        monkeypatch.setattr(stripe.billing_portal.Session, "create", portal)
        return self


@pytest.fixture
def fake_stripe(monkeypatch, configured):
    return FakeStripe().install(monkeypatch)


def sub(sub_id="sub_1", status="active", price=PRO_PRICE, customer="cus_1", user_id=A,
        cancel=False, period_on_items=True):
    """A subscription as Stripe returns it. Newer API versions keep the period end on the items."""
    item = {"price": {"id": price}}
    data = {"id": sub_id, "status": status, "customer": customer, "cancel_at_period_end": cancel,
            "metadata": {"user_id": user_id} if user_id else {}, "items": {"data": [item]}}
    if period_on_items:
        item["current_period_end"] = PERIOD_END
    else:
        data["current_period_end"] = PERIOD_END
    return data


def event(kind, obj, event_id="evt_1"):
    return {"id": event_id, "type": kind, "data": {"object": obj}}


def signed(payload: bytes, secret=SECRET, timestamp=None):
    t = int(timestamp if timestamp is not None else time.time())
    digest = hmac.new(secret.encode(), f"{t}.".encode() + payload, hashlib.sha256).hexdigest()
    return {"Stripe-Signature": f"t={t},v1={digest}", "Content-Type": "application/json"}


@pytest.fixture
def client(make_client):
    return make_client(billing.router, "/api/billing", user_id=A, email="ada@example.com")


@pytest.fixture
def anonymous(make_client):
    return make_client(billing.router, "/api/billing", user_id="nobody")


def send(client, evt, headers=None, body=None):
    payload = body if body is not None else json.dumps(evt).encode()
    return client.post("/api/billing/webhook", content=payload,
                       headers=headers if headers is not None else signed(payload))


def plan_row(db, user=A):
    return next((r for r in db.tables.get("user_plans", []) if r["user_id"] == user), None)


# ================================================================ webhook: signature


def test_a_correctly_signed_event_is_accepted(db, fake_stripe, anonymous):
    assert send(anonymous, event("ping", {})).status_code == 200


@pytest.mark.parametrize("make_headers", [
    lambda p: {},                                                       # no header
    lambda p: {"Stripe-Signature": "garbage"},
    lambda p: signed(p, secret="whsec_someone_else"),                   # wrong secret
    lambda p: signed(p, timestamp=time.time() - 3600),                  # too old (replay)
])
def test_a_bad_signature_is_a_400_and_touches_nothing(db, fake_stripe, anonymous, make_headers):
    fake_stripe.subs["sub_1"] = sub()
    payload = json.dumps(event("customer.subscription.updated", {"id": "sub_1"})).encode()
    res = anonymous.post("/api/billing/webhook", content=payload, headers=make_headers(payload))
    assert res.status_code == 400
    assert db.tables.get("stripe_events", []) == [] and db.tables.get("user_plans", []) == []
    assert fake_stripe.calls["retrieve"] == []


def test_a_tampered_body_is_rejected(db, fake_stripe, anonymous):
    original = json.dumps(event("customer.subscription.updated", {"id": "sub_1"})).encode()
    headers = signed(original)
    forged = json.dumps(event("customer.subscription.updated", {"id": "sub_EVIL"})).encode()
    assert anonymous.post("/api/billing/webhook", content=forged, headers=headers).status_code == 400


def test_the_signature_is_checked_before_the_body_is_parsed(db, fake_stripe, anonymous):
    res = anonymous.post("/api/billing/webhook", content=b"not json at all",
                         headers={"Stripe-Signature": "t=1,v1=00"})
    assert res.status_code == 400   # a 400 for the signature, not a crash for the JSON


def test_events_we_do_not_handle_are_acknowledged_and_ignored(db, fake_stripe, anonymous):
    assert send(anonymous, event("customer.created", {"id": "cus_1"})).status_code == 200
    assert db.tables.get("stripe_events", []) == []


# ================================================================ webhook: not configured


def test_the_webhook_is_503_without_configuration_and_the_app_still_boots(db, unconfigured, anonymous):
    res = anonymous.post("/api/billing/webhook", content=b"{}", headers={"Stripe-Signature": "x"})
    assert res.status_code == 503 and res.json()["detail"] == "billing_not_configured"


def test_importing_the_billing_routes_needs_no_stripe_settings(unconfigured):
    import importlib
    importlib.reload(billing)          # would raise if anything read the environment at import
    assert billing.router.routes


# ================================================================ webhook: handlers


@pytest.mark.parametrize("period_on_items", [True, False])
def test_checkout_completed_gives_the_user_pro(db, fake_stripe, anonymous, period_on_items):
    fake_stripe.subs["sub_1"] = sub(period_on_items=period_on_items)
    res = send(anonymous, event("checkout.session.completed",
                                {"mode": "subscription", "subscription": "sub_1", "client_reference_id": A}))
    assert res.status_code == 200
    row = plan_row(db)
    assert (row["plan"], row["status"]) == ("pro", "active")
    assert (row["stripe_customer_id"], row["stripe_subscription_id"]) == ("cus_1", "sub_1")
    assert row["current_period_end"].startswith("2027-01-01T00:00:00") and row["cancel_at_period_end"] is False


def test_a_one_off_payment_checkout_is_ignored(db, fake_stripe, anonymous):
    send(anonymous, event("checkout.session.completed", {"mode": "payment", "id": "cs_1"}))
    assert plan_row(db) is None and fake_stripe.calls["retrieve"] == []


def test_cancel_at_period_end_is_recorded(db, fake_stripe, anonymous):
    fake_stripe.subs["sub_1"] = sub(cancel=True)
    send(anonymous, event("customer.subscription.updated", {"id": "sub_1"}))
    row = plan_row(db)
    assert row["plan"] == "pro" and row["cancel_at_period_end"] is True


@pytest.mark.parametrize("invoice", [
    {"subscription": "sub_1"},                                                          # older API shape
    {"parent": {"subscription_details": {"subscription": "sub_1"}}},                    # newer API shape
])
def test_payment_failed_then_paid_moves_the_status(db, fake_stripe, anonymous, invoice):
    fake_stripe.subs["sub_1"] = sub(status="active")
    send(anonymous, event("customer.subscription.created", {"id": "sub_1"}, "evt_a"))
    fake_stripe.subs["sub_1"] = sub(status="past_due")
    send(anonymous, event("invoice.payment_failed", invoice, "evt_b"))
    assert plan_row(db)["status"] == "past_due" and plan_row(db)["plan"] == "pro"
    fake_stripe.subs["sub_1"] = sub(status="active")
    send(anonymous, event("invoice.paid", invoice, "evt_c"))
    assert plan_row(db)["status"] == "active"


def test_deleting_the_subscription_returns_to_free_but_keeps_the_customer(db, fake_stripe, anonymous):
    fake_stripe.subs["sub_1"] = sub()
    send(anonymous, event("customer.subscription.created", {"id": "sub_1"}, "evt_a"))
    send(anonymous, event("customer.subscription.deleted", sub(status="canceled"), "evt_b"))
    row = plan_row(db)
    assert (row["plan"], row["status"]) == ("free", "active")
    assert row["stripe_subscription_id"] is None and row["current_period_end"] is None
    assert row["stripe_customer_id"] == "cus_1" and row["cancel_at_period_end"] is False


def test_a_late_updated_event_cannot_bring_back_a_cancelled_plan(db, fake_stripe, anonymous):
    fake_stripe.subs["sub_1"] = sub()
    send(anonymous, event("customer.subscription.created", {"id": "sub_1"}, "evt_a"))
    send(anonymous, event("customer.subscription.deleted", sub(status="canceled"), "evt_b"))
    # the 'updated' event from before the cancellation arrives last; Stripe now says canceled
    fake_stripe.subs["sub_1"] = sub(status="canceled")
    send(anonymous, event("customer.subscription.updated", {"id": "sub_1"}, "evt_c"))
    assert plan_row(db)["plan"] == "free"


def test_an_old_subscription_ending_does_not_downgrade_a_newer_one(db, fake_stripe, anonymous):
    fake_stripe.subs["sub_new"] = sub(sub_id="sub_new")
    send(anonymous, event("customer.subscription.created", {"id": "sub_new"}, "evt_a"))
    send(anonymous, event("customer.subscription.deleted", sub(sub_id="sub_old", status="canceled"), "evt_b"))
    row = plan_row(db)
    assert (row["plan"], row["stripe_subscription_id"]) == ("pro", "sub_new")


@pytest.mark.parametrize("stripe_status", ["unpaid", "paused", "incomplete_expired"])
def test_statuses_that_mean_no_access_end_the_plan(db, fake_stripe, anonymous, stripe_status):
    fake_stripe.subs["sub_1"] = sub()
    send(anonymous, event("customer.subscription.created", {"id": "sub_1"}, "evt_a"))
    fake_stripe.subs["sub_1"] = sub(status=stripe_status)
    send(anonymous, event("customer.subscription.updated", {"id": "sub_1"}, "evt_b"))
    assert plan_row(db)["plan"] == "free"


def test_an_incomplete_subscription_grants_nothing_yet(db, fake_stripe, anonymous):
    fake_stripe.subs["sub_1"] = sub(status="incomplete")
    send(anonymous, event("customer.subscription.created", {"id": "sub_1"}))
    assert plan_row(db) is None


def test_an_unknown_price_leaves_the_plan_alone_and_logs_a_warning(db, fake_stripe, anonymous, caplog):
    fake_stripe.subs["sub_1"] = sub(price="price_something_else")
    with caplog.at_level(logging.WARNING):
        res = send(anonymous, event("customer.subscription.updated", {"id": "sub_1"}))
    assert res.status_code == 200 and plan_row(db) is None
    assert "not one of ours" in caplog.text


def test_a_subscription_of_an_unknown_user_changes_nothing(db, fake_stripe, anonymous, caplog):
    fake_stripe.subs["sub_1"] = sub(user_id=None, customer="cus_stranger")
    with caplog.at_level(logging.WARNING):
        assert send(anonymous, event("customer.subscription.updated", {"id": "sub_1"})).status_code == 200
    assert db.tables.get("user_plans", []) == [] and "no known user" in caplog.text


def test_a_user_can_be_found_by_their_stored_customer_id(db, fake_stripe, anonymous):
    db.seed("user_plans", {"user_id": B, "plan": "free", "status": "active", "stripe_customer_id": "cus_b"})
    fake_stripe.subs["sub_b"] = sub(sub_id="sub_b", user_id=None, customer="cus_b")   # no metadata
    send(anonymous, event("customer.subscription.updated", {"id": "sub_b"}))
    assert plan_row(db, B)["plan"] == "pro" and plan_row(db, B)["stripe_subscription_id"] == "sub_b"


def test_another_users_plan_is_never_touched(db, fake_stripe, anonymous):
    db.seed("user_plans", {"user_id": B, "plan": "free", "status": "active"})
    fake_stripe.subs["sub_1"] = sub()
    send(anonymous, event("customer.subscription.created", {"id": "sub_1"}))
    assert plan_row(db, B)["plan"] == "free" and plan_row(db, A)["plan"] == "pro"


def test_documents_are_untouched_when_a_plan_ends(db, fake_stripe, anonymous):
    db.seed("documents", {"user_id": A, "title": "keep me", "file_name": "k.md", "file_size": 1})
    fake_stripe.subs["sub_1"] = sub()
    send(anonymous, event("customer.subscription.created", {"id": "sub_1"}, "evt_a"))
    send(anonymous, event("customer.subscription.deleted", sub(status="canceled"), "evt_b"))
    assert [d["title"] for d in db.tables["documents"]] == ["keep me"]


# ================================================================ webhook: idempotency and failure


def test_a_repeat_delivery_is_handled_once(db, fake_stripe, anonymous):
    fake_stripe.subs["sub_1"] = sub()
    evt = event("customer.subscription.created", {"id": "sub_1"}, "evt_same")
    assert send(anonymous, evt).status_code == 200
    assert send(anonymous, evt).status_code == 200
    assert fake_stripe.calls["retrieve"] == ["sub_1"]
    assert [e["id"] for e in db.tables["stripe_events"]] == ["evt_same"]


def test_a_failed_handler_is_a_500_forgets_the_event_and_the_retry_works(db, fake_stripe, anonymous):
    fake_stripe.subs["sub_1"] = sub()
    evt = event("customer.subscription.created", {"id": "sub_1"}, "evt_flaky")
    fake_stripe.fail_retrieve = True
    assert send(anonymous, evt).status_code == 500
    assert db.tables["stripe_events"] == [] and plan_row(db) is None
    fake_stripe.fail_retrieve = False
    assert send(anonymous, evt).status_code == 200            # Stripe's retry
    assert plan_row(db)["plan"] == "pro"


def test_secrets_never_reach_the_logs(db, fake_stripe, anonymous, caplog):
    fake_stripe.fail_retrieve = True
    with caplog.at_level(logging.DEBUG):
        send(anonymous, event("customer.subscription.created", {"id": "sub_1"}))
        anonymous.post("/api/billing/webhook", content=b"{}", headers={"Stripe-Signature": "t=1,v1=00"})
    assert KEY not in caplog.text and SECRET not in caplog.text


# ================================================================ checkout


def test_checkout_creates_a_customer_once_and_a_session_with_the_right_details(db, fake_stripe, client):
    res = client.post("/api/billing/checkout", json={"plan": "pro"})
    assert res.status_code == 200 and res.json() == {"url": "https://checkout.stripe.test/c/pay_1"}

    [customer] = fake_stripe.calls["customer"]
    assert customer["email"] == "ada@example.com" and customer["metadata"] == {"user_id": A}
    assert plan_row(db)["stripe_customer_id"] == "cus_new"            # stored straight away

    [session] = fake_stripe.calls["checkout"]
    assert session["mode"] == "subscription" and session["customer"] == "cus_new"
    assert session["client_reference_id"] == A and session["metadata"] == {"user_id": A}
    assert session["subscription_data"] == {"metadata": {"user_id": A}}
    assert session["line_items"] == [{"price": PRO_PRICE, "quantity": 1}]
    assert session["success_url"] == "https://app.example.com/billing?checkout=success"
    assert session["cancel_url"] == "https://app.example.com/billing?checkout=canceled"
    assert session["api_key"] == KEY


def test_checkout_reuses_the_stored_customer(db, fake_stripe, client):
    db.seed("user_plans", {"user_id": A, "plan": "free", "status": "active", "stripe_customer_id": "cus_old"})
    client.post("/api/billing/checkout", json={"plan": "pro"})
    assert fake_stripe.calls["customer"] == [] and fake_stripe.calls["checkout"][0]["customer"] == "cus_old"


def test_a_second_attempt_after_an_abandoned_checkout_reuses_the_customer(db, fake_stripe, client):
    client.post("/api/billing/checkout", json={"plan": "pro"})
    client.post("/api/billing/checkout", json={"plan": "pro"})
    assert len(fake_stripe.calls["customer"]) == 1 and len(fake_stripe.calls["checkout"]) == 2


@pytest.mark.parametrize("status", ["active", "trialing", "past_due"])
def test_someone_already_subscribed_cannot_buy_again(db, fake_stripe, client, status):
    db.seed("user_plans", {"user_id": A, "plan": "pro", "status": status, "stripe_subscription_id": "sub_1",
                           "stripe_customer_id": "cus_1"})
    res = client.post("/api/billing/checkout", json={"plan": "pro"})
    assert res.status_code == 409 and "portal" in res.json()["detail"]
    assert fake_stripe.calls["checkout"] == []


def test_someone_whose_subscription_ended_can_subscribe_again(db, fake_stripe, client):
    db.seed("user_plans", {"user_id": A, "plan": "free", "status": "active", "stripe_customer_id": "cus_1",
                           "stripe_subscription_id": None})
    assert client.post("/api/billing/checkout", json={"plan": "pro"}).status_code == 200


@pytest.mark.parametrize("body", [{"plan": "free"}, {"plan": "enterprise"}, {}, {"plan": 1}])
def test_only_a_paid_plan_can_be_bought(db, fake_stripe, client, body):
    assert client.post("/api/billing/checkout", json=body).status_code == 422
    assert fake_stripe.calls["checkout"] == []


@pytest.mark.parametrize("missing", ["STRIPE_SECRET_KEY", "STRIPE_PRICE_PRO_MONTHLY", "FRONTEND_URL"])
def test_checkout_is_503_if_any_setting_is_missing(db, fake_stripe, client, monkeypatch, missing):
    monkeypatch.delenv(missing)
    res = client.post("/api/billing/checkout", json={"plan": "pro"})
    assert res.status_code == 503 and res.json()["detail"] == "billing_not_configured"
    assert fake_stripe.calls["checkout"] == []


def test_a_stripe_outage_is_a_502_not_a_crash(db, fake_stripe, client):
    fake_stripe.fail_checkout = True
    res = client.post("/api/billing/checkout", json={"plan": "pro"})
    assert res.status_code == 502 and "payment provider" in res.json()["detail"]


# ================================================================ portal


def test_the_portal_needs_a_billing_account(db, fake_stripe, client):
    assert client.post("/api/billing/portal").status_code == 409
    assert fake_stripe.calls["portal"] == []


def test_the_portal_returns_a_session_that_comes_back_to_billing(db, fake_stripe, client):
    db.seed("user_plans", {"user_id": A, "plan": "pro", "status": "active", "stripe_customer_id": "cus_1"})
    res = client.post("/api/billing/portal")
    assert res.json() == {"url": "https://billing.stripe.test/p/session_1"}
    assert fake_stripe.calls["portal"][0]["customer"] == "cus_1"
    assert fake_stripe.calls["portal"][0]["return_url"] == "https://app.example.com/billing"


def test_the_portal_is_503_without_configuration(db, unconfigured, client):
    db.seed("user_plans", {"user_id": A, "plan": "pro", "status": "active", "stripe_customer_id": "cus_1"})
    assert client.post("/api/billing/portal").json()["detail"] == "billing_not_configured"


# ================================================================ subscription and plans


def test_a_new_user_is_on_the_free_plan_and_cannot_manage_billing(db, unconfigured, client):
    assert client.get("/api/billing/subscription").json() == {
        "plan": "free", "status": "active", "current_period_end": None,
        "cancel_at_period_end": False, "can_manage": False}


def test_a_subscriber_sees_their_plan_and_period(db, unconfigured, client):
    db.seed("user_plans", {"user_id": A, "plan": "pro", "status": "active", "stripe_customer_id": "cus_1",
                           "current_period_end": "2027-01-01T00:00:00+00:00", "cancel_at_period_end": True})
    assert client.get("/api/billing/subscription").json() == {
        "plan": "pro", "status": "active", "current_period_end": "2027-01-01T00:00:00+00:00",
        "cancel_at_period_end": True, "can_manage": True}


def test_a_cancelled_plan_reads_as_free_with_the_raw_status(db, unconfigured, client):
    db.seed("user_plans", {"user_id": A, "plan": "pro", "status": "canceled"})
    body = client.get("/api/billing/subscription").json()
    assert (body["plan"], body["status"]) == ("free", "canceled")


def test_the_plan_list_is_public_and_complete(db, unconfigured, anonymous):
    body = anonymous.get("/api/billing/plans").json()
    assert [p["id"] for p in body] == ["free", "pro"]
    pro = body[1]
    assert pro["monthly_tokens"] == plans.PLANS["pro"].monthly_tokens and pro["price_usd_month"] is None
    assert body[0]["price_usd_month"] == 0 and set(pro) == {
        "id", "name", "price_usd_month", "monthly_tokens", "max_documents", "max_storage_bytes"}


# ================================================================ price mapping


def test_price_ids_map_to_plans_only_when_configured(configured, monkeypatch):
    assert plans.plan_for_price(PRO_PRICE) == "pro"
    assert plans.plan_for_price("price_other") is None and plans.plan_for_price(None) is None
    monkeypatch.delenv("STRIPE_PRICE_PRO_MONTHLY")
    assert plans.plan_for_price(PRO_PRICE) is None


# ================================================================ account deletion cancels the subscription


@pytest.fixture
def delete_client(make_client):
    return make_client(account.router, "/api/account", user_id=A, email="ada@example.com")


def delete(client):
    now = int(time.time())
    import base64
    def part(d): return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
    token = f"{part({'alg': 'HS256'})}.{part({'iat': now, 'amr': [{'method': 'password', 'timestamp': now}]})}.sig"
    return client.request("DELETE", "/api/account", json={"confirm_email": "ada@example.com"},
                          headers={"Authorization": f"Bearer {token}"})


def seed_subscriber(db):
    db.seed("user_plans", {"user_id": A, "plan": "pro", "status": "active", "stripe_subscription_id": "sub_1",
                           "stripe_customer_id": "cus_1"})


def test_deleting_an_account_cancels_its_subscription_first(db, fake_stripe, delete_client):
    seed_subscriber(db)
    fake_stripe.subs["sub_1"] = sub()
    assert delete(delete_client).status_code == 204
    assert fake_stripe.calls["cancel"] == ["sub_1"] and db.auth.admin.deleted == [A]


def test_a_subscription_stripe_no_longer_knows_does_not_block_deletion(db, fake_stripe, delete_client):
    seed_subscriber(db)       # sub_1 is not in fake_stripe.subs: Stripe answers resource_missing
    assert delete(delete_client).status_code == 204


def test_if_the_subscription_cannot_be_cancelled_nothing_is_deleted(db, fake_stripe, delete_client, monkeypatch):
    seed_subscriber(db)
    db.seed("documents", {"user_id": A, "title": "t", "file_name": "f.md", "file_size": 1})
    monkeypatch.setattr(stripe.Subscription, "cancel", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("down")))
    assert delete(delete_client).status_code == 502
    assert db.auth.admin.deleted == [] and len(db.tables["documents"]) == 1

