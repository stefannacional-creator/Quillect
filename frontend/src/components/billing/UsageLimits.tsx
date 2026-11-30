import { formatBytes } from "@/utils/format";
import type { Dashboard } from "@/utils/dashboard";

function Row({ label, used, max, text }: { label: string; used: number; max: number; text: string }) {
  const percent: number = Math.min(100, Math.round((used / Math.max(max, 1)) * 100));
  const tone: string = percent >= 100 ? "bg-danger" : percent >= 80 ? "bg-warn" : "bg-ink-3";
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm text-ink">{label}</p>
        <p className="text-sm tabular-nums text-ink-2">{text}</p>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="mt-2 h-1 overflow-hidden rounded-full bg-sunken"
      >
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** What this month has used, against the limits of the current plan. */
export default function UsageLimits({ data }: { data: Dashboard }) {
  const { tokens, storage } = data;
  return (
    <section aria-labelledby="usage-limits-heading" className="card p-6">
      <h2 id="usage-limits-heading" className="text-sm font-medium text-ink">
        Usage
      </h2>
      <div className="mt-5 space-y-5">
        <Row
          label="Tokens this month"
          used={tokens.used}
          max={tokens.quota}
          text={`${tokens.used.toLocaleString()} of ${tokens.quota.toLocaleString()}`}
        />
        <Row
          label="Saved documents"
          used={storage.document_count}
          max={storage.max_documents}
          text={`${storage.document_count.toLocaleString()} of ${storage.max_documents.toLocaleString()}`}
        />
        <Row
          label="Storage"
          used={storage.used_bytes}
          max={storage.max_storage_bytes}
          text={`${formatBytes(storage.used_bytes)} of ${formatBytes(storage.max_storage_bytes)}`}
        />
      </div>
    </section>
  );
}
