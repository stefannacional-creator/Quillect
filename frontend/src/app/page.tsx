"use client";

import { useRef, useState } from "react";
import { LogOut, Square } from "lucide-react";

import Wordmark from "@/components/Wordmark";
import LoadingState from "@/components/LoadingState";
import DocumentForm, { type FormData } from "@/components/DocumentForm";
import DocumentPreview from "@/components/DocumentPreview";
import AgentLog from "@/components/AgentLog";
import AuthForm from "@/components/features/AuthForm";
import UsageBadge from "@/components/features/UsageBadge";
import { generateDocument, type AgentEvent } from "@/utils/api";
import { useAuth } from "@/hooks/useAuth";
import { useMonthlyUsage } from "@/hooks/useMonthlyUsage";
import { supabase } from "@/utils/supabase";

export default function Home(): JSX.Element {
  const { user, session, loading } = useAuth();
  const token: string = String(session?.access_token ?? "");
  const { usage, refresh: refreshUsage } = useMonthlyUsage(token);

  const [generating, setGenerating] = useState<boolean>(Boolean(false));
  const [document, setDocument] = useState<string>(String(""));
  const [documentTitle, setDocumentTitle] = useState<string>(String("document"));
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [usageEvent, setUsageEvent] = useState<AgentEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  // Show nothing while the session is being hydrated
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <LoadingState />
      </div>
    );
  }

  // Gate: show auth form when no session exists
  if (!user || !session) {
    return <AuthForm />;
  }

  const handleGenerate = async (formData: FormData): Promise<void> => {
    const token: string = String(session.access_token);
    const controller: AbortController = new AbortController();
    controllerRef.current = controller;

    setError(null);
    setGenerating(Boolean(true));
    setDocument(String(""));
    setDocumentTitle(String(formData.title || "document"));
    setEvents([]);
    setUsageEvent(null);

    try {
      await generateDocument(formData, (event: AgentEvent) => {
        if (event.type === "complete") {
          setDocument(String(event.document ?? ""));
          setGenerating(Boolean(false));
        } else if (event.type === "usage") {
          setUsageEvent(event);
          void refreshUsage();
        } else if (event.type === "error") {
          setError(String(event.message ?? "An unknown error occurred."));
          setGenerating(Boolean(false));
        } else {
          setEvents((prev: AgentEvent[]) => [...prev, event]);
        }
      }, token, controller.signal);
    } catch (err) {
      setError(
        String(err instanceof Error ? err.message : "Failed to connect to the agent.")
      );
      setGenerating(Boolean(false));
    }
  };

  /** Abort the in-flight generation stream and return the UI to idle state. */
  const handleStop = (): void => {
    controllerRef.current?.abort();
    setGenerating(Boolean(false));
  };

  const handleSignOut = async (): Promise<void> => {
    await supabase.auth.signOut();
  };

  return (
    <div className="flex h-full flex-col bg-canvas text-ink">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <header className="z-10 shrink-0 border-b border-line bg-paper">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-6 px-6">
          <Wordmark className="flex-1" />

          {/* Monthly quota: figures plus a thin bar */}
          {usage && (
            <div className="hidden items-center gap-3 sm:flex">
              <span className="text-xs tabular-nums text-ink-2">
                {Number(usage.used).toLocaleString()} of{" "}
                {Number(usage.quota).toLocaleString()} tokens this month
              </span>
              <div className="h-1 w-16 overflow-hidden rounded-full bg-sunken">
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((usage.used / usage.quota) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          <span className="hidden text-xs text-ink-3 md:block">
            {String(user.email ?? "")}
          </span>
          <button type="button" onClick={handleSignOut} className="btn-quiet">
            <LogOut className="icon" strokeWidth={1.5} />
            Sign out
          </button>
        </div>
      </header>

      {/* ── Main layout ─────────────────────────────────────────────────── */}
      <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 overflow-hidden px-6 py-6 lg:flex-row">
        {/* Left panel — form + agent log */}
        <aside className="flex w-full shrink-0 flex-col gap-4 overflow-y-auto pb-4 lg:w-[400px]">
          <DocumentForm onGenerate={handleGenerate} generating={generating} token={String(session.access_token)} />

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
        <main className="flex-1 min-w-0">
          <DocumentPreview document={document} generating={generating} title={documentTitle} />
        </main>
      </div>
    </div>
  );
}
