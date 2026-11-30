/**
 * utils/billing.ts
 * ----------------
 * Typed calls for /api/billing. Card details are only ever entered on Stripe's own pages:
 * these functions return a URL and the page sends the browser there.
 */

import { ApiError, apiFetch } from "@/utils/apiClient";

export interface PlanInfo {
  id: string;
  name: string;
  /** null until a price has been decided */
  price_usd_month: number | null;
  monthly_tokens: number;
  max_documents: number;
  max_storage_bytes: number;
}

export interface SubscriptionInfo {
  plan: string;
  /** "active" | "trialing" | "past_due" | "canceled" */
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  can_manage: boolean;
}

/** Public: the catalogue needs no sign-in. */
export function fetchPlans(signal?: AbortSignal): Promise<PlanInfo[]> {
  return apiFetch<PlanInfo[]>("/api/billing/plans", { signal });
}

export function fetchSubscription(token: string, signal?: AbortSignal): Promise<SubscriptionInfo> {
  return apiFetch<SubscriptionInfo>("/api/billing/subscription", { token, signal });
}

/** Start a Pro subscription. Returns the Stripe Checkout URL to send the browser to. */
export async function startCheckout(token: string): Promise<string> {
  const result = await apiFetch<{ url: string }>("/api/billing/checkout", {
    token,
    method: "POST",
    body: { plan: "pro" },
  });
  return result.url;
}

/** Returns the Stripe Customer Portal URL (card, plan changes, cancellation). */
export async function openPortal(token: string): Promise<string> {
  const result = await apiFetch<{ url: string }>("/api/billing/portal", { token, method: "POST" });
  return result.url;
}

/** A message fit to show next to a button. */
export function billingErrorText(error: unknown): string {
  if (error instanceof ApiError && error.detail === "billing_not_configured") {
    return "Billing isn't available yet. Please try again later.";
  }
  return error instanceof Error ? error.message : "Something went wrong.";
}

const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  trialing: "Trial",
  past_due: "Past due",
  canceled: "Canceled",
};

export function statusLabel(status: string): string {
  return STATUS_LABEL[status] ?? status;
}

const dollars: Intl.NumberFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/** null → "Price to be announced", 0 → "$0 / month", 15 → "$15 / month". */
export function priceLabel(price: number | null): string {
  if (price === null) return "Price to be announced";
  return `${dollars.format(price)} / month`;
}
