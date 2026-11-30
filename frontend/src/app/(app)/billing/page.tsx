"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useApp } from "@/components/AppContext";
import PlanComparison from "@/components/billing/PlanComparison";
import PlanSummary from "@/components/billing/PlanSummary";
import UsageLimits from "@/components/billing/UsageLimits";
import Banner from "@/components/ui/Banner";
import Skeleton from "@/components/ui/Skeleton";
import {
  billingErrorText,
  fetchPlans,
  fetchSubscription,
  openPortal,
  startCheckout,
  type PlanInfo,
  type SubscriptionInfo,
} from "@/utils/billing";
import { fetchDashboard, type Dashboard } from "@/utils/dashboard";

const POLL_EVERY_MS = 2000;
const POLL_FOR_MS = 20000;

/** What the page knows about coming back from Stripe. */
type Return = "none" | "confirming" | "confirmed" | "late" | "canceled";

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

export default function BillingPage(): JSX.Element {
  const { token, refreshUsage } = useApp();

  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [subscriptionError, setSubscriptionError] = useState<string | null>(null);
  const [plans, setPlans] = useState<PlanInfo[] | null>(null);
  const [plansError, setPlansError] = useState<string | null>(null);
  const [usage, setUsage] = useState<Dashboard | null>(null);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [retry, setRetry] = useState<number>(0);

  const [upgrading, setUpgrading] = useState<boolean>(false);
  const [managing, setManaging] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [returned, setReturned] = useState<Return>("none");
  const polling = useRef<boolean>(false);

  // The three requests are independent: one failing must not hide the others.
  useEffect(() => {
    const controller: AbortController = new AbortController();
    const ignore = (): boolean => controller.signal.aborted;
    setSubscriptionError(null);
    setPlansError(null);
    setUsageError(null);

    fetchSubscription(token, controller.signal)
      .then((s) => !ignore() && setSubscription(s))
      .catch((e: unknown) => !ignore() && setSubscriptionError(errorText(e)));
    fetchPlans(controller.signal)
      .then((p) => !ignore() && setPlans(p))
      .catch((e: unknown) => !ignore() && setPlansError(errorText(e)));
    fetchDashboard(token, controller.signal)
      .then((d) => !ignore() && setUsage(d))
      .catch((e: unknown) => !ignore() && setUsageError(errorText(e)));
    return () => controller.abort();
  }, [token, retry]);

  // Coming back from Stripe: ?checkout=success or ?checkout=canceled. The query string is
  // cleared as soon as it has been read, so a reload does not repeat the message.
  useEffect(() => {
    const result: string | null = new URLSearchParams(window.location.search).get("checkout");
    if (!result) return;
    window.history.replaceState(null, "", "/billing");
    if (result === "canceled") {
      setReturned("canceled");
      return;
    }
    if (result !== "success" || polling.current) return;

    // The webhook that upgrades the plan can arrive a moment after the browser does, so ask
    // until the plan changes (or give up after a while) instead of assuming it already has.
    polling.current = true;
    setReturned("confirming");
    let stopped = false;
    const started: number = Date.now();
    const tick = async (): Promise<void> => {
      if (stopped) return;
      try {
        const latest: SubscriptionInfo = await fetchSubscription(token);
        if (stopped) return;
        if (latest.plan !== "free") {
          setSubscription(latest);
          setReturned("confirmed");
          void refreshUsage();
          void fetchDashboard(token).then((d) => !stopped && setUsage(d)).catch(() => undefined);
          return;
        }
      } catch {
        // keep trying until the time is up
      }
      if (Date.now() - started >= POLL_FOR_MS) {
        setReturned("late");
        return;
      }
      setTimeout(tick, POLL_EVERY_MS);
    };
    void tick();
    return () => {
      stopped = true;
      polling.current = false;
    };
  }, [token, refreshUsage]);

  const goTo = useCallback(async (getUrl: () => Promise<string>, busy: (v: boolean) => void) => {
    busy(true);
    setActionError(null);
    try {
      window.location.assign(await getUrl());
    } catch (error) {
      setActionError(billingErrorText(error));
      busy(false);
    }
  }, []);

  const upgrade = (): Promise<void> => goTo(() => startCheckout(token), setUpgrading);
  const manage = (): Promise<void> => goTo(() => openPortal(token), setManaging);

  const planName: string =
    plans?.find((p) => p.id === subscription?.plan)?.name ?? (subscription?.plan === "pro" ? "Pro" : "Free");
  const canManage: boolean = Boolean(subscription?.can_manage);

  return (
    <div className="mx-auto w-full max-w-[860px] px-6 py-8">
      <h1 className="font-serif text-3xl font-medium tracking-tight text-ink">Billing</h1>

      <div className="mt-6 space-y-4">
        {returned === "confirming" && <Banner>Confirming your payment…</Banner>}
        {returned === "confirmed" && (
          <Banner>Thank you. Your plan is now {planName}, and the new limits apply straight away.</Banner>
        )}
        {returned === "late" && (
          <Banner
            action={
              <button type="button" className="btn-quiet" onClick={() => setRetry((n) => n + 1)}>
                Refresh
              </button>
            }
          >
            Your payment went through. Your plan will update in a moment; refresh if it does not.
          </Banner>
        )}
        {returned === "canceled" && (
          <Banner>Checkout was canceled. You have not been charged.</Banner>
        )}

        {subscription?.status === "past_due" && (
          <Banner
            tone="danger"
            title="Payment failed."
            action={
              <button type="button" className="btn-quiet" onClick={manage} disabled={managing || !canManage}>
                {managing ? "Opening" : "Update payment method"}
              </button>
            }
          >
            Update your payment method to keep your plan.
          </Banner>
        )}

        {actionError && <Banner tone="danger">{actionError}</Banner>}

        {subscriptionError ? (
          <Banner
            tone="danger"
            title="Could not load your plan."
            action={
              <button type="button" className="btn-quiet" onClick={() => setRetry((n) => n + 1)}>
                Retry
              </button>
            }
          >
            {subscriptionError}
          </Banner>
        ) : !subscription ? (
          <div aria-busy className="card space-y-3 p-6">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-3 w-48" />
          </div>
        ) : (
          <PlanSummary
            subscription={subscription}
            planName={planName}
            action={
              canManage && (
                <button type="button" className="btn-quiet" onClick={manage} disabled={managing}>
                  {managing ? "Opening" : "Manage subscription"}
                </button>
              )
            }
          />
        )}

        {usageError ? (
          <Banner tone="danger" title="Could not load your usage.">
            {usageError}
          </Banner>
        ) : !usage ? (
          <div aria-busy className="card space-y-4 p-6">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-full" />
          </div>
        ) : (
          <UsageLimits data={usage} />
        )}

        <h2 className="pt-4 font-serif text-xl font-medium tracking-tight text-ink">Plans</h2>
        {plansError ? (
          <Banner
            tone="danger"
            title="Could not load the plans."
            action={
              <button type="button" className="btn-quiet" onClick={() => setRetry((n) => n + 1)}>
                Retry
              </button>
            }
          >
            {plansError}
          </Banner>
        ) : !plans ? (
          <div aria-busy className="grid gap-4 sm:grid-cols-2">
            {[0, 1].map((n) => (
              <div key={n} className="card space-y-3 p-6">
                <Skeleton className="h-6 w-24" />
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-3 w-40" />
              </div>
            ))}
          </div>
        ) : (
          <PlanComparison
            plans={plans}
            currentPlanId={subscription ? subscription.plan : null}
            canManage={canManage}
            upgrading={upgrading}
            managing={managing}
            onUpgrade={upgrade}
            onManage={manage}
          />
        )}
      </div>
    </div>
  );
}
