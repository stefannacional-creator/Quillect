import { formatDate } from "@/utils/format";
import { statusLabel, type SubscriptionInfo } from "@/utils/billing";

interface Props {
  subscription: SubscriptionInfo;
  planName: string;
  /** Shown in the corner: the Manage subscription button, when there is something to manage. */
  action?: React.ReactNode;
}

/** The "Current plan" card: which plan, its status, and when it renews or ends. */
export default function PlanSummary({ subscription, planName, action }: Props) {
  const paid: boolean = subscription.plan !== "free";
  const end: string = subscription.current_period_end ? formatDate(subscription.current_period_end) : "";
  const when: string =
    paid && end ? (subscription.cancel_at_period_end ? `Ends ${end}` : `Renews ${end}`) : "";

  return (
    <section aria-labelledby="current-plan-heading" className="card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="current-plan-heading" className="text-xs font-medium text-ink-2">
            Current plan
          </h2>
          <p className="mt-2 font-serif text-3xl font-medium tracking-tight text-ink">{planName}</p>
          <p className="mt-2 text-sm text-ink-2">
            {[statusLabel(subscription.status), when].filter(Boolean).join(" · ")}
          </p>
        </div>
        {action}
      </div>
    </section>
  );
}
