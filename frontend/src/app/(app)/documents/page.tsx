"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Copy, Filter, Plus, Star } from "lucide-react";

import { useApp } from "@/components/AppContext";
import StorageMeter, { storagePercent } from "@/components/documents/StorageMeter";
import Banner from "@/components/ui/Banner";
import Skeleton from "@/components/ui/Skeleton";
import { useDebounced } from "@/hooks/useDebounced";
import {
  duplicateDocument,
  fetchStorageUsage,
  listDocuments,
  listTags,
  updateDocument,
  type DocumentSummary,
  type SortKey,
  type StorageUsage,
  type TagCount,
} from "@/utils/documents";
import { DOCUMENT_TYPES } from "@/utils/documentOptions";
import { ApiError } from "@/utils/apiClient";
import { formatBytes, formatDate } from "@/utils/format";

const GRID = "md:grid-cols-[minmax(0,1fr)_11rem_7rem_5rem]";
const SORTS: { id: SortKey; label: string }[] = [
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
  { id: "edited", label: "Recently edited" },
  { id: "title", label: "Title A to Z" },
];

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

function DocumentsView(): JSX.Element {
  const { token } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  // The filters live in the address, so a filtered view can be bookmarked and Back works.
  const urlQuery: string = params.get("q") ?? "";
  const favorite: boolean = params.get("favorite") === "true";
  const type: string = params.get("type") ?? "";
  const sort: SortKey = (SORTS.find((s) => s.id === params.get("sort"))?.id ?? "newest") as SortKey;
  const tagKey: string = params.getAll("tag").join("\u0000");
  const tags: string[] = useMemo(() => (tagKey ? tagKey.split("\u0000") : []), [tagKey]);

  const setFilters = (next: Record<string, string | string[] | boolean | null>, replace = false): void => {
    const q: URLSearchParams = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(next)) {
      q.delete(key);
      if (Array.isArray(value)) value.forEach((v) => q.append(key, v));
      else if (value === true) q.set(key, "true");
      else if (typeof value === "string" && value) q.set(key, value);
    }
    const target: string = q.toString() ? `${pathname}?${q.toString()}` : pathname;
    // Each choice is a step Back can undo; typing in the search box only updates the current step.
    if (replace) router.replace(target, { scroll: false });
    else router.push(target, { scroll: false });
  };

  const [query, setQuery] = useState<string>(urlQuery);
  const search: string = useDebounced(query, 300).trim();
  useEffect(() => {
    if (search !== urlQuery.trim()) setFilters({ q: search }, true);
    // only when the typed search settles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const [items, setItems] = useState<DocumentSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loaded, setLoaded] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState<number>(0);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [storage, setStorage] = useState<StorageUsage | null>(null);
  const [tagList, setTagList] = useState<TagCount[]>([]);
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [rowError, setRowError] = useState<string | null>(null);
  const [duplicating, setDuplicating] = useState<string | null>(null);

  const filterSignature: string = JSON.stringify([urlQuery.trim(), favorite, type, sort, tags]);
  const active: number = (favorite ? 1 : 0) + (type ? 1 : 0) + tags.length + (sort !== "newest" ? 1 : 0);
  const filtered: boolean = active > 0 || urlQuery.trim() !== "";

  // First page, again whenever a filter changes or Retry is pressed.
  useEffect(() => {
    const controller: AbortController = new AbortController();
    setLoading(true);
    setError(null);
    listDocuments(token, { q: urlQuery, favorite, type, sort, tags }, controller.signal)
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
    // filterSignature stands for all the filters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, filterSignature, retry]);

  useEffect(() => {
    fetchStorageUsage(token)
      .then(setStorage)
      .catch(() => setStorage(null)); // the meter is a nicety; the list still works without it
    listTags(token)
      .then(setTagList)
      .catch(() => setTagList([]));
  }, [token]);

  const loadMore = async (): Promise<void> => {
    if (!nextCursor) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await listDocuments(token, { q: urlQuery, favorite, type, sort, tags, cursor: nextCursor });
      setItems((previous) => [...previous, ...page.items]);
      setNextCursor(page.next_cursor);
    } catch (err) {
      setMoreError(errorText(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleStar = async (doc: DocumentSummary): Promise<void> => {
    setRowError(null);
    const next: boolean = !doc.favorite;
    setItems((list) => list.map((d) => (d.id === doc.id ? { ...d, favorite: next } : d)));
    try {
      await updateDocument(token, doc.id, { favorite: next });
      if (favorite && !next) setItems((list) => list.filter((d) => d.id !== doc.id)); // leaves the favourites view
    } catch (err) {
      setItems((list) => list.map((d) => (d.id === doc.id ? { ...d, favorite: doc.favorite } : d)));
      setRowError(`Could not change the favourite. ${errorText(err)}`);
    }
  };

  const duplicate = async (doc: DocumentSummary): Promise<void> => {
    setRowError(null);
    setDuplicating(doc.id);
    try {
      const copy = await duplicateDocument(token, doc.id);
      router.push(`/documents/${copy.id}`);
    } catch (err) {
      setRowError(
        err instanceof ApiError && err.status === 402
          ? `${err.message} `
          : `Could not duplicate the document. ${errorText(err)}`
      );
    } finally {
      setDuplicating(null);
    }
  };

  const clearFilters = (): void => {
    setQuery("");
    router.push(pathname, { scroll: false });
  };

  const percent: number = storage ? storagePercent(storage) : 0;
  const upgrade = (
    <Link href="/billing" className="btn-quiet">
      Upgrade
    </Link>
  );

  const filterPanel = (
    <div className="space-y-4 rounded-control border border-line p-4 md:border-0 md:p-0 md:pt-0">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="filter-type" className="label">
            Type
          </label>
          <select id="filter-type" className="field w-52" value={type} onChange={(e) => setFilters({ type: e.target.value })}>
            <option value="">All types</option>
            {DOCUMENT_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-sort" className="label">
            Sort
          </label>
          <select id="filter-sort" className="field w-44" value={sort} onChange={(e) => setFilters({ sort: e.target.value === "newest" ? "" : e.target.value })}>
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          aria-pressed={favorite}
          onClick={() => setFilters({ favorite: !favorite })}
          className={`btn-quiet ${favorite ? "!border-ink !bg-ink !text-paper" : ""}`}
        >
          <Star className="icon" strokeWidth={1.5} />
          Favourites
        </button>
        {filtered && (
          <button type="button" className="btn-quiet" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>
      {tagList.length > 0 && (
        <div role="group" aria-label="Tags" className="flex flex-wrap gap-1.5">
          {tagList.map(({ tag, count }) => {
            const on: boolean = tags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={on}
                onClick={() => setFilters({ tag: on ? tags.filter((t) => t !== tag) : [...tags, tag] })}
                className={`rounded-control border px-2.5 py-1 text-xs transition-colors ${
                  on ? "border-ink bg-ink text-paper" : "border-line-strong text-ink-2 hover:border-ink-3 hover:text-ink"
                }`}
              >
                {tag} <span className={on ? "text-paper/70" : "text-ink-3"}>{count}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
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

      <div className="mt-6 flex flex-wrap items-center gap-3">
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
        <button
          type="button"
          className="btn-quiet md:hidden"
          aria-expanded={filtersOpen}
          aria-controls="library-filters"
          onClick={() => setFiltersOpen((o) => !o)}
        >
          <Filter className="icon" strokeWidth={1.5} />
          Filters{active ? ` (${active})` : ""}
        </button>
      </div>

      <div id="library-filters" className={`mt-4 ${filtersOpen ? "block" : "hidden"} md:block`}>
        {filterPanel}
      </div>

      {rowError && (
        <div className="mt-4">
          <Banner tone="danger" action={rowError.includes("limit") ? upgrade : undefined}>
            {rowError}
          </Banner>
        </div>
      )}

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
          filtered ? (
            <div className="card px-5 py-10 text-center">
              <p className="text-sm text-ink-2">No documents match your filters.</p>
              <button type="button" className="btn-quiet mt-4" onClick={clearFilters}>
                Clear filters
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
                className={`hidden border-b border-line py-3 pl-5 pr-24 text-xs font-medium text-ink-3 md:grid md:gap-4 ${GRID}`}
              >
                <span>Title</span>
                <span>Type</span>
                <span>Created</span>
                <span className="text-right">Size</span>
              </div>
              <ul className="divide-y divide-line">
                {items.map((doc) => (
                  <li key={doc.id} className="flex items-stretch hover:bg-sunken">
                    <Link
                      href={`/documents/${doc.id}`}
                      className={`grid min-w-0 flex-1 gap-1 py-4 pl-5 pr-2 md:items-center md:gap-4 ${GRID}`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink">{doc.title}</span>
                        {(doc.tags ?? []).length > 0 && (
                          <span className="mt-1 flex flex-wrap gap-1">
                            {(doc.tags ?? []).map((t) => (
                              <span key={t} className="rounded-control border border-line px-1.5 py-0.5 text-[11px] text-ink-3">
                                {t}
                              </span>
                            ))}
                          </span>
                        )}
                      </span>
                      <span className="flex flex-wrap gap-x-3 text-sm text-ink-2 md:contents">
                        <span className="truncate">{doc.document_type}</span>
                        <span className="tabular-nums text-ink-3">{formatDate(doc.created_at)}</span>
                        <span className="tabular-nums text-ink-3 md:text-right">
                          {formatBytes(doc.file_size)}
                        </span>
                      </span>
                    </Link>
                    <span className="flex shrink-0 items-center gap-0.5 pr-3">
                      <button
                        type="button"
                        aria-pressed={doc.favorite}
                        aria-label={doc.favorite ? `Remove ${doc.title} from favourites` : `Add ${doc.title} to favourites`}
                        onClick={() => void toggleStar(doc)}
                        className="flex h-10 w-10 items-center justify-center rounded-control text-ink-3 hover:bg-ink/5 hover:text-ink"
                      >
                        <Star className={`icon ${doc.favorite ? "fill-current text-warn" : ""}`} strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Duplicate ${doc.title}`}
                        disabled={duplicating !== null}
                        onClick={() => void duplicate(doc)}
                        className="flex h-10 w-10 items-center justify-center rounded-control text-ink-3 hover:bg-ink/5 hover:text-ink disabled:opacity-50"
                      >
                        <Copy className="icon" strokeWidth={1.5} />
                      </button>
                    </span>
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

export default function DocumentsPage(): JSX.Element {
  return (
    <Suspense fallback={null}>
      <DocumentsView />
    </Suspense>
  );
}
