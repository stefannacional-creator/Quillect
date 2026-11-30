"use client";

import { useEffect, useState } from "react";

import Reveal from "@/components/landing/Reveal";
import { Cta } from "@/components/landing/SessionProvider";
import { fetchPlans, priceLabel, type PlanInfo } from "@/utils/billing";
import { formatBytes } from "@/utils/format";

/**
 * Starting is free, and that line is always true, so it is written here. The figures come from
 * the same plan list the app uses and appear when it answers; if it does not (the server may be
 * waking up), the section simply stays short instead of showing numbers that could be stale.
 */
export default function Plans() {
  const [plans, setPlans] = useState<PlanInfo[] | null>(null);

  useEffect(() => {
    const controller: AbortController = new AbortController();
    fetchPlans(controller.signal)
      .then(setPlans)
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  return (
    <section id="plans" aria-labelledby="plans-heading" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto max-w-[1200px] px-6 py-20 lg:py-28">
        <Reveal>
          <h2
            id="plans-heading"
            className="max-w-2xl font-serif text-4xl font-medium leading-tight tracking-tight text-ink sm:text-5xl"
          >
            Start free. Upgrade when you need more.
          </h2>
        </Reveal>
        <Reveal delay={120}>
          <p className="mt-6 max-w-xl text-base leading-7 text-ink-2">
            Create an account and write your first document straight away, with no card. If you
            outgrow the free plan, you can upgrade from inside the app.
          </p>
        </Reveal>

        {plans && plans.length > 0 && (
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:max-w-3xl">
            {plans.map((plan, index) => (
              <Reveal as="article" key={plan.id} delay={index * 120} className="card p-6">
                <h3 className="font-serif text-xl font-medium text-ink">{plan.name}</h3>
                <p className="mt-1 text-sm tabular-nums text-ink-2">{priceLabel(plan.price_usd_month)}</p>
                <ul className="mt-5 space-y-2 text-sm tabular-nums text-ink-2">
                  <li>{plan.monthly_tokens.toLocaleString()} tokens a month</li>
                  <li>{plan.max_documents.toLocaleString()} saved documents</li>
                  <li>{formatBytes(plan.max_storage_bytes)} of storage</li>
                </ul>
              </Reveal>
            ))}
          </div>
        )}

        <Reveal delay={200} className="mt-10">
          <Cta />
        </Reveal>
      </div>
    </section>
  );
}
