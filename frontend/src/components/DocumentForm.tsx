"use client";

import { useEffect, useRef, useState } from "react";
import { Paperclip, X, ChevronDown } from "lucide-react";
import { uploadReference, type UploadResult } from "@/utils/api";
import {
  DEFAULT_DOCUMENT_TYPE,
  DEFAULT_STYLE,
  DOCUMENT_TYPES,
  STYLES,
} from "@/utils/documentOptions";
import { fetchSettings } from "@/utils/settings";

export interface FormData {
  title: string;
  document_type: string;
  topic: string;
  style: string;
  additional_instructions: string;
  reference_content?: string;
}

interface Props {
  onGenerate: (data: FormData) => void;
  generating: boolean;
  token: string;
}

export default function DocumentForm({ onGenerate, generating, token }: Props) {
  const [form, setForm] = useState<FormData>({
    title: "",
    document_type: DEFAULT_DOCUMENT_TYPE,
    topic: "",
    style: DEFAULT_STYLE,
    additional_instructions: "",
  });

  // Start from the user's saved defaults. Only fields still at their starting value are
  // filled in, so anything typed while the request was in flight is kept, and a failed or
  // slow request never blocks the form.
  const defaultsApplied = useRef<boolean>(false);
  useEffect(() => {
    if (!token || defaultsApplied.current) return;
    defaultsApplied.current = true;
    fetchSettings(token)
      .then((saved) =>
        setForm((current) => ({
          ...current,
          document_type:
            current.document_type === DEFAULT_DOCUMENT_TYPE && saved.default_document_type
              ? saved.default_document_type
              : current.document_type,
          style:
            current.style === DEFAULT_STYLE && saved.default_style
              ? saved.default_style
              : current.style,
          additional_instructions:
            current.additional_instructions === "" && saved.default_instructions
              ? saved.default_instructions
              : current.additional_instructions,
        }))
      )
      .catch(() => {
        // keep the built-in defaults
      });
  }, [token]);

  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [truncationWarning, setTruncationWarning] = useState<boolean>(Boolean(false));
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReferenceFile(file);
    setUploadError(null);
    setTruncationWarning(Boolean(false));
    setUploading(true);
    try {
      const result: UploadResult = await uploadReference(file, token);
      setForm((f) => ({ ...f, reference_content: result.text }));
      setTruncationWarning(Boolean(result.truncated));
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
    setTruncationWarning(Boolean(false));
    setForm((f) => ({ ...f, reference_content: undefined }));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.topic.trim()) return;
    onGenerate(form);
  };

  return (
    <form onSubmit={handleSubmit} className="card space-y-4 p-5">
      <h2 className="font-serif text-xl font-medium text-ink">Brief</h2>

      {/* Title */}
      <div>
        <label htmlFor="doc-title" className="label">
          Title
        </label>
        <input
          id="doc-title"
          type="text"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="Q3 performance analysis report"
          className="field"
          required
        />
      </div>

      {/* Document type */}
      <div>
        <label htmlFor="doc-type" className="label">
          Document type
        </label>
        <div className="relative">
          <select
            id="doc-type"
            value={form.document_type}
            onChange={(e) =>
              setForm({ ...form, document_type: e.target.value })
            }
            className="field appearance-none pr-8"
          >
            {DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <ChevronDown
            className="icon pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-3"
            strokeWidth={1.5}
          />
        </div>
      </div>

      {/* Writing style */}
      <fieldset>
        <legend className="label">Writing style</legend>
        <div className="flex flex-wrap gap-2">
          {STYLES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={form.style === s}
              onClick={() => setForm({ ...form, style: s })}
              className={`rounded-control border px-3 py-1 text-xs font-medium capitalize transition-colors duration-150 ${
                form.style === s
                  ? "border-ink bg-ink text-paper"
                  : "border-line-strong bg-paper text-ink-2 hover:border-ink-3 hover:text-ink"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Topic */}
      <div>
        <label htmlFor="doc-topic" className="label">
          Topic
        </label>
        <textarea
          id="doc-topic"
          value={form.topic}
          onChange={(e) => setForm({ ...form, topic: e.target.value })}
          placeholder="What the document should cover. More context gives a better result."
          rows={5}
          className="field resize-none"
          required
        />
      </div>

      {/* Additional instructions */}
      <div>
        <label htmlFor="doc-extra" className="label">
          Additional instructions <span className="font-normal text-ink-3">optional</span>
        </label>
        <textarea
          id="doc-extra"
          value={form.additional_instructions}
          onChange={(e) =>
            setForm({ ...form, additional_instructions: e.target.value })
          }
          placeholder="Include a risk analysis section, use Chicago citations"
          rows={2}
          className="field resize-none"
        />
      </div>

      {/* Reference file upload */}
      <div>
        <span className="label">
          Reference file{" "}
          <span className="font-normal text-ink-3">optional · PDF, DOCX, TXT, MD</span>
        </span>

        {!referenceFile ? (
          <label className="flex w-full cursor-pointer items-center gap-2 rounded-control border border-dashed border-line-strong px-3 py-3 text-sm text-ink-3 transition-colors duration-150 hover:border-ink-3 hover:text-ink focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
            <Paperclip className="icon" strokeWidth={1.5} />
            <span>{uploading ? "Uploading" : "Attach a file"}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.md,.text"
              onChange={handleFileChange}
              disabled={uploading || generating}
              className="sr-only"
            />
          </label>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-control border border-line-strong bg-canvas px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <Paperclip className="icon text-ink-3" strokeWidth={1.5} />
              <span className="truncate text-sm text-ink">{referenceFile.name}</span>
              {form.reference_content && (
                <span className="shrink-0 text-xs tabular-nums text-ink-3">
                  {Math.round(form.reference_content.length / 1000)}k chars
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={removeFile}
              disabled={generating}
              className="shrink-0 text-ink-3 transition-colors duration-150 hover:text-ink"
              aria-label="Remove file"
            >
              <X className="icon" strokeWidth={1.5} />
            </button>
          </div>
        )}

        {truncationWarning && (
          <p className="mt-2 text-xs text-warn">
            Only the first 12,000 characters of your reference file were used.
          </p>
        )}
        {uploadError && <p className="mt-2 text-xs text-danger">{uploadError}</p>}
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={generating || !form.title.trim() || !form.topic.trim()}
        className="btn-primary w-full py-3"
      >
        {generating ? (
          <>
            <span className="live-dot h-2 w-2 rounded-full bg-paper" />
            Generating
          </>
        ) : (
          "Generate document"
        )}
      </button>
    </form>
  );
}
