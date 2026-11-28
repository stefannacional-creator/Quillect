"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Copy,
  Download,
  FileDown,
  Pencil,
  Save,
  X,
} from "lucide-react";

import DocumentEditor from "@/components/inventory/DocumentEditor";
import MarkdownViewer from "@/components/inventory/MarkdownViewer";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Alert,
  Button,
  Card,
  Input,
  Select,
  Skeleton,
  StatusBadge,
  badgeStyles,
} from "@/components/ui";
import { deleteDocument, downloadAsPdf, getDocument, updateDocument } from "@/lib/api";
import { cn } from "@/lib/cn";
import { downloadMarkdown } from "@/lib/download";
import { parseTags } from "@/lib/format";
import { rememberDoc } from "@/lib/recent-docs";
import type { DocumentRecord, DocumentStatus } from "@/lib/types";

const AUTOSAVE_MS = 2000;

type SaveState = "saved" | "dirty" | "saving" | "failed";

export default function DocumentDetailPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const editMode = searchParams.get("edit") === "true";
  const id = params.id;

  const [document, setDocument] = useState<DocumentRecord | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState("");
  const [status, setStatus] = useState<DocumentStatus>("draft");
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  const dirty = saveState === "dirty" || saveState === "failed";

  const fill = useCallback((record: DocumentRecord) => {
    setDocument(record);
    setTitle(record.title);
    setContent(record.content);
    setTags((record.tags || []).join(", "));
    setStatus(record.status);
    setSaveState("saved");
  }, []);

  useEffect(() => {
    setLoadError(null);
    getDocument(id)
      .then((record) => {
        fill(record);
        rememberDoc(record);
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Could not load document."));
  }, [id, fill]);

  const save = useCallback(async () => {
    if (!document) return;
    setSaveState("saving");
    try {
      const updated = await updateDocument(document.id, {
        title,
        content,
        tags: parseTags(tags),
        status,
      });
      setDocument(updated);
      setSaveState("saved");
      rememberDoc(updated);
    } catch (err) {
      setSaveState("failed");
      toast.error(err instanceof Error ? err.message : "Could not save document.");
    }
  }, [document, title, content, tags, status, toast]);

  // Autosave a couple of seconds after the last edit.
  useEffect(() => {
    if (!editMode || saveState !== "dirty") return;
    const timeout = window.setTimeout(() => void save(), AUTOSAVE_MS);
    return () => window.clearTimeout(timeout);
  }, [editMode, saveState, save]);

  // Warn before the tab is closed or reloaded with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const edit = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setSaveState("dirty");
  };

  const discard = async () => {
    if (!document) return;
    if (dirty) {
      const ok = await confirm({
        title: "Discard your changes?",
        description: "Edits that haven't been saved will be lost.",
        confirmLabel: "Discard",
        tone: "danger",
      });
      if (!ok) return;
    }
    fill(document);
    router.replace(`/inventory/${document.id}`);
  };

  const archive = async () => {
    if (!document) return;
    const ok = await confirm({
      title: "Archive this document?",
      description: "It moves to Archived. You can restore it any time.",
      confirmLabel: "Archive",
    });
    if (!ok) return;
    try {
      await deleteDocument(document.id);
      toast.success("Document archived.");
      router.push("/inventory");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not archive document.");
    }
  };

  const restore = async () => {
    if (!document) return;
    try {
      fill(await updateDocument(document.id, { status: "draft" }));
      toast.success("Document restored as a draft.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not restore document.");
    }
  };

  const copyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(document?.content ?? "");
      toast.success("Markdown copied.");
    } catch {
      toast.error("Could not copy to the clipboard.");
    }
  };

  const exportPdf = async () => {
    if (!document) return;
    setPdfLoading(true);
    try {
      await downloadAsPdf(document.content, document.title);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not build the PDF.");
    } finally {
      setPdfLoading(false);
    }
  };

  if (loadError && !document) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Alert tone="danger">{loadError}</Alert>
        <Link href="/inventory" className="text-sm font-medium text-primary hover:underline">
          Back to documents
        </Link>
      </div>
    );
  }

  if (!document) {
    return (
      <div className="mx-auto max-w-4xl space-y-4" aria-busy="true">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  const archived = document.status === "archived";
  const saveLabel = {
    saved: "All changes saved",
    dirty: "Unsaved changes",
    saving: "Saving...",
    failed: "Save failed. Your changes are still here.",
  }[saveState];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link
        href="/inventory"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="h-4 w-4" />
        Documents
      </Link>

      <Card className="space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            {editMode ? (
              <Input
                aria-label="Title"
                value={title}
                onChange={(event) => edit(setTitle)(event.target.value)}
                className="h-12 font-serif text-2xl font-semibold"
              />
            ) : (
              <h1 className="font-serif text-3xl font-semibold tracking-tight text-fg">
                {document.title}
              </h1>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {editMode ? (
                <>
                  <div className="w-40">
                    <Select
                      aria-label="Status"
                      value={status}
                      onChange={(event) => edit(setStatus)(event.target.value as DocumentStatus)}
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="archived">Archived</option>
                    </Select>
                  </div>
                  <div className="min-w-56 flex-1">
                    <Input
                      aria-label="Tags, comma-separated"
                      value={tags}
                      onChange={(event) => edit(setTags)(event.target.value)}
                      placeholder="Tags, comma-separated"
                    />
                  </div>
                </>
              ) : (
                <>
                  <StatusBadge status={document.status} />
                  {(document.tags || []).map((tag) => (
                    <Link
                      key={tag}
                      href={`/inventory?tag=${encodeURIComponent(tag)}`}
                      className={cn(badgeStyles("neutral"), "transition-colors hover:bg-primary-soft hover:text-primary")}
                    >
                      {tag}
                    </Link>
                  ))}
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {editMode ? (
              <>
                <Button
                  onClick={() => void save()}
                  loading={saveState === "saving"}
                  disabled={saveState === "saved"}
                  icon={<Save className="h-4 w-4" />}
                >
                  Save
                </Button>
                <Button variant="secondary" onClick={() => void discard()} icon={<X className="h-4 w-4" />}>
                  {dirty ? "Discard" : "Done"}
                </Button>
              </>
            ) : (
              <>
                {!archived && (
                  <Button
                    onClick={() => router.push(`/inventory/${document.id}?edit=true`)}
                    icon={<Pencil className="h-4 w-4" />}
                  >
                    Edit
                  </Button>
                )}
                <Button variant="secondary" size="icon" onClick={() => void copyMarkdown()} aria-label="Copy Markdown" title="Copy Markdown">
                  <Copy className="h-4 w-4" />
                </Button>
                <Button
                  variant="secondary"
                  size="icon"
                  onClick={() => downloadMarkdown(document.content, document.title)}
                  aria-label="Download Markdown"
                  title="Download Markdown"
                >
                  <FileDown className="h-4 w-4" />
                </Button>
                <Button
                  variant="secondary"
                  size="icon"
                  loading={pdfLoading}
                  onClick={() => void exportPdf()}
                  aria-label="Download PDF"
                  title="Download PDF"
                >
                  {!pdfLoading && <Download className="h-4 w-4" />}
                </Button>
                {archived ? (
                  <Button variant="secondary" onClick={() => void restore()} icon={<ArchiveRestore className="h-4 w-4" />}>
                    Restore
                  </Button>
                ) : (
                  <Button variant="ghost" onClick={() => void archive()} icon={<Archive className="h-4 w-4" />}>
                    Archive
                  </Button>
                )}
              </>
            )}
          </div>
        </div>

        {editMode && (
          <p
            role="status"
            className={cn("text-xs", saveState === "failed" ? "text-danger" : "text-muted")}
          >
            {saveLabel}
          </p>
        )}
      </Card>

      {editMode ? (
        <DocumentEditor content={content} onChange={edit(setContent)} />
      ) : (
        <Card className="p-6 sm:p-10">
          <MarkdownViewer content={document.content} />
        </Card>
      )}
    </div>
  );
}
