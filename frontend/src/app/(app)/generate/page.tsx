"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Square } from "lucide-react";

import { useApp } from "@/components/AppContext";
import DocumentForm, { type FormData } from "@/components/DocumentForm";
import DocumentPreview from "@/components/DocumentPreview";
import AgentLog from "@/components/AgentLog";
import UsageBadge from "@/components/features/UsageBadge";
import Banner from "@/components/ui/Banner";
import { cancelJob, generateDocument, getActiveJob, getJob, resumeJob, type AgentEvent, type JobView } from "@/utils/api";
import { ApiError } from "@/utils/apiClient";
import { getDocument, saveDocument } from "@/utils/documents";

export default function GeneratePage(): JSX.Element {
  const { token, refreshUsage } = useApp();

  const [generating, setGenerating] = useState<boolean>(Boolean(false));
  const [document, setDocument] = useState<string>(String(""));
  const [documentTitle, setDocumentTitle] = useState<string>(String("document"));
  const [look, setLook] = useState<{ style: string; documentType: string }>({ style: "professional", documentType: "" });
  const [completedCount, setCompletedCount] = useState<number>(0);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [usageEvent, setUsageEvent] = useState<AgentEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [outOfTokens, setOutOfTokens] = useState<boolean>(Boolean(false));
  const [saved, setSaved] = useState<{ id: string; title: string } | null>(null);
  const [saveFailure, setSaveFailure] = useState<{ reason: string; message: string } | null>(null);
  const [saving, setSaving] = useState<boolean>(Boolean(false));
  const controllerRef = useRef<AbortController | null>(null);
  const lastRequest = useRef<FormData | null>(null);
  const jobIdRef = useRef<string | null>(null);
  const finishedRef = useRef<boolean>(false); // a `complete` or `error` event arrived
  const [notice, setNotice] = useState<string | null>(null);
  const [interrupted, setInterrupted] = useState<JobView | null>(null);

  /** Handle one event of a run, whether it came from a new run or a resumed one. */
  const onEvent = (event: AgentEvent): void => {
    if (event.type === "job") {
      jobIdRef.current = String(event.id ?? "");
    } else if (event.type === "complete") {
      finishedRef.current = true;
      setDocument(String(event.document ?? ""));
      setCompletedCount((n) => n + 1);
      setGenerating(Boolean(false));
    } else if (event.type === "usage") {
      setUsageEvent(event);
      void refreshUsage();
    } else if (event.type === "saved") {
      setSaved({ id: String(event.document_id ?? ""), title: String(event.title ?? "") });
    } else if (event.type === "save_failed") {
      setSaveFailure({
        reason: String(event.reason ?? "error"),
        message: String(event.message ?? "The document could not be saved."),
      });
    } else if (event.type === "error") {
      finishedRef.current = true;
      setError(String(event.message ?? "An unknown error occurred."));
      setGenerating(Boolean(false));
    } else {
      setEvents((prev: AgentEvent[]) => [...prev, event]);
    }
  };

  const failWith = (err: unknown): void => {
    if (err instanceof ApiError && err.status === 402) {
      setOutOfTokens(Boolean(true)); // the monthly quota is used up: offer the upgrade
    } else {
      setError(String(err instanceof Error ? err.message : "Failed to connect to the agent."));
    }
    setGenerating(Boolean(false));
  };

  /**
   * The connection dropped but the server keeps writing. Watch the job until it ends, then show
   * the document, or offer to resume if the run itself was interrupted.
   */
  const recover = async (jobId: string, signal: AbortSignal): Promise<void> => {
    setGenerating(Boolean(true));
    setNotice("The connection was lost. Your document is still being written.");
    while (!signal.aborted) {
      let job: JobView;
      try {
        job = await getJob(token, jobId);
      } catch {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      if (job.status === "running") {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      setNotice(null);
      void refreshUsage();
      if (job.status === "complete" && job.document_id) {
        const doc = await getDocument(token, job.document_id);
        setDocument(doc.content);
        setDocumentTitle(doc.title);
        setSaved({ id: doc.id, title: doc.title });
        setCompletedCount((n) => n + 1);
      } else if (job.status === "interrupted") {
        setInterrupted(job);
      } else if (job.status === "failed") {
        setError(job.error ?? "Generation failed.");
        if (job.document_id) setSaved({ id: job.document_id, title: `${job.title ?? "Document"} (partial)` });
      }
      setGenerating(Boolean(false));
      return;
    }
  };

  const run = async (start: (signal: AbortSignal) => Promise<void>): Promise<void> => {
    const controller: AbortController = new AbortController();
    controllerRef.current = controller;
    finishedRef.current = false;
    setNotice(null);
    setInterrupted(null);
    try {
      await start(controller.signal);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (!jobIdRef.current || err instanceof ApiError) return failWith(err);
    }
    // The stream ended without a result and the user did not stop it: the run may still be going.
    if (!controller.signal.aborted && !finishedRef.current && jobIdRef.current) {
      await recover(jobIdRef.current, controller.signal);
    } else if (!finishedRef.current) {
      setGenerating(Boolean(false));
    }
  };

  const handleGenerate = async (formData: FormData): Promise<void> => {
    setError(null);
    setOutOfTokens(Boolean(false));
    setGenerating(Boolean(true));
    setDocument(String(""));
    setDocumentTitle(String(formData.title || "document"));
    setLook({ style: formData.style, documentType: formData.document_type });
    setEvents([]);
    setUsageEvent(null);
    setSaved(null);
    setSaveFailure(null);
    lastRequest.current = formData;
    jobIdRef.current = null;
    await run((signal) => generateDocument(formData, onEvent, token, signal));
  };

  /** Continue an interrupted run: only the sections still missing are written. */
  const handleResume = async (job: JobView): Promise<void> => {
    setError(null);
    setGenerating(Boolean(true));
    setDocument(String(""));
    setDocumentTitle(String(job.title ?? "document"));
    setEvents([]);
    setSaved(null);
    jobIdRef.current = job.id;
    await run((signal) => resumeJob(token, job.id, onEvent, signal));
  };

  /** Throw an interrupted run away. What it wrote is kept as a partial document. */
  const handleDiscard = async (job: JobView): Promise<void> => {
    try {
      const closed = await cancelJob(token, job.id);
      setInterrupted(null);
      if (closed.document_id) setSaved({ id: closed.document_id, title: `${closed.title ?? "Document"} (partial)` });
      void refreshUsage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not discard the run.");
    }
  };

  // Opening the page while a run is going or was interrupted shows it, instead of an empty form.
  useEffect(() => {
    if (!token) return;
    const controller: AbortController = new AbortController();
    getActiveJob(token)
      .then((job) => {
        if (!job || controller.signal.aborted) return;
        if (job.status === "interrupted") setInterrupted(job);
        else if (job.status === "running" && !jobIdRef.current) {
          jobIdRef.current = job.id;
          setDocumentTitle(job.title ?? "document");
          void recover(job.id, controller.signal);
        }
      })
      .catch(() => {
        // The banner is a convenience; the form works without it.
      });
    return () => controller.abort();
    // only when the page opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  /** Retry saving a finished document the server could not save on its own. */
  const handleSaveNow = async (): Promise<void> => {
    const request: FormData | null = lastRequest.current;
    if (!request || !document) return;
    setSaving(Boolean(true));
    try {
      const result = await saveDocument(token, {
        title: request.title || "Untitled document",
        document_type: request.document_type,
        topic: request.topic,
        style: request.style,
        content: document,
      });
      setSaved({ id: result.id, title: result.title });
      setSaveFailure(null);
    } catch (err) {
      setSaveFailure({
        reason: err instanceof ApiError && err.status === 402 ? "storage_quota" : "error",
        message: err instanceof Error ? err.message : "The document could not be saved.",
      });
    } finally {
      setSaving(Boolean(false));
    }
  };

  /** Abort the in-flight generation stream and return the UI to idle state. */
  const handleStop = async (): Promise<void> => {
    controllerRef.current?.abort();
    setGenerating(Boolean(false));
    setNotice(null);
    const jobId: string | null = jobIdRef.current;
    if (!jobId) return;
    try {
      // The run lives on the server, so stopping it takes a request of its own.
      const closed: JobView = await cancelJob(token, jobId);
      void refreshUsage();
      if (closed.document_id) {
        setSaved({ id: closed.document_id, title: `${closed.title ?? "Document"} (partial)` });
        setNotice("Stopped. The sections already written were saved as a partial document.");
      } else {
        setNotice("Stopped.");
      }
    } catch (err) {
      setError(err instanceof Error ? `Could not stop the run. ${err.message}` : "Could not stop the run.");
    }
  };

  return (
    // Phone and tablet: one column that scrolls with the page. From xl: two panels that scroll on their own.
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 px-6 py-6 xl:min-h-0 xl:flex-row xl:overflow-hidden">
      {/* Left panel — form + agent log */}
      <aside
        aria-label="Brief"
        className="flex w-full shrink-0 flex-col gap-4 pb-4 xl:w-[400px] xl:overflow-y-auto"
      >
        <DocumentForm completedCount={completedCount} onGenerate={handleGenerate} generating={generating} token={token} />

        {(generating || events.length > 0) && (
          <AgentLog events={events} generating={generating} />
        )}

        {generating && (
          <button
            type="button"
            onClick={() => void handleStop()}
            className="btn-quiet w-full py-2 hover:border-danger/50 hover:text-danger"
          >
            <Square className="h-3 w-3 fill-current" strokeWidth={1.5} />
            Stop generating
          </button>
        )}

        {/* Per-generation token usage badge */}
        {usageEvent && !generating && (
          <UsageBadge
            inputTokens={Number(usageEvent.input_tokens ?? 0)}
            outputTokens={Number(usageEvent.output_tokens ?? 0)}
            totalTokens={Number(usageEvent.total_tokens ?? 0)}
          />
        )}

        {error && (
          <div
            role="alert"
            className="card border-danger/30 p-4 text-sm leading-6 text-danger"
          >
            <span className="font-medium">Error. </span>
            {error}
          </div>
        )}
      </aside>

      {/* Right panel — document preview */}
      <section
        aria-label="Document preview"
        className="flex min-h-[28rem] min-w-0 flex-1 flex-col gap-4 xl:min-h-0"
      >
        {notice && (
          <Banner>{notice}</Banner>
        )}

        {interrupted && !generating && (
          <Banner
            tone="warn"
            title="A document was interrupted."
            action={
              <span className="flex flex-wrap gap-2">
                <button type="button" className="btn-primary px-4 py-2" onClick={() => void handleResume(interrupted)}>
                  Resume
                </button>
                <button type="button" className="btn-quiet" onClick={() => void handleDiscard(interrupted)}>
                  Discard
                </button>
              </span>
            }
          >
            “{interrupted.title ?? "Untitled"}” stopped after {interrupted.written.length} of {interrupted.outline.length || "?"} sections.
            Resume writes only the ones still missing.
          </Banner>
        )}

        {outOfTokens && !generating && (
          <Banner
            tone="warn"
            title="You've used your monthly tokens."
            action={
              <Link href="/billing" className="btn-quiet">
                Upgrade
              </Link>
            }
          >
            Generating is paused until your quota resets, or upgrade your plan to carry on.
          </Banner>
        )}

        {saved && !generating && (
          <Banner
            action={
              <Link href={`/documents/${saved.id}`} className="btn-quiet">
                View
              </Link>
            }
          >
            Saved to Documents.
          </Banner>
        )}

        {saveFailure && !generating && (
          <Banner
            tone="warn"
            title="Not saved."
            action={
              saveFailure.reason === "storage_quota" ? (
                <div className="flex gap-2">
                  <Link href="/documents" className="btn-quiet">
                    Manage documents
                  </Link>
                  <Link href="/billing" className="btn-quiet">
                    Upgrade
                  </Link>
                </div>
              ) : (
                <button type="button" className="btn-quiet" onClick={handleSaveNow} disabled={saving}>
                  {saving ? "Saving" : "Save now"}
                </button>
              )
            }
          >
            {saveFailure.message}
          </Banner>
        )}

        <div className="min-h-0 flex-1">
          <DocumentPreview document={document} generating={generating} title={documentTitle} style={look.style} documentType={look.documentType} />
        </div>
      </section>
    </div>
  );
}
