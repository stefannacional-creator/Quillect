"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check } from "lucide-react";

import MarkdownEditor from "@/components/editor/MarkdownEditor";
import RewritePanel from "@/components/editor/RewritePanel";
import Banner from "@/components/ui/Banner";
import Dialog from "@/components/ui/Dialog";
import { useAuth } from "@/hooks/useAuth";
import { useDebounced } from "@/hooks/useDebounced";
import { ApiError } from "@/utils/apiClient";
import { getDocument, saveContent, type DocumentDetail } from "@/utils/documents";

const MAX_BYTES = 200 * 1024;

interface Props {
  doc: DocumentDetail;
  token: string;
  onSaved: (doc: DocumentDetail) => void;
  onExit: () => void;
  onOpenHistory: () => void;
}

/** Edit a document as Markdown, with a live preview. Every save becomes a version. */
export default function DocumentEditor({ doc, token, onSaved, onExit, onOpenHistory }: Props) {
  const { user } = useAuth();
  const draftKey: string = `quillect:draft:${user?.id ?? "anon"}:${doc.id}:${doc.version}`;

  const [text, setText] = useState<string>(doc.content);
  const [note, setNote] = useState<string>("");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<boolean>(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [recovered, setRecovered] = useState<boolean>(false);
  const [confirmExit, setConfirmExit] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const base = useRef<DocumentDetail>(doc);
  base.current = doc;

  const dirty: boolean = text !== doc.content;
  const bytes: number = new Blob([text]).size;
  const tooLarge: boolean = bytes > MAX_BYTES;
  const previewText: string = useDebounced(text, 250);

  // A draft kept from an earlier session (a crash, a failed save, a closed tab).
  useEffect(() => {
    try {
      const saved: string | null = localStorage.getItem(draftKey);
      if (saved !== null && saved !== doc.content) {
        setText(saved);
        setRecovered(true);
      }
    } catch {
      // storage unavailable: no recovery, nothing else is affected
    }
    // only on first open of this version
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  const debouncedText: string = useDebounced(text, 500);
  useEffect(() => {
    try {
      if (debouncedText !== doc.content) localStorage.setItem(draftKey, debouncedText);
      else localStorage.removeItem(draftKey);
    } catch {
      // ignore
    }
  }, [debouncedText, doc.content, draftKey]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = async (): Promise<void> => {
    if (saving || !dirty || tooLarge || !text.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const updated: DocumentDetail = await saveContent(token, base.current.id, text, base.current.version, note);
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
      setNote("");
      setRecovered(false);
      setSavedAt(updated.version);
      onSaved(updated);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setConflict(true);
      else setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const copyMine = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setError("Could not copy. Select the text in the editor and copy it before loading the latest version.");
    }
  };

  const loadLatest = async (): Promise<void> => {
    try {
      const latest: DocumentDetail = await getDocument(token, base.current.id);
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
      setConflict(false);
      setCopied(false);
      setText(latest.content);
      onSaved(latest);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the latest version.");
    }
  };

  const exit = (): void => (dirty ? setConfirmExit(true) : onExit());

  const discardAndExit = (): void => {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // ignore
    }
    onExit();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-2.5">
        <span className="text-sm text-ink-2" role="status">
          {dirty ? (
            <>
              <span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full bg-warn" />
              Unsaved changes
            </>
          ) : savedAt ? (
            <>
              <Check className="icon mr-1 inline text-ok" strokeWidth={2} />
              Saved as version {savedAt}
            </>
          ) : (
            "No changes yet"
          )}
        </span>
        <span className={`text-xs ${tooLarge ? "text-danger" : "text-ink-3"}`}>
          {Math.round(bytes / 1024)} of 200 KB
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label htmlFor="version-note" className="sr-only">
            Describe this change (optional)
          </label>
          <input
            id="version-note"
            value={note}
            maxLength={200}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Describe this change (optional)"
            className="field hidden w-56 py-1.5 text-xs sm:block"
          />
          <button type="button" className="btn-quiet" onClick={onOpenHistory}>
            History
          </button>
          <button type="button" className="btn-quiet" onClick={exit}>
            Done
          </button>
          <button
            type="button"
            className="btn-primary px-4 py-2"
            onClick={() => void save()}
            disabled={saving || !dirty || tooLarge || !text.trim()}
          >
            {saving ? "Saving" : "Save"}
          </button>
        </div>
      </div>

      <div className="space-y-2 px-5 pt-3 empty:hidden">
        {recovered && (
          <Banner
            action={
              <button
                type="button"
                className="btn-quiet"
                onClick={() => {
                  setText(doc.content);
                  setRecovered(false);
                }}
              >
                Discard them
              </button>
            }
          >
            We restored your unsaved changes from last time.
          </Banner>
        )}
        {conflict && (
          <Banner
            tone="warn"
            title="This document changed in another tab or window."
            action={
              <span className="flex flex-wrap gap-2">
                <button type="button" className="btn-quiet" onClick={() => void copyMine()}>
                  {copied ? "Copied my text" : "Copy my text"}
                </button>
                <button type="button" className="btn-quiet" onClick={() => void loadLatest()}>
                  Load the latest version
                </button>
              </span>
            }
          >
            Loading the latest replaces what you have here, so copy your text first if you want to keep it.
          </Banner>
        )}
        {error && <Banner tone="danger">{error}</Banner>}
        {tooLarge && <Banner tone="danger">A document can be at most 200 KB.</Banner>}
      </div>

      <RewritePanel
        doc={doc}
        token={token}
        dirty={dirty}
        onAccepted={(updated) => {
          setText(updated.content);
          setSavedAt(updated.version);
          onSaved(updated);
        }}
      />

      <div className="flex shrink-0 gap-1 border-b border-line px-5 pt-2 xl:hidden" role="tablist" aria-label="Editor view">
        {(["write", "preview"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-t-control px-4 py-2 text-sm ${tab === t ? "border-b-2 border-ink text-ink" : "text-ink-2"}`}
          >
            {t === "write" ? "Write" : "Preview"}
          </button>
        ))}
      </div>

      <div className="grid min-h-[26rem] flex-1 xl:grid-cols-2 xl:divide-x xl:divide-line">
        <div className={`${tab === "write" ? "block" : "hidden"} min-h-0 xl:block`}>
          <MarkdownEditor value={text} onChange={setText} onSave={() => void save()} />
        </div>
        <div className={`${tab === "preview" ? "block" : "hidden"} min-h-0 overflow-y-auto bg-sunken p-5 xl:block`}>
          <article className="doc" aria-label="Preview">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{previewText}</ReactMarkdown>
          </article>
        </div>
      </div>

      <Dialog open={confirmExit} title="Leave without saving?" onClose={() => setConfirmExit(false)}>
        <p>Your changes are not saved. They are kept on this device for next time, but not on your account.</p>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn-quiet" onClick={() => setConfirmExit(false)}>
            Keep editing
          </button>
          <button type="button" className="btn bg-danger text-paper hover:bg-danger/90" onClick={discardAndExit}>
            Discard changes
          </button>
        </div>
      </Dialog>
    </div>
  );
}
