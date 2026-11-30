"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";

import { useApp } from "@/components/AppContext";
import StorageMeter, { storagePercent } from "@/components/documents/StorageMeter";
import Banner from "@/components/ui/Banner";
import Skeleton from "@/components/ui/Skeleton";
import { useDebounced } from "@/hooks/useDebounced";
import {
  fetchStorageUsage,
  listDocuments,
  type DocumentSummary,
  type StorageUsage,
} from "@/utils/documents";
import { formatBytes, formatDate } from "@/utils/format";

const GRID = "md:grid-cols-[minmax(0,1fr)_11rem_7rem_5rem]";

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

export default function DocumentsPage(): JSX.Element {
  const { token } = useApp();

  const [query, setQuery] = useState<string>("");
  const search: string = useDebounced(query, 300).trim();

  const [items, setItems] = useState<DocumentSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loaded, setLoaded] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState<number>(0);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [storage, setStorage] = useState<StorageUsage | null>(null);

  // First page, again whenever the search text settles or Retry is pressed.
  useEffect(() => {
    const controller: AbortController = new AbortController();
    setLoading(true);
    setError(null);
    listDocuments(token, { q: search }, controller.signal)
      .then((page) => {
        setItems(page.items);
        setNextCursor(page.next_cursor);
        setLoaded(true);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(errorText(err));
        setLoading(false);
      });
    return () => controller.abort();
  }, [token, search, retry]);

  useEffect(() => {
    fetchStorageUsage(token)
      .then(setStorage)
      .catch(() => setStorage(null)); // the meter is a nicety; the list still works without it
  }, [token]);

  const loadMore = async (): Promise<void> => {
    if (!nextCursor) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await listDocuments(token, { q: search, cursor: nextCursor });
      setItems((previous) => [...previous, ...page.items]);
      setNextCursor(page.next_cursor);
    } catch (err) {
      setMoreError(errorText(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const percent: number = storage ? storagePercent(storage) : 0;
  const upgrade = (
    <Link href="/billing" className="btn-quiet">
      Upgrade
    </Link>
  );

  return (
    <div className="mx-auto w-full max-w-[1100px] px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-3xl font-medium tracking-tight text-ink">Documents</h1>
        <Link href="/generate" className="btn-primary">
          <Plus className="icon" strokeWidth={1.5} />
          New document
        </Link>
      </div>

      {storage && (
        <div className="mt-4">
          <StorageMeter usage={storage} />
        </div>
      )}

      {percent >= 100 ? (
        <div className="mt-4">
          <Banner tone="danger" action={upgrade}>
            Your library is full. Delete a document to save new ones, or upgrade your plan.
          </Banner>
        </div>
      ) : percent >= 80 ? (
        <div className="mt-4">
          <Banner tone="warn" action={upgrade}>
            You have used {percent}% of your storage.
          </Banner>
        </div>
      ) : null}

      <div className="mt-6">
        <label htmlFor="document-search" className="sr-only">
          Search documents by title
        </label>
        <input
          id="document-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by title"
          className="field max-w-sm"
        />
      </div>

      <div className="mt-4" aria-busy={loading}>
        {!loaded && loading ? (
          <div className="card divide-y divide-line">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="space-y-2 px-5 py-4">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            ))}
          </div>
        ) : error && !loaded ? (
          <Banner
            tone="danger"
            title="Could not load your documents."
            action={
              <button type="button" className="btn-quiet" onClick={() => setRetry((n) => n + 1)}>
                Retry
              </button>
            }
          >
            {error}
          </Banner>
        ) : items.length === 0 ? (
          search ? (
            <div className="card px-5 py-10 text-center">
              <p className="text-sm text-ink-2">No documents match “{search}”.</p>
              <button type="button" className="btn-quiet mt-4" onClick={() => setQuery("")}>
                Clear search
              </button>
            </div>
          ) : (
            <div className="card px-5 py-12 text-center">
              <h2 className="font-serif text-xl font-medium text-ink">No documents yet</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-ink-2">
                Documents you generate are saved here automatically.
              </p>
              <Link href="/generate" className="btn-primary mt-6">
                Generate a document
              </Link>
            </div>
          )
        ) : (
          <>
            {error && (
              <div className="mb-4">
                <Banner tone="danger" title="Could not refresh the list.">
                  {error}
                </Banner>
              </div>
            )}
            <div className={`card overflow-hidden ${loading ? "opacity-60" : ""}`}>
              <div
                aria-hidden
                className={`hidden border-b border-line px-5 py-3 text-xs font-medium text-ink-3 md:grid md:gap-4 ${GRID}`}
              >
                <span>Title</span>
                <span>Type</span>
                <span>Created</span>
                <span className="text-right">Size</span>
              </div>
              <ul className="divide-y divide-line">
                {items.map((doc) => (
                  <li key={doc.id}>
                    <Link
                      href={`/documents/${doc.id}`}
                      className={`grid gap-1 px-5 py-4 hover:bg-sunken md:items-center md:gap-4 ${GRID}`}
                    >
                      <span className="truncate font-medium text-ink">{doc.title}</span>
                      <span className="flex flex-wrap gap-x-3 text-sm text-ink-2 md:contents">
                        <span className="truncate">{doc.document_type}</span>
                        <span className="tabular-nums text-ink-3">{formatDate(doc.created_at)}</span>
                        <span className="tabular-nums text-ink-3 md:text-right">
                          {formatBytes(doc.file_size)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {nextCursor && (
              <div className="mt-4 flex flex-col items-start gap-2">
                <button
                  type="button"
                  className="btn-quiet px-4 py-2"
                  onClick={loadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? "Loading" : "Load more"}
                </button>
                {moreError && (
                  <p role="alert" className="text-sm text-danger">
                    {moreError}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
