"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";

import AgentLog from "@/components/AgentLog";
import DocumentForm, { type FormData } from "@/components/DocumentForm";
import DocumentPreview from "@/components/DocumentPreview";
import { Alert, Button } from "@/components/ui";
import { createDocument, generateDocument } from "@/lib/api";
import type { AgentEvent } from "@/lib/api";
import { downloadMarkdown } from "@/lib/download";
import { clearGenerateDraft } from "@/lib/generate-draft";

export default function NewDocumentPage() {
  const router = useRouter();
  const abortRef = useRef<AbortController | null>(null);

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [document, setDocument] = useState("");
  const [documentTitle, setDocumentTitle] = useState("document");
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  // What failed to save, kept so "Retry save" doesn't need a new generation.
  const [unsaved, setUnsaved] = useState<{ content: string; form: FormData } | null>(null);

  // Leaving the page ends the stream so the backend stops working for nobody.
  useEffect(() => () => abortRef.current?.abort(), []);

  const save = async (content: string, form: FormData) => {
    setSaving(true);
    setError(null);
    try {
      const saved = await createDocument({
        title: form.title,
        content,
        tags: form.tags,
        status: form.status,
      });
      clearGenerateDraft();
      router.push(`/inventory/${saved.id}`);
    } catch (saveError) {
      setUnsaved({ content, form });
      setError(
        saveError instanceof Error
          ? `The document was generated but could not be saved: ${saveError.message}`
          : "The document was generated but could not be saved."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleGenerate = async (form: FormData) => {
    const controller = new AbortController();
    abortRef.current = controller;

    setGenerating(true);
    setDocument("");
    setDocumentTitle(form.title || "document");
    setEvents([]);
    setError(null);
    setStopped(false);
    setUnsaved(null);

    try {
      await generateDocument(
        {
          title: form.title,
          document_type: form.document_type,
          topic: form.topic,
          style: form.style,
          additional_instructions: form.additional_instructions,
          reference_content: form.reference_content,
          url_reference: form.url_reference,
        },
        (event) => {
          if (event.type === "complete") {
            const content = event.document ?? "";
            setDocument(content);
            void save(content, form);
          } else if (event.type === "error") {
            setError(event.message ?? "An unknown error occurred.");
          } else {
            setEvents((previous) => [...previous, event]);
          }
        },
        controller.signal
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setStopped(true);
      } else {
        setError(err instanceof Error ? err.message : "Failed to connect to the agent.");
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleStop = () => abortRef.current?.abort();

  return (
    <div className="grid gap-6 lg:h-[calc(100vh-5.5rem)] lg:grid-cols-[410px_1fr]">
      <h1 className="sr-only">New document</h1>

      <aside className="min-h-0 space-y-4 lg:overflow-y-auto lg:pr-1">
        <DocumentForm onGenerate={handleGenerate} onStop={handleStop} generating={generating} />
        {(generating || events.length > 0) && <AgentLog events={events} generating={generating} />}

        {stopped && <Alert tone="info">Generation stopped. Nothing was saved.</Alert>}
        {saving && <Alert tone="info">Saving your document...</Alert>}
        {error && (
          <Alert tone="danger">
            <p>{error}</p>
            {unsaved && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  loading={saving}
                  icon={<RotateCcw className="h-3.5 w-3.5" />}
                  onClick={() => void save(unsaved.content, unsaved.form)}
                >
                  Retry save
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => downloadMarkdown(unsaved.content, unsaved.form.title)}
                >
                  Download Markdown
                </Button>
              </div>
            )}
          </Alert>
        )}
      </aside>

      <section aria-label="Preview" className="min-h-[420px] lg:min-h-0">
        <DocumentPreview document={document} generating={generating} title={documentTitle} />
      </section>
    </div>
  );
}
