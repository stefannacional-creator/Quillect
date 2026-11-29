"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Download, Copy, Check } from "lucide-react";
import LoadingState from "@/components/LoadingState";
import { downloadAsPdf } from "@/utils/api";

interface Props {
  document: string;
  generating: boolean;
  title?: string;
}

/** A sheet of paper on the desk. Every state renders inside the same sheet. */
function Sheet({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 overflow-y-auto bg-sunken p-6">
      <div className="mx-auto min-h-full max-w-[760px] rounded-control border border-line bg-paper px-6 py-8 sm:px-12 sm:py-12 lg:px-16 lg:py-16">
        {children}
      </div>
    </div>
  );
}

export default function DocumentPreview({ document, generating, title = "document" }: Props) {
  const [copied, setCopied] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(document);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadPdf = async () => {
    setPdfLoading(true);
    try {
      await downloadAsPdf(document, title);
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
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line px-5 py-3">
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
          <div className="flex shrink-0 gap-2">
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
    </div>
  );
}
