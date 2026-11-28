"use client";

import { useState } from "react";
import { Check, Copy, Download, FileDown, FileText } from "lucide-react";

import { useToast } from "@/components/providers/ToastProvider";
import MarkdownViewer from "@/components/inventory/MarkdownViewer";
import { Button, Skeleton } from "@/components/ui";
import { downloadAsPdf } from "@/lib/api";
import { downloadMarkdown } from "@/lib/download";

interface Props {
  document: string;
  generating: boolean;
  title?: string;
}

export default function DocumentPreview({ document, generating, title = "document" }: Props) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(document);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy to the clipboard.");
    }
  };

  const handleDownloadPdf = async () => {
    setPdfLoading(true);
    try {
      await downloadAsPdf(document, title);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not build the PDF.");
    } finally {
      setPdfLoading(false);
    }
  };

  if (!document && !generating) {
    return (
      <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border-strong bg-surface/60 px-6 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <FileText className="h-6 w-6" />
        </div>
        <div>
          <p className="font-serif text-lg font-semibold text-fg">Your document will appear here</p>
          <p className="mt-1 text-sm text-muted">Fill in the form and choose Generate document.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-[320px] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-card">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-3">
        <div className="flex min-w-0 items-center gap-2 text-sm font-medium text-fg">
          <FileText className="h-4 w-4 shrink-0 text-primary" />
          <span className="truncate">Preview</span>
          {generating && <span className="animate-pulse text-xs text-primary">Writing...</span>}
        </div>

        {document && (
          <div className="flex gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCopy}
              icon={copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
            >
              {copied ? "Copied" : "Copy"}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => downloadMarkdown(document, title)}
              icon={<FileDown className="h-3.5 w-3.5" />}
            >
              Markdown
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleDownloadPdf}
              loading={pdfLoading}
              icon={<Download className="h-3.5 w-3.5" />}
            >
              {pdfLoading ? "Building PDF..." : "PDF"}
            </Button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-7 sm:px-10">
        {generating && !document ? (
          <div className="space-y-3" aria-label="The agent is writing your document">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        ) : (
          <MarkdownViewer content={document} className="document-preview" />
        )}
      </div>
    </div>
  );
}
