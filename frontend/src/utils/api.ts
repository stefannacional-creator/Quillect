/**
 * utils/api.ts
 * ------------
 * Calls the backend document-generation endpoints.
 * All /api/* requests go through the Next.js rewrite proxy defined in
 * next.config.mjs, so no hard-coded base URL is needed.
 *
 * Every function that hits a protected endpoint accepts a `token` parameter
 * (the Supabase session access_token) and attaches it as
 * `Authorization: Bearer <token>`.
 */

import { ApiError, apiFetch, apiFetchBlob, saveBlob, toApiError } from "@/utils/apiClient";
import type { UsageSummary } from "@/types/auth.types";

export { ApiError };

export interface GenerateRequest {
  title: string;
  document_type: string;
  topic: string;
  style: string;
  additional_instructions?: string;
  reference_content?: string;
  /** Structured answers for the document type (QUI-032). */
  details?: Record<string, unknown>;
}

export interface AgentEvent {
  type: string;
  /** job */
  id?: string;
  /** tool_call */
  name?: string;
  args?: unknown;
  /** tool_result */
  result?: string;
  /** outline_planned */
  sections?: unknown;
  /** section_written */
  section_id?: string;
  heading?: string;
  /** complete */
  document?: string;
  /** usage */
  input_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
  /** saved */
  document_id?: string;
  title?: string;
  /** save_failed: "error" or "storage_quota" */
  reason?: string;
  /** error, save_failed */
  message?: string;
}

/**
 * Stream document-generation events from the backend agent.
 *
 * @param request   Form data describing the desired document.
 * @param onEvent   Callback invoked for every SSE event received.
 * @param token     Supabase session access_token for authentication.
 * @param signal    Optional AbortSignal to cancel the in-flight stream.
 */
export async function generateDocument(
  request: GenerateRequest,
  onEvent: (event: AgentEvent) => void,
  token: string,
  signal?: AbortSignal
): Promise<void> {
  const authHeader: string = String(`Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch("/api/generate/stream", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: authHeader,
      },
      body: JSON.stringify(request),
      signal,
    });
  } catch (err: unknown) {
    if (signal?.aborted) return;
    throw err;
  }

  // 401 (signed out) and 402 (quota) arrive here, before any event is streamed.
  if (!response.ok) throw await toApiError(response);
  await readEvents(response, onEvent, signal);
}

/**
 * How long a stream may be silent before it counts as dropped. The server sends a keep-alive
 * every 10 seconds, so a longer silence means the connection is gone even if the browser has not
 * noticed (a proxy can hold a dead connection open). Tests may shorten it with window.__stallMs.
 */
function stallLimitMs(): number {
  return (globalThis as { __stallMs?: number }).__stallMs ?? 30_000;
}

async function readWithStallLimit(
  reader: ReadableStreamDefaultReader<Uint8Array>
): Promise<ReadableStreamReadResult<Uint8Array>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stalled: Promise<never> = new Promise((_resolve, reject) => {
    timer = setTimeout(() => {
      void reader.cancel();
      reject(new Error("The connection was lost."));
    }, stallLimitMs());
  });
  try {
    return await Promise.race([reader.read(), stalled]);
  } finally {
    clearTimeout(timer);
  }
}

/** Read server-sent events from a response until the stream ends or the caller aborts. */
async function readEvents(
  response: Response,
  onEvent: (event: AgentEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  if (!response.body) {
    throw new Error("Response body is null — streaming not supported.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer: string = String("");

  while (true) {
    let done: boolean = Boolean(false);
    let value: Uint8Array | undefined = undefined;
    try {
      ({ done, value } = await readWithStallLimit(reader));
    } catch (err: unknown) {
      if (signal?.aborted) return;
      throw err;
    }
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    // Split on newlines; keep incomplete last chunk in buffer
    const lines: string[] = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const payload: string = line.slice(6).trim();
      if (payload === "[DONE]") return;
      try {
        const event: AgentEvent = JSON.parse(payload);
        onEvent(event);
      } catch {
        // Skip malformed events
      }
    }
  }
}

// ── generation jobs (QUI-035) ───────────────────────────────────────────────

export interface JobView {
  id: string;
  status: "running" | "complete" | "failed" | "canceled" | "interrupted";
  outline: { id: string; heading: string }[];
  written: { id: string; heading: string }[];
  document_id: string | null;
  title: string | null;
  error: string | null;
  created_at: string;
}

export const getJob = (token: string, id: string): Promise<JobView> =>
  apiFetch<JobView>(`/api/generate/jobs/${id}`, { token });

export const getActiveJob = (token: string): Promise<JobView | null> =>
  apiFetch<JobView | null>("/api/generate/jobs/active", { token });

/** Stop a run. What was written is kept as a partial document. */
export const cancelJob = (token: string, id: string): Promise<JobView> =>
  apiFetch<JobView>(`/api/generate/jobs/${id}/cancel`, { token, method: "POST" });

/** Continue an interrupted run, streaming the events of the sections still to write. */
export async function resumeJob(
  token: string,
  id: string,
  onEvent: (event: AgentEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`/api/generate/jobs/${id}/resume`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
  } catch (err: unknown) {
    if (signal?.aborted) return;
    throw err;
  }
  if (!response.ok) throw await toApiError(response);
  await readEvents(response, onEvent, signal);
}

/**
 * Upload a reference file (PDF, DOCX, TXT, MD) and get back the extracted text.
 *
 * @param file    The file to upload.
 * @param token   Supabase session access_token for authentication.
 */
export interface UploadResult {
  text: string;
  truncated: boolean;
  original_char_count: number;
}

export async function uploadReference(file: File, token: string): Promise<UploadResult> {
  const form: FormData = new FormData();
  form.append("file", file);
  const data = await apiFetch<UploadResult>("/api/upload-reference", {
    token,
    method: "POST",
    body: form,
  });
  return {
    text: String(data.text),
    truncated: Boolean(data.truncated),
    original_char_count: Number(data.original_char_count),
  };
}

/**
 * Convert a Markdown string to a PDF and trigger a browser download. The style and document type
 * choose how the PDF is designed.
 */
export async function downloadAsPdf(
  token: string,
  markdown: string,
  filename: string,
  look?: { style?: string; documentType?: string; template?: string | null }
): Promise<void> {
  const blob: Blob = await apiFetchBlob("/api/generate/pdf", {
    token,
    method: "POST",
    body: {
      markdown,
      filename,
      style: look?.style,
      document_type: look?.documentType,
      template: look?.template ?? undefined,
    },
  });
  saveBlob(blob, `${filename}.pdf`);
}

/** Convert a Markdown string to a Word file and download it. */
export async function downloadAsDocx(
  token: string,
  markdown: string,
  filename: string,
  look?: { style?: string; documentType?: string }
): Promise<void> {
  const blob: Blob = await apiFetchBlob("/api/generate/docx", {
    token,
    method: "POST",
    body: { markdown, filename, style: look?.style, document_type: look?.documentType },
  });
  saveBlob(blob, `${filename}.docx`);
}

export interface TokenEstimate {
  low: number;
  high: number;
  remaining: number;
  share_of_remaining: number | null;
  confidence: "typical" | "rough";
}

/** A rough range for the tokens a run will use. Never a price, and never a limit. */
export function fetchEstimate(
  token: string,
  documentType: string,
  inputChars: number,
  signal?: AbortSignal
): Promise<TokenEstimate> {
  return apiFetch<TokenEstimate>("/api/generate/estimate", {
    token,
    method: "POST",
    body: { document_type: documentType, input_chars: inputChars },
    signal,
  });
}

export interface PdfTemplate {
  id: string;
  name: string;
  description: string;
}

/** The PDF templates and which one a document of this style and type gets by default. */
export function fetchPdfTemplates(
  token: string,
  style?: string,
  documentType?: string
): Promise<{ templates: PdfTemplate[]; default: string }> {
  const q: URLSearchParams = new URLSearchParams();
  if (style) q.set("style", style);
  if (documentType) q.set("document_type", documentType);
  return apiFetch(`/api/generate/pdf-templates?${q.toString()}`, { token });
}

/**
 * Fetch the authenticated user's current-month token usage summary.
 *
 * @param token   Supabase session access_token for authentication.
 */
export async function fetchMonthlyUsage(token: string): Promise<UsageSummary> {
  return apiFetch<UsageSummary>("/api/usage/me", { token });
}
