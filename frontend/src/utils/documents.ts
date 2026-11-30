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
  version: number;
  updated_at: string | null;
  pdf_template: string | null;
  favorite: boolean;
  tags: string[];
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

export type SortKey = "newest" | "oldest" | "edited" | "title";

export interface ListParams {
  q?: string;
  cursor?: string | null;
  limit?: number;
  favorite?: boolean;
  tags?: string[];
  type?: string;
  sort?: SortKey;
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
  if (params.favorite) search.set("favorite", "true");
  if (params.type) search.set("type", params.type);
  if (params.sort && params.sort !== "newest") search.set("sort", params.sort);
  for (const tag of params.tags ?? []) search.append("tag", tag);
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

/** Choose the PDF template a document downloads with. null means automatic. */
export function setPdfTemplate(token: string, id: string, template: string | null): Promise<DocumentSummary> {
  return apiFetch<DocumentSummary>(`/api/documents/${id}`, { token, method: "PATCH", body: { pdf_template: template } });
}

export function deleteDocument(token: string, id: string): Promise<void> {
  return apiFetch<void>(`/api/documents/${id}`, { token, method: "DELETE" });
}

/** A file name safe on every system: letters, digits, spaces, dashes. */
export function fileNameFor(title: string): string {
  return title.replace(/[^\w\s-]/g, "").trim() || "document";
}

/** Download a saved document as Markdown, PDF or Word. */
export async function downloadDocument(
  token: string,
  doc: { id: string; title: string },
  format: "md" | "pdf" | "docx"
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

// ── editing and versions (QUI-029) ──────────────────────────────────────────

export interface VersionInfo {
  version: number;
  created_at: string | null;
  source: "generated" | "edit" | "ai_rewrite" | "restore";
  size: number;
  note: string | null;
  current: boolean;
}

export interface VersionDetail extends VersionInfo {
  content: string;
}

/** Save new content. A 409 means the document changed elsewhere since `baseVersion`. */
export function saveContent(
  token: string,
  id: string,
  content: string,
  baseVersion: number,
  note?: string,
  source: "edit" | "ai_rewrite" = "edit"
): Promise<DocumentDetail> {
  return apiFetch<DocumentDetail>(`/api/documents/${id}/content`, {
    token,
    method: "PUT",
    body: { content, base_version: baseVersion, note: note?.trim() || null, source },
  });
}

export type RewritePreset = "shorter" | "longer" | "formal" | "simpler" | "grammar";

export interface RewriteProposal {
  heading: string;
  heading_index: number;
  original: string;
  replacement: string;
  /** The whole document with the section replaced: save this to accept. */
  full_text: string;
  tokens: number;
}

/** Ask for a rewrite of one section. Nothing is saved until the proposal is accepted. */
export function proposeRewrite(
  token: string,
  id: string,
  request: { heading_index: number; preset: RewritePreset | null; instruction: string | null; base_version: number }
): Promise<RewriteProposal> {
  return apiFetch<RewriteProposal>(`/api/documents/${id}/rewrite`, { token, method: "POST", body: request });
}

export function listVersions(token: string, id: string): Promise<VersionInfo[]> {
  return apiFetch<VersionInfo[]>(`/api/documents/${id}/versions`, { token });
}

export function getVersion(token: string, id: string, version: number): Promise<VersionDetail> {
  return apiFetch<VersionDetail>(`/api/documents/${id}/versions/${version}`, { token });
}

export function restoreVersion(
  token: string,
  id: string,
  version: number,
  baseVersion: number
): Promise<DocumentDetail> {
  return apiFetch<DocumentDetail>(`/api/documents/${id}/versions/${version}/restore`, {
    token,
    method: "POST",
    body: { base_version: baseVersion },
  });
}

// ── library: favourites, tags, duplicate (QUI-037) ──────────────────────────

export interface TagCount {
  tag: string;
  count: number;
}

export function listTags(token: string): Promise<TagCount[]> {
  return apiFetch<TagCount[]>("/api/documents/tags", { token });
}

/** Change the favourite flag and/or the tags. Tags are cleaned by the server, so use what it returns. */
export function updateDocument(
  token: string,
  id: string,
  changes: { favorite?: boolean; tags?: string[] }
): Promise<DocumentSummary> {
  return apiFetch<DocumentSummary>(`/api/documents/${id}`, { token, method: "PATCH", body: changes });
}

export function duplicateDocument(token: string, id: string): Promise<DocumentSummary> {
  return apiFetch<DocumentSummary>(`/api/documents/${id}/duplicate`, { token, method: "POST" });
}

// ── share links (QUI-038) ───────────────────────────────────────────────────

export interface ShareInfo {
  id: string;
  created_at: string;
  expires_at: string | null;
  last_viewed_at: string | null;
  views: number;
}

export interface CreatedShare {
  id: string;
  created_at: string;
  expires_at: string | null;
  /** The address starts with /s/. Shown once: only a hash of it is kept on the server. */
  path: string;
  url: string;
}

export const listShares = (token: string, id: string): Promise<ShareInfo[]> =>
  apiFetch<ShareInfo[]>(`/api/documents/${id}/shares`, { token });

export const createShare = (token: string, id: string, expiresInDays: 7 | 30 | null): Promise<CreatedShare> =>
  apiFetch<CreatedShare>(`/api/documents/${id}/shares`, { token, method: "POST", body: { expires_in_days: expiresInDays } });

export const revokeShare = (token: string, id: string, shareId: string): Promise<void> =>
  apiFetch<void>(`/api/documents/${id}/shares/${shareId}`, { token, method: "DELETE" });
