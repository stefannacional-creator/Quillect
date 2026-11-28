"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FilePlus, FileSearch, FileText } from "lucide-react";

import DocumentCard from "@/components/inventory/DocumentCard";
import DocumentFilter, { type DocumentFilters } from "@/components/inventory/DocumentFilter";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Alert,
  Button,
  EmptyState,
  PageHeader,
  Pagination,
  Skeleton,
  buttonStyles,
} from "@/components/ui";
import { deleteDocument, listDocuments, updateDocument } from "@/lib/api";
import type { DocumentsResponse } from "@/lib/types";

const PER_PAGE = 20;

export default function InventoryPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const confirm = useConfirm();
  const toast = useToast();

  const [data, setData] = useState<DocumentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const filters = useMemo<DocumentFilters>(
    () => ({
      search: searchParams.get("search") || "",
      status: searchParams.get("status") || "",
      tag: searchParams.get("tag") || "",
    }),
    [searchParams]
  );
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  // Ignore a slow response that arrives after the filters have already changed.
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    listDocuments({ ...filters, page, per_page: PER_PAGE })
      .then((result) => current && setData(result))
      .catch((err) => {
        if (current) setError(err instanceof Error ? err.message : "Could not load documents.");
      })
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [filters, page, reloadKey]);

  const reload = () => setReloadKey((key) => key + 1);

  const updateParams = useCallback(
    (changes: Record<string, string>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(changes).forEach(([key, value]) => {
        if (value) params.set(key, value);
        else params.delete(key);
      });
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname);
    },
    [pathname, router, searchParams]
  );

  const setFilters = useCallback(
    (next: DocumentFilters) => updateParams({ ...next, page: "" }),
    [updateParams]
  );

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      toast.success(success);
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  const archive = async (id: string) => {
    const ok = await confirm({
      title: "Archive this document?",
      description: "It moves to Archived. You can restore it any time.",
      confirmLabel: "Archive",
    });
    if (ok) await run(() => deleteDocument(id), "Document archived.");
  };

  const restore = (id: string) =>
    run(() => updateDocument(id, { status: "draft" }), "Document restored as a draft.");

  const deletePermanently = async (id: string) => {
    const ok = await confirm({
      title: "Delete permanently?",
      description: "The document and its stored file are removed. This can't be undone.",
      confirmLabel: "Delete forever",
      tone: "danger",
    });
    if (ok) await run(() => deleteDocument(id, true), "Document deleted.");
  };

  const totalPages = Math.max(1, Math.ceil((data?.total || 0) / PER_PAGE));
  const hasFilters = Boolean(filters.search || filters.status || filters.tag);
  const items = data?.items ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        eyebrow="Documents"
        title="Your documents"
        description={data ? `${data.total} ${data.total === 1 ? "document" : "documents"}` : undefined}
        actions={
          <Link href="/inventory/new" className={buttonStyles()}>
            <FilePlus className="h-4 w-4" />
            New document
          </Link>
        }
      />

      <DocumentFilter value={filters} onChange={setFilters} />

      {error && (
        <Alert tone="danger">
          <span>{error}</span>{" "}
          <Button variant="ghost" size="sm" onClick={reload}>
            Try again
          </Button>
        </Alert>
      )}

      <div className="space-y-3" aria-busy={loading}>
        {loading && items.length === 0 &&
          Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-[104px]" />)}

        {items.map((document) => (
          <DocumentCard
            key={document.id}
            document={document}
            onArchive={archive}
            onRestore={restore}
            onDeletePermanently={deletePermanently}
          />
        ))}

        {!loading && !error && items.length === 0 &&
          (hasFilters ? (
            <EmptyState
              icon={<FileSearch />}
              title="No documents match"
              description="Try a different search or clear the filters."
              action={
                <Button variant="secondary" onClick={() => setFilters({ search: "", status: "", tag: "" })}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<FileText />}
              title="No documents yet"
              description="Generate your first document and it will show up here."
              action={
                <Link href="/inventory/new" className={buttonStyles()}>
                  <FilePlus className="h-4 w-4" />
                  New document
                </Link>
              }
            />
          ))}
      </div>

      <Pagination page={page} totalPages={totalPages} onChange={(next) => updateParams({ page: String(next) })} />
    </div>
  );
}
