"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Loader2 } from "lucide-react";

import Banner from "@/components/ui/Banner";
import Dialog from "@/components/ui/Dialog";
import { fetchPdfTemplates, type PdfTemplate } from "@/utils/api";
import { apiFetchBlob, saveBlob } from "@/utils/apiClient";
import { setPdfTemplate } from "@/utils/documents";

export type PdfSource =
  | { kind: "saved"; id: string; storedTemplate: string | null; style: string; documentType: string }
  | { kind: "text"; markdown: string; style: string; documentType: string };

interface Props {
  open: boolean;
  onClose: () => void;
  token: string;
  title: string;
  source: PdfSource;
  /** Called after the user keeps a template for a saved document. */
  onTemplateKept?: (template: string | null) => void;
}

const DEBOUNCE_MS = 400;

/**
 * Shows every page of the real PDF (built by the server, so it matches the download) and lets the
 * user try the templates before downloading. pdf.js draws the pages to canvases, which also works
 * on phones where a PDF in an iframe shows only its first page.
 */
export default function PdfPreview({ open, onClose, token, title, source, onTemplateKept }: Props) {
  const [templates, setTemplates] = useState<PdfTemplate[]>([]);
  const [template, setTemplate] = useState<string>("");
  const [auto, setAuto] = useState<string>("");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [pages, setPages] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState<number>(0);
  const [keeping, setKeeping] = useState<boolean>(false);
  const pageBox = useRef<HTMLDivElement>(null);
  const stored: string | null = source.kind === "saved" ? source.storedTemplate : null;

  // The template list, and the starting choice: the stored one, else the automatic one.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetchPdfTemplates(token, source.style, source.documentType)
      .then((r) => {
        if (cancelled) return;
        setTemplates(r.templates);
        setAuto(r.default);
        setTemplate(stored ?? r.default);
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : "Could not load the templates."));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, token]);

  // Build the PDF: wait for the choice to settle, and cancel the request still in flight.
  useEffect(() => {
    if (!open || !template) return;
    const controller: AbortController = new AbortController();
    setLoading(true);
    setError(null);
    const timer = setTimeout(() => {
      const request: Promise<Blob> =
        source.kind === "saved"
          ? apiFetchBlob(`/api/documents/${source.id}/preview-pdf`, { token, method: "POST", body: { template }, signal: controller.signal })
          : apiFetchBlob("/api/generate/pdf", {
              token,
              method: "POST",
              body: { markdown: source.markdown, filename: title, style: source.style, document_type: source.documentType, template },
              signal: controller.signal,
            });
      request
        .then((b) => !controller.signal.aborted && setBlob(b))
        .catch((e: unknown) => {
          if (controller.signal.aborted) return;
          setError(e instanceof Error ? e.message : "Could not build the preview.");
          setLoading(false);
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, template, token, retry]);

  // Draw the pages. pdf.js is loaded only now, so the rest of the app does not carry it.
  useEffect(() => {
    if (!blob || !pageBox.current) return;
    let cancelled = false;
    const box: HTMLDivElement = pageBox.current;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.js", import.meta.url).toString();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;
        if (cancelled) return;
        const width: number = Math.max(240, box.clientWidth);
        const ratio: number = window.devicePixelRatio || 1;
        const canvases: HTMLCanvasElement[] = [];
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (width / base.width) * ratio });
          const canvas: HTMLCanvasElement = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = `${width}px`;
          canvas.style.height = `${Math.floor((viewport.height / ratio))}px`;
          canvas.className = "mx-auto mb-3 block rounded-control border border-line bg-white shadow-sm";
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", `Page ${n} of ${doc.numPages}`);
          await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
          if (cancelled) return;
          canvases.push(canvas);
        }
        box.replaceChildren(...canvases);
        setPages(doc.numPages);
        setLoading(false);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? `Could not show the preview. ${e.message}` : "Could not show the preview.");
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob]);

  const download = (): void => {
    if (blob) saveBlob(blob, `${title.replace(/[^\w\s-]/g, "").trim() || "document"}.pdf`);
  };

  const keep = async (): Promise<void> => {
    if (source.kind !== "saved") return;
    setKeeping(true);
    try {
      const value: string | null = template === auto ? null : template;
      await setPdfTemplate(token, source.id, value);
      onTemplateKept?.(value);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your choice.");
    } finally {
      setKeeping(false);
    }
  };

  const chosenStored: string = stored ?? auto;

  return (
    <Dialog open={open} title="PDF preview" onClose={onClose} wide>
      <div className="grid gap-5 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
        <fieldset className="space-y-1">
          <legend className="mb-2 text-xs font-medium text-ink-2">Look</legend>
          {templates.map((t) => (
            <label
              key={t.id}
              className={`flex cursor-pointer gap-2.5 rounded-control border px-3 py-2 text-sm transition-colors ${
                template === t.id ? "border-line-strong bg-sunken" : "border-transparent hover:bg-ink/5"
              }`}
            >
              <input type="radio" name="pdf-template" className="mt-1" checked={template === t.id} onChange={() => setTemplate(t.id)} />
              <span>
                <span className="block font-medium text-ink">
                  {t.name}
                  {t.id === auto && <span className="ml-1.5 text-xs font-normal text-ink-3">suggested</span>}
                </span>
                <span className="block text-xs leading-5 text-ink-3">{t.description}</span>
              </span>
            </label>
          ))}
          {source.kind === "saved" && template && template !== chosenStored && (
            <button type="button" className="btn-quiet mt-2 w-full" onClick={() => void keep()} disabled={keeping}>
              {keeping ? "Saving" : "Use this look for downloads"}
            </button>
          )}
        </fieldset>
        <div className="min-w-0">
          {error && (
            <Banner
              tone="danger"
              action={
                <button type="button" className="btn-quiet" onClick={() => setRetry((n) => n + 1)}>
                  Retry
                </button>
              }
            >
              {error}
            </Banner>
          )}
          <div className="relative mt-2 max-h-[60vh] min-h-[16rem] overflow-y-auto rounded-control bg-sunken p-3" aria-busy={loading}>
            {loading && (
              <div role="status" className="absolute inset-x-0 top-3 z-10 flex justify-center">
                <span className="flex items-center gap-2 rounded-control border border-line bg-paper px-3 py-1.5 text-xs text-ink-2">
                  <Loader2 className="icon animate-spin" /> Building the preview
                </span>
              </div>
            )}
            <div ref={pageBox} className={loading ? "opacity-40" : ""} />
          </div>
          <p className="mt-2 text-xs text-ink-3" aria-live="polite">
            {pages > 0 && !loading ? `${pages} page${pages === 1 ? "" : "s"}. This is what the download will contain.` : " "}
          </p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-quiet" onClick={onClose}>
          Close
        </button>
        <button type="button" className="btn-primary px-4 py-2" onClick={download} disabled={!blob || loading}>
          <Download className="icon" strokeWidth={1.5} />
          Download PDF
        </button>
      </div>
    </Dialog>
  );
}
