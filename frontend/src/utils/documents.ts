/**
 * utils/documents.ts
 * ------------------
 * Typed calls for the saved-documents API (/api/documents, /api/storage, /api/generate/save).
 */

import { apiFetch, apiFetchBlob, saveBlob } from "@/utils/apiClient";

export interface DocumentSummary {
  id: string;
  title: string;
  document_type: string;
  topic: string;
  style: string;
  file_size: number;
  created_at: string;
}

export interface DocumentDetail extends DocumentSummary {
  content: string;
}

export interface DocumentPage {
  items: DocumentSummary[];
  next_cursor: string | null;
}

export interface StorageUsage {
  used_bytes: number;
  document_count: number;
  max_storage_bytes: number;
  max_documents: number;
}

export interface ListParams {
  q?: string;
  cursor?: string | null;
  limit?: number;
}

export function listDocuments(
  token: string,
  params: ListParams = {},
  signal?: AbortSignal
): Promise<DocumentPage> {
  const search: URLSearchParams = new URLSearchParams();
  if (params.q?.trim()) search.set("q", params.q.trim());
  if (params.cursor) search.set("cursor", params.cursor);
  if (params.limit) search.set("limit", String(params.limit));
  const query: string = search.toString();
  return apiFetch<DocumentPage>(`/api/documents${query ? `?${query}` : ""}`, { token, signal });
}

export function getDocument(token: string, id: string, signal?: AbortSignal): Promise<DocumentDetail> {
  return apiFetch<DocumentDetail>(`/api/documents/${id}`, { token, signal });
}

export function renameDocument(token: string, id: string, title: string): Promise<DocumentSummary> {
  return apiFetch<DocumentSummary>(`/api/documents/${id}`, {
    token,
    method: "PATCH",
    body: { title },
  });
}

export function deleteDocument(token: string, id: string): Promise<void> {
  return apiFetch<void>(`/api/documents/${id}`, { token, method: "DELETE" });
}

/** A file name safe on every system: letters, digits, spaces, dashes. */
export function fileNameFor(title: string): string {
  return title.replace(/[^\w\s-]/g, "").trim() || "document";
}

/** Download a saved document as Markdown or PDF. */
export async function downloadDocument(
  token: string,
  doc: { id: string; title: string },
  format: "md" | "pdf"
): Promise<void> {
  const blob: Blob = await apiFetchBlob(`/api/documents/${doc.id}/download?format=${format}`, { token });
  saveBlob(blob, `${fileNameFor(doc.title)}.${format}`);
}

export function fetchStorageUsage(token: string): Promise<StorageUsage> {
  return apiFetch<StorageUsage>("/api/storage/usage", { token });
}

export interface SaveRequest {
  title: string;
  document_type: string;
  topic: string;
  style: string;
  content: string;
}

/** Save a document the generator produced but could not save on its own ("Save now"). */
export function saveDocument(token: string, request: SaveRequest): Promise<DocumentSummary> {
  return apiFetch<DocumentSummary>("/api/generate/save", { token, method: "POST", body: request });
}
