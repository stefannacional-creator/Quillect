"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Square } from "lucide-react";

import { useApp } from "@/components/AppContext";
import DocumentForm, { type FormData } from "@/components/DocumentForm";
import DocumentPreview from "@/components/DocumentPreview";
import AgentLog from "@/components/AgentLog";
import UsageBadge from "@/components/features/UsageBadge";
import Banner from "@/components/ui/Banner";
import { generateDocument, type AgentEvent } from "@/utils/api";
import { ApiError } from "@/utils/apiClient";
import { saveDocument } from "@/utils/documents";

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

  const handleGenerate = async (formData: FormData): Promise<void> => {
    const controller: AbortController = new AbortController();
    controllerRef.current = controller;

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

    try {
      await generateDocument(formData, (event: AgentEvent) => {
        if (event.type === "complete") {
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
          setError(String(event.message ?? "An unknown error occurred."));
          setGenerating(Boolean(false));
        } else {
          setEvents((prev: AgentEvent[]) => [...prev, event]);
        }
      }, token, controller.signal);
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) {
        setOutOfTokens(Boolean(true)); // the monthly quota is used up: offer the upgrade
      } else {
        setError(
          String(err instanceof Error ? err.message : "Failed to connect to the agent.")
        );
      }
      setGenerating(Boolean(false));
    }
  };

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
  const handleStop = (): void => {
    controllerRef.current?.abort();
    setGenerating(Boolean(false));
  };

  return (
    // Phone and tablet: one column that scrolls with the page. From lg: two panels that scroll on their own.
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 px-6 py-6 lg:min-h-0 lg:flex-row lg:overflow-hidden">
      {/* Left panel — form + agent log */}
      <aside
        aria-label="Brief"
        className="flex w-full shrink-0 flex-col gap-4 pb-4 lg:w-[400px] lg:overflow-y-auto"
      >
        <DocumentForm completedCount={completedCount} onGenerate={handleGenerate} generating={generating} token={token} />

        {(generating || events.length > 0) && (
          <AgentLog events={events} generating={generating} />
        )}

        {generating && (
          <button
            type="button"
            onClick={handleStop}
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
        className="flex min-h-[28rem] min-w-0 flex-1 flex-col gap-4 lg:min-h-0"
      >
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
