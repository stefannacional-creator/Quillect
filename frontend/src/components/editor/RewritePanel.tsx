"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";

import DiffView from "@/components/editor/DiffView";
import { listHeadings } from "@/components/editor/headings";
import Banner from "@/components/ui/Banner";
import { ApiError } from "@/utils/apiClient";
import {
  proposeRewrite,
  saveContent,
  type DocumentDetail,
  type RewritePreset,
  type RewriteProposal,
} from "@/utils/documents";

const PRESETS: { id: RewritePreset; label: string }[] = [
  { id: "shorter", label: "Shorter" },
  { id: "longer", label: "Longer" },
  { id: "formal", label: "More formal" },
  { id: "simpler", label: "Simpler" },
  { id: "grammar", label: "Fix grammar" },
];

interface Props {
  doc: DocumentDetail;
  token: string;
  /** Unsaved edits: the server rewrites the saved text, so these must be saved first. */
  dirty: boolean;
  onAccepted: (doc: DocumentDetail) => void;
}

/** Ask the AI to rewrite one section, look at the difference, then accept or discard it. */
export default function RewritePanel({ doc, token, dirty, onAccepted }: Props) {
  const headings = useMemo(() => listHeadings(doc.content), [doc.content]);
  const [index, setIndex] = useState<number>(0);
  const [preset, setPreset] = useState<RewritePreset | null>("shorter");
  const [instruction, setInstruction] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  const [proposal, setProposal] = useState<RewriteProposal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsBilling, setNeedsBilling] = useState<boolean>(false);

  const ask = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setNeedsBilling(false);
    setProposal(null);
    try {
      setProposal(
        await proposeRewrite(token, doc.id, {
          heading_index: index,
          preset,
          instruction: instruction.trim() || null,
          base_version: doc.version,
        })
      );
    } catch (e) {
      if (e instanceof ApiError && e.status === 402) setNeedsBilling(true);
      setError(
        e instanceof ApiError && e.status === 409
          ? "This document changed since it was opened. Close the editor and open it again."
          : e instanceof Error
            ? e.message
            : "Could not rewrite that section."
      );
    } finally {
      setBusy(false);
    }
  };

  const accept = async (): Promise<void> => {
    if (!proposal) return;
    setBusy(true);
    setError(null);
    try {
      const note: string = `Rewrote "${proposal.heading}": ${instruction.trim() || PRESETS.find((p) => p.id === preset)?.label || "rewrite"}`;
      const updated: DocumentDetail = await saveContent(token, doc.id, proposal.full_text, doc.version, note.slice(0, 200), "ai_rewrite");
      setProposal(null);
      onAccepted(updated);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 409
          ? "This document changed since the rewrite was made. Ask again."
          : e instanceof Error
            ? e.message
            : "Could not apply the rewrite."
      );
    } finally {
      setBusy(false);
    }
  };

  if (headings.length === 0) {
    return <p className="px-5 py-3 text-sm text-ink-3">Add a heading (a line starting with #) to rewrite a section.</p>;
  }

  return (
    <section aria-label="Rewrite a section with AI" className="space-y-3 border-b border-line px-5 py-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[12rem] flex-1">
          <label htmlFor="rewrite-section" className="label">
            Section
          </label>
          <select id="rewrite-section" className="field" value={index} onChange={(e) => setIndex(Number(e.target.value))}>
            {headings.map((h) => (
              <option key={h.index} value={h.index}>
                {"  ".repeat(Math.max(0, h.level - 1))}
                {h.text}
              </option>
            ))}
          </select>
        </div>
        <div role="group" aria-label="What to do" className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={preset === p.id}
              onClick={() => setPreset(preset === p.id ? null : p.id)}
              className={`rounded-control border px-3 py-1.5 text-xs font-medium transition-colors ${
                preset === p.id ? "border-ink bg-ink text-paper" : "border-line-strong text-ink-2 hover:bg-ink/5"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[12rem] flex-1">
          <label htmlFor="rewrite-instruction" className="label">
            Or say what you want (optional)
          </label>
          <input
            id="rewrite-instruction"
            className="field"
            maxLength={500}
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="For example: mention the cost saving"
          />
        </div>
        <button
          type="button"
          className="btn-primary px-4 py-2.5"
          onClick={() => void ask()}
          disabled={busy || dirty || (!preset && !instruction.trim())}
        >
          {busy && !proposal ? <Loader2 className="icon animate-spin" /> : <Sparkles className="icon" strokeWidth={1.5} />}
          Rewrite
        </button>
      </div>
      {dirty && <p className="text-xs text-ink-3">Save your changes first. The AI rewrites the saved text.</p>}
      {error && (
        <Banner
          tone="danger"
          action={
            needsBilling ? (
              <Link href="/billing" className="btn-quiet">
                See plans
              </Link>
            ) : undefined
          }
        >
          {error}
        </Banner>
      )}
      {proposal && (
        <div className="space-y-3 rounded-control border border-line-strong p-3">
          <p className="text-sm font-medium text-ink">
            Proposed rewrite of “{proposal.heading}”{" "}
            <span className="font-normal text-ink-3">· about {proposal.tokens.toLocaleString()} tokens used</span>
          </p>
          <DiffView before={proposal.original} after={proposal.replacement} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary px-4 py-2" onClick={() => void accept()} disabled={busy}>
              Accept
            </button>
            <button type="button" className="btn-quiet" onClick={() => void ask()} disabled={busy}>
              Try again
            </button>
            <button type="button" className="btn-quiet" onClick={() => setProposal(null)} disabled={busy}>
              Discard
            </button>
          </div>
          <p className="text-xs text-ink-3">Accepting saves a new version. You can restore the old text from History.</p>
        </div>
      )}
    </section>
  );
}
