"use client";

import { useRef, useState } from "react";
import { FileText, LogOut, Square } from "lucide-react";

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
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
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
    <div className="flex flex-col h-full bg-slate-900 text-slate-100">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <header className="flex-shrink-0 border-b border-slate-700/50 bg-slate-900/80 backdrop-blur-sm z-10">
        <div className="max-w-screen-2xl mx-auto px-6 py-4 flex items-center gap-3">
          <div className="p-2 bg-indigo-600 rounded-lg shadow-lg shadow-indigo-900/40">
            <FileText className="w-5 h-5 text-white" />
          </div>
          <div className="flex-1">
            <h1 className="text-base font-semibold text-white leading-tight">
              Quillet
            </h1>
            <p className="text-xs text-slate-400">
              Powered by Grok&nbsp;/&nbsp;LLaMA agentic AI
            </p>
          </div>
          {/* Signed-in user + quota pill + sign-out */}
          <div className="flex items-center gap-3">
            {/* Monthly quota pill */}
            {usage && (
              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1
                              bg-slate-800 border border-slate-700 rounded-full">
                <span className="text-xs text-slate-400">
                  {Number(usage.used).toLocaleString()}
                  <span className="text-slate-600">{" / "}</span>
                  {Number(usage.quota).toLocaleString()}
                  {" tokens"}
                </span>
                {/* Usage bar */}
                <div className="w-16 h-1 bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-500 rounded-full transition-all"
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
            <span className="text-xs text-slate-400 hidden sm:block">
              {String(user.email ?? "")}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-300
                         hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      {/* ── Main layout ─────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-hidden max-w-screen-2xl w-full mx-auto px-6 py-6 flex gap-6">
        {/* Left panel — form + agent log */}
        <aside className="w-[380px] flex-shrink-0 flex flex-col gap-4 overflow-y-auto pb-4">
          <DocumentForm onGenerate={handleGenerate} generating={generating} token={String(session.access_token)} />

          {(generating || events.length > 0) && (
            <AgentLog events={events} generating={generating} />
          )}

          {generating && (
            <button
              type="button"
              onClick={handleStop}
              className="flex items-center justify-center gap-2 w-full py-2 text-xs
                         font-medium text-slate-300 border border-slate-600
                         hover:border-red-500/60 hover:text-red-400 rounded-lg
                         transition-colors"
            >
              <Square className="w-3 h-3 fill-current" />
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
            <div className="p-4 bg-red-950/60 border border-red-500/40 rounded-xl text-red-300 text-sm leading-relaxed">
              <span className="font-medium">Error: </span>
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
