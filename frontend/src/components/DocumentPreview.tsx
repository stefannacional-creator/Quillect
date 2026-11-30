"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Download, Copy, Check, Eye } from "lucide-react";
import LoadingState from "@/components/LoadingState";
import Sheet from "@/components/Sheet";
import PdfPreview from "@/components/PdfPreview";
import { useApp } from "@/components/AppContext";
import { downloadAsDocx, downloadAsPdf } from "@/utils/api";

interface Props {
  document: string;
  generating: boolean;
  title?: string;
  style?: string;
  documentType?: string;
}

export default function DocumentPreview({ document, generating, title = "document", style, documentType }: Props) {
  const [copied, setCopied] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [docxLoading, setDocxLoading] = useState(false);
  const { token } = useApp();

  const handleCopy = async () => {
    await navigator.clipboard.writeText(document);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadDocx = async () => {
    setDocxLoading(true);
    try {
      await downloadAsDocx(token, document, title, { style, documentType });
    } finally {
      setDocxLoading(false);
    }
  };

  const handleDownloadPdf = async () => {
    setPdfLoading(true);
    try {
      await downloadAsPdf(token, document, title, { style, documentType });
    } finally {
      setPdfLoading(false);
    }
  };

  // ── Empty state: a blank sheet that says what goes on it ─────────────────
  if (!document && !generating) {
    return (
      <div className="card flex h-full flex-col overflow-hidden">
        <Sheet>
          <p className="font-serif text-3xl font-medium text-ink-3">Untitled document</p>
          <p className="mt-4 max-w-md font-serif text-lg text-ink-3">
            Fill in the brief and choose Generate document. The outline, the sections and
            the finished text appear here.
          </p>
        </Sheet>
      </div>
    );
  }

  return (
    <div className="card flex h-full flex-col overflow-hidden">
      {/* ── Toolbar ──────────────────────────────────────────────────────── */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="truncate text-sm font-medium text-ink">{title}</span>
          {generating && (
            <span className="flex shrink-0 items-center gap-2 text-xs text-ink-3">
              <span className="live-dot h-2 w-2 rounded-full bg-accent" />
              Writing
            </span>
          )}
        </div>

        {document && (
          <div className="flex flex-wrap gap-2">
            <button onClick={handleCopy} className="btn-quiet">
              {copied ? (
                <>
                  <Check className="icon text-ok" strokeWidth={1.5} />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="icon" strokeWidth={1.5} />
                  Copy
                </>
              )}
            </button>
            <button onClick={handleDownloadDocx} disabled={docxLoading} className="btn-quiet">
              <Download className="icon" strokeWidth={1.5} />
              {docxLoading ? "Building Word file" : "Word"}
            </button>
            <button onClick={() => setPreviewOpen(true)} className="btn-quiet">
              <Eye className="icon" strokeWidth={1.5} />
              Preview PDF
            </button>
            <button onClick={handleDownloadPdf} disabled={pdfLoading} className="btn-quiet">
              <Download className="icon" strokeWidth={1.5} />
              {pdfLoading ? "Building PDF" : "Download PDF"}
            </button>
          </div>
        )}
      </div>

      {/* ── Content ──────────────────────────────────────────────────────── */}
      <Sheet>
        {generating && !document ? (
          <div className="flex h-40 items-center justify-center">
            <LoadingState message="The agent is writing your document" />
          </div>
        ) : (
          <article className="doc">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{document}</ReactMarkdown>
          </article>
        )}
      </Sheet>
      <PdfPreview
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        token={token}
        title={title}
        source={{ kind: "text", markdown: document, style: style ?? "professional", documentType: documentType ?? "" }}
      />
    </div>
  );
}
