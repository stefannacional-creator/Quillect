"use client";

import { useEffect, useRef, useState } from "react";
import { Paperclip, X, ChevronDown } from "lucide-react";
import Link from "next/link";
import { fetchEstimate, uploadReference, type TokenEstimate, type UploadResult } from "@/utils/api";
import {
  DEFAULT_DOCUMENT_TYPE,
  DEFAULT_STYLE,
  DOCUMENT_TYPES,
  STYLES,
} from "@/utils/documentOptions";
import DetailsFields from "@/components/form/DetailsFields";
import { useAuth } from "@/hooks/useAuth";
import {
  detailsSize,
  fetchBriefSchemas,
  MAX_DETAILS_CHARS,
  missingFields,
  schemaFor,
  type BriefSchemas,
  type Details,
} from "@/utils/briefSchemas";
import { fetchSettings } from "@/utils/settings";

export interface FormData {
  title: string;
  document_type: string;
  topic: string;
  style: string;
  additional_instructions: string;
  reference_content?: string;
  /** Answers to the fields of the chosen document type. */
  details?: Details;
}

interface Props {
  onGenerate: (data: FormData) => void;
  generating: boolean;
  token: string;
  /** Counts finished generations: the saved draft of the form is cleared each time it goes up. */
  completedCount?: number;
}

export default function DocumentForm({ onGenerate, generating, token, completedCount = 0 }: Props) {
  const { user, loading: authLoading } = useAuth();
  const draftKey: string = `quillect:brief:${user?.id ?? "anon"}`;
  const [schemas, setSchemas] = useState<BriefSchemas | null>(null);
  const [details, setDetails] = useState<Details>({});
  const [problems, setProblems] = useState<string[]>([]);
  const [restored, setRestored] = useState<boolean>(false);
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

  useEffect(() => {
    fetchBriefSchemas(token)
      .then(setSchemas)
      .catch(() => {
        // Without the field definitions the form falls back to the free-text brief.
      });
  }, [token]);

  // A long form survives a refresh: keep a draft on this device until a document is generated.
  const draftLoaded = useRef<boolean>(false);
  // What was in the form when the last document finished: that is not a draft any more.
  const generatedWith = useRef<string | null>(null);
  const briefKey = (f: FormData): string => JSON.stringify([f.title, f.topic, f.document_type, f.style]);
  useEffect(() => {
    if (draftLoaded.current || authLoading) return;
    draftLoaded.current = true;
    try {
      const raw: string | null = localStorage.getItem(draftKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as { form: FormData; details: Details };
      setForm((f) => ({ ...f, ...saved.form, reference_content: undefined }));
      setDetails(saved.details ?? {});
      setRestored(true);
    } catch {
      // unreadable draft: start fresh
    }
  }, [draftKey, authLoading]);

  useEffect(() => {
    if (!draftLoaded.current) return;
    const timer = setTimeout(() => {
      try {
        const { reference_content: _ignored, ...rest } = form;
        void _ignored;
        const generated: boolean = generatedWith.current === briefKey(form) && Object.keys(details).length === 0;
        const empty: boolean = generated || (!form.title && !form.topic && Object.keys(details).length === 0);
        if (empty) localStorage.removeItem(draftKey);
        else localStorage.setItem(draftKey, JSON.stringify({ form: rest, details }));
      } catch {
        // storage full or blocked: no draft
      }
    }, 500);
    return () => clearTimeout(timer);
  });

  useEffect(() => {
    if (completedCount === 0) return;
    generatedWith.current = briefKey(form);
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // ignore
    }
    setDetails({});
    setRestored(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completedCount, draftKey]);

  const [estimate, setEstimate] = useState<TokenEstimate | null>(null);
  const inputChars: number =
    (form.reference_content?.length ?? 0) + form.topic.length + form.additional_instructions.length + detailsSize(details);
  // The estimate follows the document type and the size of the input, after a pause in typing.
  useEffect(() => {
    if (!token) return;
    const controller: AbortController = new AbortController();
    const timer = setTimeout(() => {
      fetchEstimate(token, form.document_type, inputChars, controller.signal)
        .then((e) => !controller.signal.aborted && setEstimate(e))
        .catch(() => {
          if (!controller.signal.aborted) setEstimate(null); // the estimate is a hint; the form works without it
        });
    }, 500);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [token, form.document_type, inputChars]);

  const shape = schemas ? schemaFor(schemas, form.document_type) : null;
  const structured: boolean = shape !== null && !shape.generic;
  const size: number = detailsSize(details);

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
    if (!form.title.trim()) return;
    const missing: string[] = shape ? missingFields(shape.fields, details) : [];
    if (!structured && !form.topic.trim()) missing.push("Topic is required.");
    if (size > MAX_DETAILS_CHARS) missing.push(`The details are too long (at most ${MAX_DETAILS_CHARS.toLocaleString()} characters in total).`);
    setProblems(missing);
    if (missing.length) return;
    onGenerate({ ...form, details: shape ? details : undefined });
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

      {restored && (
        <p className="rounded-control border border-line px-3 py-2 text-xs text-ink-2" role="status">
          We restored what you were filling in last time.
        </p>
      )}

      {structured && shape ? (
        <section aria-label={`${form.document_type} details`} className="space-y-4">
          {shape.intro && <p className="text-xs leading-5 text-ink-3">{shape.intro}</p>}
          <DetailsFields fields={shape.fields} value={details} onChange={setDetails} disabled={generating} />
          <div>
            <label htmlFor="doc-topic" className="label">
              Anything else <span className="font-normal text-ink-3">optional</span>
            </label>
            <textarea
              id="doc-topic"
              value={form.topic}
              onChange={(e) => setForm({ ...form, topic: e.target.value })}
              placeholder="Anything the fields above do not cover"
              rows={2}
              className="field resize-none"
            />
          </div>
          {size > MAX_DETAILS_CHARS * 0.8 && (
            <p className={`text-xs ${size > MAX_DETAILS_CHARS ? "text-danger" : "text-warn"}`}>
              {size.toLocaleString()} of {MAX_DETAILS_CHARS.toLocaleString()} characters used.
            </p>
          )}
        </section>
      ) : (
        <>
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
          {shape && (
            <DetailsFields fields={shape.fields} value={details} onChange={setDetails} disabled={generating} />
          )}
        </>
      )}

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

      {problems.length > 0 && (
        <div role="alert" className="rounded-control border border-danger/30 px-3 py-2 text-xs text-danger">
          <p className="font-medium">Please fix:</p>
          <ul className="mt-1 list-disc pl-4">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      {estimate && (
        <div className="text-xs leading-5 text-ink-3" aria-live="polite">
          <p>
            Estimate: about {estimate.low.toLocaleString()} to {estimate.high.toLocaleString()} tokens
            {estimate.share_of_remaining !== null && <>, around {Math.max(1, Math.round(estimate.share_of_remaining * 100))}% of what is left this month</>}
            {estimate.confidence === "rough" ? " (a rough figure, based on typical documents)" : " (based on your earlier documents)"}.
          </p>
          {estimate.low > estimate.remaining ? (
            <p className="mt-1 text-danger">
              That is more than you have left, so this run is unlikely to finish.{" "}
              <Link href="/billing" className="underline underline-offset-2">
                See plans
              </Link>
            </p>
          ) : estimate.high > estimate.remaining / 2 ? (
            <p className="mt-1 text-warn">This could use more than half of what you have left this month.</p>
          ) : null}
        </div>
      )}

      {/* Submit */}
      <button
        type="submit"
        disabled={generating || !form.title.trim() || (!structured && !form.topic.trim())}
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
