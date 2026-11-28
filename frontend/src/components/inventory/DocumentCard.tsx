"use client";

import Link from "next/link";
import { Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";

import { Button, Card, StatusBadge, badgeStyles } from "@/components/ui";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/format";
import type { DocumentSummary } from "@/lib/types";

interface Props {
  document: DocumentSummary;
  onArchive: (id: string) => void;
  onRestore: (id: string) => void;
  onDeletePermanently: (id: string) => void;
}

export default function DocumentCard({ document, onArchive, onRestore, onDeletePermanently }: Props) {
  const archived = document.status === "archived";

  return (
    <Card className="p-5 transition-shadow hover:shadow-pop">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link
            href={`/inventory/${document.id}`}
            className="block truncate font-serif text-xl font-semibold text-fg transition-colors hover:text-primary"
          >
            {document.title}
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <StatusBadge status={document.status} />
            <span className="text-xs text-subtle">
              Updated {relativeTime(document.updated_at || document.created_at)}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 gap-1.5">
          {archived ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={<ArchiveRestore className="h-4 w-4" />}
                onClick={() => onRestore(document.id)}
              >
                Restore
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="hover:text-danger"
                aria-label={`Delete ${document.title} permanently`}
                title="Delete permanently"
                onClick={() => onDeletePermanently(document.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <>
              <Link
                href={`/inventory/${document.id}?edit=true`}
                aria-label={`Edit ${document.title}`}
                title="Edit"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg"
              >
                <Pencil className="h-4 w-4" />
              </Link>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Archive ${document.title}`}
                title="Archive"
                onClick={() => onArchive(document.id)}
              >
                <Archive className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </div>

      {document.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {document.tags.map((tag) => (
            <Link
              key={tag}
              href={`/inventory?tag=${encodeURIComponent(tag)}`}
              className={cn(badgeStyles("neutral"), "transition-colors hover:bg-primary-soft hover:text-primary")}
            >
              {tag}
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}
