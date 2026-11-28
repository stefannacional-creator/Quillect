import Link from "next/link";
import { FileText, FilePlus } from "lucide-react";

import { EmptyState, Panel, StatusBadge, buttonStyles } from "@/components/ui";
import { shortDate } from "@/lib/format";
import type { DocumentSummary } from "@/lib/types";

export default function RecentDocuments({ documents }: { documents: DocumentSummary[] }) {
  return (
    <Panel
      title="Recent documents"
      action={
        <Link href="/inventory" className="text-sm font-medium text-primary hover:underline">
          View all
        </Link>
      }
    >
      {documents.length === 0 ? (
        <div className="p-5">
          <EmptyState
            icon={<FileText />}
            title="No documents yet"
            description="Describe a topic and Quillect will plan and write your first document."
            action={
              <Link href="/inventory/new" className={buttonStyles()}>
                <FilePlus className="h-4 w-4" />
                Create a document
              </Link>
            }
          />
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {documents.map((document) => (
            <li key={document.id}>
              <Link
                href={`/inventory/${document.id}`}
                className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-3.5 transition-colors hover:bg-surface-2 sm:grid-cols-[1fr_auto_5rem]"
              >
                <span className="truncate text-sm font-medium text-fg">{document.title}</span>
                <StatusBadge status={document.status} />
                <span className="col-span-2 text-xs text-subtle sm:col-span-1 sm:text-right">
                  {shortDate(document.updated_at || document.created_at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
