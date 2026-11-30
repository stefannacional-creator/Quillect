import { formatBytes } from "@/utils/format";
import type { StorageUsage } from "@/utils/documents";

/** How full the library is: the larger of the document and byte shares, as a percentage. */
export function storagePercent(usage: StorageUsage): number {
  const byDocuments: number = usage.document_count / Math.max(usage.max_documents, 1);
  const byBytes: number = usage.used_bytes / Math.max(usage.max_storage_bytes, 1);
  return Math.round(Math.max(byDocuments, byBytes) * 100);
}

/** "12 of 25 documents · 3.2 MB of 25 MB" with a thin bar. */
export default function StorageMeter({ usage }: { usage: StorageUsage }) {
  const percent: number = storagePercent(usage);
  const tone: string = percent >= 100 ? "bg-danger" : percent >= 80 ? "bg-warn" : "bg-ink-3";
  return (
    <div className="flex items-center gap-3">
      <p className="text-xs tabular-nums text-ink-2">
        {`${usage.document_count.toLocaleString()} of ${usage.max_documents.toLocaleString()} documents · ${formatBytes(
          usage.used_bytes
        )} of ${formatBytes(usage.max_storage_bytes)}`}
      </p>
      <div
        role="progressbar"
        aria-label="Storage used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(percent, 100)}
        className="h-1 w-16 shrink-0 overflow-hidden rounded-full bg-sunken"
      >
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(percent, 100)}%` }} />
      </div>
    </div>
  );
}
