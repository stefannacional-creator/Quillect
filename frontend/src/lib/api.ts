import type {
  DashboardStats,
  DocumentRecord,
  DocumentStatus,
  DocumentsResponse,
} from "@/lib/types";
import { supabase } from "@/lib/supabase";

export interface GenerateRequest {
  title: string;
  document_type: string;
  topic: string;
  style: string;
  additional_instructions?: string;
  reference_content?: string;
  url_reference?: string;
}

export interface AgentEvent {
  type: string;
  name?: string;
  args?: unknown;
  result?: string;
  sections?: unknown;
  section_id?: string;
  heading?: string;
  document?: string;
  message?: string;
}

export interface DocumentCreateRequest {
  title: string;
  content: string;
  tags: string[];
  status: DocumentStatus;
}

export type DocumentUpdateRequest = Partial<DocumentCreateRequest>;

async function accessToken(): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error("You need to sign in again.");
  }
  return session.access_token;
}

/**
 * The backend rejected our token, so the stored session is no longer usable.
 * Sign out; the app shell then sends the user to the login page.
 */
async function rejectIfUnauthorized(response: Response): Promise<void> {
  if (response.status !== 401) return;
  await supabase.auth.signOut().catch(() => undefined);
  throw new Error("Your session has expired. Please sign in again.");
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken();
  const isForm = init.body instanceof FormData;
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (!isForm && init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, { ...init, headers });
  await rejectIfUnauthorized(response);
  if (!response.ok) {
    const text = await response.text().catch(() => response.statusText);
    let message = text || response.statusText;
    try {
      const parsed = JSON.parse(text);
      message = parsed.detail || parsed.message || message;
    } catch {
      // Keep the raw response text.
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export async function syncProfile() {
  return apiFetch("/api/auth/sync-profile", { method: "POST" });
}

export async function getMe() {
  return apiFetch("/api/auth/me");
}

export async function updateProfile(displayName: string) {
  return apiFetch("/api/auth/me", {
    method: "PATCH",
    body: JSON.stringify({ display_name: displayName }),
  });
}

export async function listDocuments(params: {
  status?: string | null;
  tag?: string | null;
  search?: string | null;
  page?: number;
  per_page?: number;
} = {}): Promise<DocumentsResponse> {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim()) {
      query.set(key, String(value));
    }
  });
  return apiFetch(`/api/documents${query.size ? `?${query}` : ""}`);
}

export async function createDocument(
  payload: DocumentCreateRequest
): Promise<DocumentRecord> {
  return apiFetch("/api/documents", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getDocument(id: string): Promise<DocumentRecord> {
  return apiFetch(`/api/documents/${id}`);
}

export async function updateDocument(
  id: string,
  payload: DocumentUpdateRequest
): Promise<DocumentRecord> {
  return apiFetch(`/api/documents/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteDocument(id: string, permanent = false) {
  return apiFetch(`/api/documents/${id}${permanent ? "?permanent=true" : ""}`, {
    method: "DELETE",
  });
}

export async function getDashboardStats(): Promise<DashboardStats> {
  return apiFetch("/api/dashboard/stats");
}

export async function generateDocument(
  request: GenerateRequest,
  onEvent: (event: AgentEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const token = await accessToken();
  const response = await fetch("/api/generate/stream", {
    signal,
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(request),
  });

  await rejectIfUnauthorized(response);
  if (!response.ok) {
    const text = await response.text().catch(() => response.statusText);
    throw new Error(`Server error ${response.status}: ${text}`);
  }
  if (!response.body) {
    throw new Error("Response body is null. Streaming is not supported.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const payload = line.slice(6).trim();
      if (payload === "[DONE]") return;
      try {
        onEvent(JSON.parse(payload) as AgentEvent);
      } catch {
        // Skip malformed stream frames.
      }
    }
  }
}

export async function uploadReference(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);

  const data = await apiFetch<{ text: string }>("/api/upload-reference", {
    method: "POST",
    body: form,
  });
  return data.text;
}

export async function downloadAsPdf(
  markdown: string,
  filename: string
): Promise<void> {
  const token = await accessToken();
  const response = await fetch("/api/generate/pdf", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ markdown, filename }),
  });

  await rejectIfUnauthorized(response);
  if (!response.ok) {
    const text = await response.text().catch(() => response.statusText);
    throw new Error(`PDF generation failed ${response.status}: ${text}`);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.pdf`;
  link.click();
  URL.revokeObjectURL(url);
}
