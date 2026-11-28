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

export interface GenerateRequest {
  title: string;
  document_type: string;
  topic: string;
  style: string;
  additional_instructions?: string;
  reference_content?: string;
}

export interface AgentEvent {
  type: string;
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
  /** error */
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

  if (!response.ok) {
    const text = await response.text().catch(() => response.statusText);
    throw new Error(`Server error ${response.status}: ${text}`);
  }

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
      ({ done, value } = await reader.read());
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
  const authHeader: string = String(`Bearer ${token}`);
  const form: FormData = new FormData();
  form.append("file", file);

  const response = await fetch("/api/upload-reference", {
    method: "POST",
    headers: { Authorization: authHeader },
    body: form,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => response.statusText);
    throw new Error(`Upload failed ${response.status}: ${text}`);
  }

  const data = await response.json();
  return {
    text: String(data.text),
    truncated: Boolean(data.truncated),
    original_char_count: Number(data.original_char_count),
  };
}

/**
 * Convert a Markdown string to a PDF and trigger a browser download.
 */
export async function downloadAsPdf(markdown: string, filename: string): Promise<void> {
  const response = await fetch("/api/generate/pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ markdown, filename }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => response.statusText);
    throw new Error(`PDF generation failed ${response.status}: ${text}`);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Fetch the authenticated user's current-month token usage summary.
 *
 * @param token   Supabase session access_token for authentication.
 */
export async function fetchMonthlyUsage(
  token: string
): Promise<{ used: number; quota: number; cost_usd: number }> {
  const authHeader: string = String(`Bearer ${token}`);
  const response = await fetch("/api/usage/me", {
    method: "GET",
    headers: { Authorization: authHeader },
  });

  if (!response.ok) {
    const text: string = await response.text().catch(() => response.statusText);
    throw new Error(`Usage fetch failed ${response.status}: ${text}`);
  }

  const data = await response.json();
  return {
    used: Number(data.used),
    quota: Number(data.quota),
    cost_usd: Number(data.cost_usd),
  };
}
