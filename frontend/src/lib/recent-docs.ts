import type { DocumentRecord, DocumentSummary } from "@/lib/types";

const KEY = "quillect_recent_docs";
const MAX_RECENT = 6;

export function readRecentDocs(): DocumentSummary[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function rememberDoc(document: DocumentRecord) {
  const summary: DocumentSummary = {
    id: document.id,
    title: document.title,
    slug: document.slug,
    tags: document.tags,
    status: document.status,
    created_at: document.created_at,
    updated_at: document.updated_at,
  };
  const next = [
    summary,
    ...readRecentDocs().filter((item) => item.id !== summary.id),
  ].slice(0, MAX_RECENT);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the recent list is a convenience only.
  }
}

/** Titles are user data: drop them on sign-out so the next person can't see them. */
export function clearRecentDocs() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}
