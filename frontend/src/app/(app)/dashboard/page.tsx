"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";

import { useApp } from "@/components/AppContext";
import UsageChart from "@/components/dashboard/UsageChart";
import Banner from "@/components/ui/Banner";
import Skeleton from "@/components/ui/Skeleton";
import {
  fetchDashboard,
  fetchUsageHistory,
  type Dashboard,
  type UsagePoint,
  type UsageRange,
} from "@/utils/dashboard";
import { formatBytes, formatDate, formatUtcDay } from "@/utils/format";

const RANGES: { value: UsageRange; label: string; period: string }[] = [
  { value: "30d", label: "30 days", period: "30 days" },
  { value: "90d", label: "90 days", period: "90 days" },
];

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

/** A labelled figure. The value and its "of …" are separate items so they wrap as units, never mid-number. */
function Stat({
  label,
  value,
  of,
  footer,
}: {
  label: string;
  value: string;
  of?: string;
  footer?: React.ReactNode;
}) {
  return (
    <div className="card min-w-0 p-5">
      <p className="text-xs font-medium text-ink-2">{label}</p>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 text-2xl font-medium tabular-nums text-ink">
        <span className="whitespace-nowrap">{value}</span>
        {of && <span className="whitespace-nowrap text-sm font-normal text-ink-3">of {of}</span>}
      </p>
      {footer}
    </div>
  );
}

export default function DashboardPage(): JSX.Element {
  const { token } = useApp();

  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState<number>(0);

  const [range, setRange] = useState<UsageRange>("30d");
  const [history, setHistory] = useState<UsagePoint[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState<boolean>(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyRetry, setHistoryRetry] = useState<number>(0);

  useEffect(() => {
    const controller: AbortController = new AbortController();
    setLoading(true);
    setError(null);
    fetchDashboard(token, controller.signal)
      .then((result) => {
        setData(result);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(errorText(err));
        setLoading(false);
      });
    return () => controller.abort();
  }, [token, retry]);

  // Separate from the figures: a failing chart must not hide them.
  useEffect(() => {
    const controller: AbortController = new AbortController();
    setHistoryLoading(true);
    setHistoryError(null);
    fetchUsageHistory(token, range, controller.signal)
      .then((points) => {
        setHistory(points);
        setHistoryLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setHistoryError(errorText(err));
        setHistoryLoading(false);
      });
    return () => controller.abort();
  }, [token, range, historyRetry]);

  const heading = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="font-serif text-3xl font-medium tracking-tight text-ink">Dashboard</h1>
      <Link href="/generate" className="btn-primary">
        <Plus className="icon" strokeWidth={1.5} />
        New document
      </Link>
    </div>
  );

  if (loading && !data) {
    return (
      <div className="mx-auto w-full max-w-[1100px] px-6 py-8" aria-busy>
        {heading}
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((n) => (
            <div key={n} className="card space-y-3 p-5">
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-7 w-2/3" />
            </div>
          ))}
        </div>
        <div className="card mt-4 p-5">
          <Skeleton className="h-48 w-full" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="mx-auto w-full max-w-[1100px] px-6 py-8">
        {heading}
        <div className="mt-6">
          <Banner
            tone="danger"
            title="Could not load the dashboard."
            action={
              <button type="button" className="btn-quiet" onClick={() => setRetry((n) => n + 1)}>
                Retry
              </button>
            }
          >
            {error}
          </Banner>
        </div>
      </div>
    );
  }

  if (!data) return <div />;

  const { plan, tokens, storage, recent_documents: recent } = data;
  const percent: number = Math.round((tokens.used / Math.max(tokens.quota, 1)) * 100);
  const resets: string = formatUtcDay(tokens.resets_at);
  const upgrade = (
    <Link href="/billing" className="btn-quiet">
      Upgrade
    </Link>
  );
  const period: string = RANGES.find((r) => r.value === range)?.period ?? "30 days";

  return (
    <div className="mx-auto w-full max-w-[1100px] px-6 py-8">
      {heading}

      {percent >= 100 ? (
        <div className="mt-4">
          <Banner tone="danger" action={upgrade}>
            You have used all of this month&rsquo;s tokens. Generating is paused until {resets}{" "}
            (UTC), or upgrade your plan.
          </Banner>
        </div>
      ) : percent >= 80 ? (
        <div className="mt-4">
          <Banner tone="warn" action={upgrade}>
            You have used {percent}% of this month&rsquo;s tokens.
          </Banner>
        </div>
      ) : null}

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Tokens this month"
          value={tokens.used.toLocaleString()}
          of={tokens.quota.toLocaleString()}
          footer={
            <>
              <div
                role="progressbar"
                aria-label="Tokens used this month"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(percent, 100)}
                className="mt-3 h-1 overflow-hidden rounded-full bg-sunken"
              >
                <div
                  className={`h-full rounded-full ${
                    percent >= 100 ? "bg-danger" : percent >= 80 ? "bg-warn" : "bg-ink-3"
                  }`}
                  style={{ width: `${Math.min(percent, 100)}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-ink-3">Resets {resets} (UTC)</p>
            </>
          }
        />

        <Stat
          label="Documents"
          value={storage.document_count.toLocaleString()}
          of={storage.max_documents.toLocaleString()}
          footer={<p className="mt-2 text-xs text-ink-3">{data.documents_this_month} this month</p>}
        />

        <Stat
          label="Storage"
          value={formatBytes(storage.used_bytes)}
          of={formatBytes(storage.max_storage_bytes)}
        />

        <Stat
          label="Plan"
          value={plan.name}
          footer={
            <p className="mt-2 text-xs text-ink-3">
              {plan.status === "past_due" && "Payment is overdue. "}
              {plan.status === "canceled" && "Canceled. "}
              <Link
                href="/billing"
                className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-accent"
              >
                {plan.id === "free" ? "Upgrade" : "Billing"}
              </Link>
            </p>
          }
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="usage-heading" className="card min-w-0 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="usage-heading" className="text-sm font-medium text-ink">
              Tokens per day
            </h2>
            <div className="flex gap-2" role="group" aria-label="Time range">
              {RANGES.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  aria-pressed={range === r.value}
                  onClick={() => setRange(r.value)}
                  className={`btn-quiet ${range === r.value ? "border-ink text-ink" : ""}`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {historyError && !history ? (
            <Banner
              tone="danger"
              title="Could not load usage."
              action={
                <button type="button" className="btn-quiet" onClick={() => setHistoryRetry((n) => n + 1)}>
                  Retry
                </button>
              }
            >
              {historyError}
            </Banner>
          ) : !history ? (
            <Skeleton className="h-48 w-full" />
          ) : (
            <div className={historyLoading ? "opacity-60" : ""} aria-busy={historyLoading}>
              <UsageChart points={history} periodLabel={period} />
              {historyError && (
                <p role="alert" className="mt-3 text-sm text-danger">
                  Could not refresh: {historyError}
                </p>
              )}
            </div>
          )}
        </section>

        <section aria-labelledby="recent-heading" className="card min-w-0 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 id="recent-heading" className="text-sm font-medium text-ink">
              Recent documents
            </h2>
            <Link href="/documents" className="text-sm text-ink-2 hover:text-ink">
              View all
            </Link>
          </div>
          {recent.length === 0 ? (
            <div className="border-t border-line px-5 py-6" data-testid="first-run">
              <p className="text-sm font-medium text-ink">Your first document in three steps</p>
              <ol className="mt-3 space-y-2.5 text-sm leading-6 text-ink-2">
                <li>
                  <span className="font-medium text-ink">1. Write the brief.</span> Choose a type, say what it should cover, and generate.
                  Choosing Resume (ATS) gives you a form for your details.
                </li>
                <li>
                  <span className="font-medium text-ink">2. Make it yours.</span> Open it from Documents, edit the text, or ask for a section to be rewritten.
                </li>
                <li>
                  <span className="font-medium text-ink">3. Take it with you.</span> Preview the PDF, choose its look, then download it as PDF or Word.
                </li>
              </ol>
              <Link href="/generate" className="btn-primary mt-5">
                Generate your first document
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {recent.map((doc) => (
                <li key={doc.id}>
                  <Link href={`/documents/${doc.id}`} className="block px-5 py-3 hover:bg-sunken">
                    <span className="block truncate text-sm font-medium text-ink">{doc.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-ink-3">
                      {[doc.document_type, formatDate(doc.created_at)].join(" · ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
