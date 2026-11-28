"use client";

import { useEffect, useRef, useState } from "react";
import { Link2, Paperclip, Sparkles, Square, X } from "lucide-react";

import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  Segmented,
  Select,
  Spinner,
  Textarea,
} from "@/components/ui";
import { uploadReference } from "@/lib/api";
import { parseTags } from "@/lib/format";
import { loadGenerateDraft, saveGenerateDraft } from "@/lib/generate-draft";
import type { DocumentStatus } from "@/lib/types";

export interface FormData {
  title: string;
  document_type: string;
  topic: string;
  style: string;
  additional_instructions: string;
  tags: string[];
  status: DocumentStatus;
  reference_content?: string;
  url_reference?: string;
}

interface Props {
  onGenerate: (data: FormData) => void;
  onStop: () => void;
  generating: boolean;
}

const DOCUMENT_TYPES = [
  "Business Report",
  "Technical Document",
  "Research Paper",
  "Project Proposal",
  "User Guide / Tutorial",
  "Business Plan",
  "White Paper",
  "Case Study",
  "Executive Summary",
  "Meeting Minutes",
  "Marketing Strategy",
  "Product Specification",
];

const STYLES = ["professional", "academic", "technical", "persuasive", "casual"].map((value) => ({
  value,
  label: value,
}));

const SAVE_OPTIONS = [
  { value: "draft", label: "Save as draft" },
  { value: "published", label: "Publish" },
] as const;

const initialForm: FormData = {
  title: "",
  document_type: "Business Report",
  topic: "",
  style: "professional",
  additional_instructions: "",
  tags: [],
  status: "draft",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-subtle">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

export default function DocumentForm({ onGenerate, onStop, generating }: Props) {
  const [form, setForm] = useState<FormData>(initialForm);
  const [tagsInput, setTagsInput] = useState("");
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Restore an unfinished draft once, after mount (sessionStorage isn't available during SSR).
  useEffect(() => {
    const draft = loadGenerateDraft();
    if (!draft) {
      setRestored(true);
      return;
    }
    const { tagsInput: savedTags, ...fields } = draft;
    setForm((current) => ({ ...current, ...fields }));
    setTagsInput(savedTags ?? "");
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    saveGenerateDraft({
      title: form.title,
      document_type: form.document_type,
      topic: form.topic,
      style: form.style,
      additional_instructions: form.additional_instructions,
      tagsInput,
      status: form.status === "published" ? "published" : "draft",
      url_reference: form.url_reference,
    });
  }, [form, tagsInput, restored]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setReferenceFile(file);
    setUploadError(null);
    setUploading(true);
    try {
      const text = await uploadReference(file);
      setForm((current) => ({ ...current, reference_content: text }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
      setReferenceFile(null);
    } finally {
      setUploading(false);
    }
  };

  const removeFile = () => {
    setReferenceFile(null);
    setUploadError(null);
    setForm((current) => ({ ...current, reference_content: undefined }));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.title.trim() || !form.topic.trim()) return;
    onGenerate({ ...form, tags: parseTags(tagsInput) });
  };

  const set = <K extends keyof FormData>(key: K, value: FormData[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  return (
    <Card>
      <form onSubmit={handleSubmit} className="space-y-7">
        <Section title="Basics">
          <Field label="Title">
            <Input
              required
              value={form.title}
              onChange={(event) => set("title", event.target.value)}
              placeholder="e.g. Q3 Performance Analysis"
              disabled={generating}
            />
          </Field>
          <Field label="Document type">
            <Select
              value={form.document_type}
              onChange={(event) => set("document_type", event.target.value)}
              disabled={generating}
            >
              {DOCUMENT_TYPES.map((type) => (
                <option key={type}>{type}</option>
              ))}
            </Select>
          </Field>
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-fg" id="style-label">
              Writing style
            </p>
            <Segmented
              label="Writing style"
              value={form.style}
              options={STYLES}
              onChange={(value) => set("style", value)}
              disabled={generating}
            />
          </div>
        </Section>

        <Section title="Content">
          <Field label="Topic" hint="The more context you give, the better the draft.">
            <Textarea
              required
              rows={5}
              value={form.topic}
              onChange={(event) => set("topic", event.target.value)}
              placeholder="Describe what the document should cover."
              disabled={generating}
            />
          </Field>
          <Field label="Extra instructions" note="(optional)">
            <Textarea
              rows={2}
              value={form.additional_instructions}
              onChange={(event) => set("additional_instructions", event.target.value)}
              placeholder="e.g. Include a risk section; use Chicago citations."
              disabled={generating}
            />
          </Field>
        </Section>

        <Section title="References">
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-fg">
              Reference file <span className="font-normal text-subtle">(PDF, DOCX, TXT, MD)</span>
            </p>
            {referenceFile ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary-soft px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2 text-sm text-primary">
                  <Paperclip className="h-4 w-4 shrink-0" />
                  <span className="truncate">{referenceFile.name}</span>
                  {uploading ? (
                    <Spinner className="h-3.5 w-3.5" />
                  ) : (
                    form.reference_content && (
                      <span className="shrink-0 text-xs text-muted">
                        {Math.max(1, Math.round(form.reference_content.length / 1000))}k chars
                      </span>
                    )
                  )}
                </div>
                <button
                  type="button"
                  onClick={removeFile}
                  disabled={generating}
                  aria-label="Remove file"
                  className="rounded p-1 text-muted hover:text-fg disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border-strong px-3 py-3 text-sm text-muted transition-colors focus-within:border-primary hover:border-primary hover:text-fg">
                <Paperclip className="h-4 w-4 shrink-0" />
                {uploading ? "Uploading..." : "Attach a reference file"}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.md,.text"
                  onChange={handleFileChange}
                  disabled={uploading || generating}
                  className="sr-only"
                />
              </label>
            )}
            {uploadError && <Alert tone="danger">{uploadError}</Alert>}
          </div>

          <Field label="Reference URL" note="(optional)">
            <Input
              type="url"
              icon={<Link2 />}
              placeholder="https://example.com/article"
              value={form.url_reference ?? ""}
              onChange={(event) => set("url_reference", event.target.value || undefined)}
              disabled={generating}
            />
          </Field>
        </Section>

        <Section title="Save options">
          <Field label="Tags" note="(comma-separated)">
            <Input
              value={tagsInput}
              onChange={(event) => setTagsInput(event.target.value)}
              placeholder="notes, api, planning"
              disabled={generating}
            />
          </Field>
          <Segmented
            label="Save status"
            layout="grid"
            value={form.status === "published" ? "published" : "draft"}
            options={SAVE_OPTIONS}
            onChange={(value) => set("status", value)}
            disabled={generating}
          />
        </Section>

        {generating ? (
          <Button variant="secondary" size="lg" className="w-full" onClick={onStop} icon={<Square className="h-3.5 w-3.5 fill-current" />}>
            Stop generating
          </Button>
        ) : (
          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={uploading || !form.title.trim() || !form.topic.trim()}
            icon={<Sparkles className="h-4 w-4" />}
          >
            Generate document
          </Button>
        )}
      </form>
    </Card>
  );
}
