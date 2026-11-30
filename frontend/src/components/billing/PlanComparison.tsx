import { priceLabel, type PlanInfo } from "@/utils/billing";
import { formatBytes } from "@/utils/format";

interface Props {
  plans: PlanInfo[];
  /** null while the user's own plan is unknown: nothing is marked and no buttons show. */
  currentPlanId: string | null;
  canManage: boolean;
  upgrading: boolean;
  managing: boolean;
  onUpgrade: () => void;
  onManage: () => void;
}

/** The plans side by side. Every figure comes from the API; nothing here is hard-coded. */
export default function PlanComparison({
  plans,
  currentPlanId,
  canManage,
  upgrading,
  managing,
  onUpgrade,
  onManage,
}: Props) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {plans.map((plan) => {
        const current: boolean = plan.id === currentPlanId;
        const upgradeable: boolean = currentPlanId !== null && plan.id !== "free" && !current;
        return (
          <section
            key={plan.id}
            aria-labelledby={`plan-${plan.id}`}
            className={`card flex min-w-0 flex-col p-6 ${current ? "border-ink" : ""}`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <h3 id={`plan-${plan.id}`} className="font-serif text-xl font-medium text-ink">
                {plan.name}
              </h3>
              {current && <span className="text-xs font-medium text-ink-2">Current plan</span>}
            </div>
            <p className="mt-1 text-sm tabular-nums text-ink-2">{priceLabel(plan.price_usd_month)}</p>

            <ul className="mt-5 space-y-2 text-sm tabular-nums text-ink-2">
              <li>{plan.monthly_tokens.toLocaleString()} tokens a month</li>
              <li>{plan.max_documents.toLocaleString()} saved documents</li>
              <li>{formatBytes(plan.max_storage_bytes)} of storage</li>
            </ul>

            <div className="mt-6 flex-1" />
            {upgradeable && (
              <button type="button" className="btn-primary w-full" onClick={onUpgrade} disabled={upgrading}>
                {upgrading ? "Opening checkout" : `Upgrade to ${plan.name}`}
              </button>
            )}
            {current && plan.id !== "free" && canManage && (
              <button type="button" className="btn-quiet w-full py-2" onClick={onManage} disabled={managing}>
                {managing ? "Opening" : "Manage subscription"}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}
