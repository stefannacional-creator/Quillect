/**
 * utils/apiClient.ts
 * ------------------
 * The one place that talks JSON to the backend through the Next.js /api proxy.
 * It adds the bearer token, turns FastAPI error bodies into an `ApiError`, and signs the
 * user out when the backend says the session is no longer valid (401).
 */

import { supabase } from "@/utils/supabase";

/** A non-2xx answer from the backend. `detail` is the human-readable reason. */
export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

/**
 * Build an ApiError from a failed response. Reads FastAPI's `{"detail": "..."}` (or the first
 * validation message) and falls back to the status text. A 401 signs the user out.
 */
export async function toApiError(response: Response): Promise<ApiError> {
  let detail: string = response.statusText || `Request failed (${response.status})`;
  try {
    const data: unknown = await response.json();
    const raw: unknown = (data as { detail?: unknown } | null)?.detail;
    if (typeof raw === "string") {
      detail = raw;
    } else if (Array.isArray(raw) && typeof raw[0]?.msg === "string") {
      detail = raw[0].msg;
    }
  } catch {
    // The body was not JSON; keep the status text.
  }
  if (response.status === 401) {
    void supabase.auth.signOut();
  }
  return new ApiError(response.status, detail);
}

export interface ApiOptions {
  /** Supabase access token. Omit only for public endpoints. */
  token?: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** A plain object is sent as JSON; a FormData is sent as is. */
  body?: unknown;
  signal?: AbortSignal;
}

async function send(path: string, options: ApiOptions): Promise<Response> {
  const { token, method = "GET", body, signal } = options;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body; // the browser sets the multipart boundary
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const response: Response = await fetch(path, { method, headers, body: payload, signal });
  if (!response.ok) throw await toApiError(response);
  return response;
}

/** Call the backend and return the parsed JSON. A 204 returns `undefined`. */
export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const response: Response = await send(path, options);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Call the backend and return the response body as a file. */
export async function apiFetchBlob(path: string, options: ApiOptions = {}): Promise<Blob> {
  return (await send(path, options)).blob();
}

/** Save a blob as a file download. */
export function saveBlob(blob: Blob, filename: string): void {
  const url: string = URL.createObjectURL(blob);
  const link: HTMLAnchorElement = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
