"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowLeft, Check, Copy, CopyPlus, Download, Eye, History, Pencil, Share2, SquarePen, Star, Trash2 } from "lucide-react";

import { useApp } from "@/components/AppContext";
import DocumentEditor from "@/components/editor/DocumentEditor";
import VersionPanel from "@/components/editor/VersionPanel";
import PdfPreview from "@/components/PdfPreview";
import SharePanel from "@/components/documents/SharePanel";
import TagEditor from "@/components/documents/TagEditor";
import Sheet from "@/components/Sheet";
import Banner from "@/components/ui/Banner";
import Dialog from "@/components/ui/Dialog";
import Skeleton from "@/components/ui/Skeleton";
import { ApiError } from "@/utils/apiClient";
import {
  deleteDocument,
  downloadDocument,
  duplicateDocument,
  updateDocument,
  getDocument,
  renameDocument,
  type DocumentDetail,
} from "@/utils/documents";
import { formatBytes, formatDate } from "@/utils/format";

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

export default function DocumentPage(): JSX.Element {
  const { token } = useApp();
  const router = useRouter();
  const { id } = useParams<{ id: string }>();

  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [error, setError] = useState<string>("");
  const [retry, setRetry] = useState<number>(0);

  const [copied, setCopied] = useState<boolean>(false);
  const [downloading, setDownloading] = useState<"md" | "pdf" | "docx" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [editing, setEditing] = useState<boolean>(false);
  const [draft, setDraft] = useState<string>("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const renameInput = useRef<HTMLInputElement>(null);

  const [editingText, setEditingText] = useState<boolean>(false);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [previewOpen, setPreviewOpen] = useState<boolean>(false);
  const [shareOpen, setShareOpen] = useState<boolean>(false);

  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const controller: AbortController = new AbortController();
    setStatus("loading");
    getDocument(token, id, controller.signal)
      .then((detail) => {
        setDoc(detail);
        setStatus("ready");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        // 404 (not yours or deleted) and 422 (not even a valid id) both mean "no such document"
        if (err instanceof ApiError && (err.status === 404 || err.status === 422)) {
          setStatus("missing");
        } else {
          setError(errorText(err));
          setStatus("error");
        }
      });
    return () => controller.abort();
  }, [token, id, retry]);

  useEffect(() => {
    if (editing) renameInput.current?.select();
  }, [editing]);

  const startRename = (): void => {
    if (!doc) return;
    setDraft(doc.title);
    setRenameError(null);
    setEditing(true);
  };

  const submitRename = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    if (!doc) return;
    const title: string = draft.trim();
    if (title.length < 1 || title.length > 200) {
      setRenameError("Use between 1 and 200 characters.");
      return;
    }
    if (title === doc.title) {
      setEditing(false);
      return;
    }
    // Show the new title at once; put the old one back if the request fails.
    const previous: string = doc.title;
    setDoc({ ...doc, title });
    setEditing(false);
    setRenameError(null);
    try {
      await renameDocument(token, doc.id, title);
    } catch (err) {
      setDoc((current) => (current ? { ...current, title: previous } : current));
      setActionError(`Could not rename the document. ${errorText(err)}`);
    }
  };

  const copy = async (): Promise<void> => {
    if (!doc) return;
    setActionError(null);
    try {
      await navigator.clipboard.writeText(doc.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Blocked by the browser (permission, or a page that is not served over https).
      setActionError("Could not copy to the clipboard. Select the text and copy it instead.");
    }
  };

  const download = async (format: "md" | "pdf" | "docx"): Promise<void> => {
    if (!doc) return;
    setDownloading(format);
    setActionError(null);
    try {
      await downloadDocument(token, doc, format);
    } catch (err) {
      setActionError(`Could not download the document. ${errorText(err)}`);
    } finally {
      setDownloading(null);
    }
  };

  const toggleFavorite = async (): Promise<void> => {
    if (!doc) return;
    const next: boolean = !doc.favorite;
    setDoc({ ...doc, favorite: next });
    try {
      await updateDocument(token, doc.id, { favorite: next });
    } catch (err) {
      setDoc((d) => (d ? { ...d, favorite: !next } : d));
      setActionError(`Could not change the favourite. ${errorText(err)}`);
    }
  };

  /** Throws on failure so the tag editor can show the server's reason next to the box. */
  const changeTags = async (tags: string[]): Promise<void> => {
    if (!doc) return;
    const saved = await updateDocument(token, doc.id, { tags });
    setDoc((d) => (d ? { ...d, tags: saved.tags } : d));
  };

  const duplicate = async (): Promise<void> => {
    if (!doc) return;
    setActionError(null);
    try {
      const copy = await duplicateDocument(token, doc.id);
      router.push(`/documents/${copy.id}`);
    } catch (err) {
      setActionError(`Could not duplicate the document. ${errorText(err)}`);
    }
  };

  const remove = async (): Promise<void> => {
    if (!doc) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteDocument(token, doc.id);
      router.replace("/documents");
    } catch (err) {
      setDeleteError(errorText(err));
      setDeleting(false);
    }
  };

  const back = (
    <Link href="/documents" className="inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink">
      <ArrowLeft className="icon" strokeWidth={1.5} />
      Documents
    </Link>
  );

  if (status === "loading") {
    return (
      <div className="mx-auto w-full max-w-[1100px] px-6 py-6" aria-busy>
        {back}
        <div className="card mt-4 overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <Skeleton className="h-6 w-1/3" />
          </div>
          <div className="space-y-3 bg-sunken p-6">
            <Skeleton className="h-4 w-2/3 bg-paper" />
            <Skeleton className="h-4 w-full bg-paper" />
            <Skeleton className="h-4 w-5/6 bg-paper" />
          </div>
        </div>
      </div>
    );
  }

  if (status === "missing") {
    return (
      <div className="mx-auto w-full max-w-[1100px] px-6 py-6">
        {back}
        <div className="card mt-4 px-5 py-12 text-center">
          <h1 className="font-serif text-2xl font-medium text-ink">Document not found</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-ink-2">
            It may have been deleted, or the link is wrong.
          </p>
          <Link href="/documents" className="btn-primary mt-6">
            Back to documents
          </Link>
        </div>
      </div>
    );
  }

  if (status === "error" || !doc) {
    return (
      <div className="mx-auto w-full max-w-[1100px] px-6 py-6">
        {back}
        <div className="mt-4">
          <Banner
            tone="danger"
            title="Could not load this document."
            action={
              <button type="button" className="btn-quiet" onClick={() => setRetry((n) => n + 1)}>
                Retry
              </button>
            }
          >
            {error}
          </Banner>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col gap-4 px-6 py-6">
      {back}

      <div className="card flex min-h-[28rem] flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          {editing ? (
            <form onSubmit={submitRename} className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <label htmlFor="document-title" className="sr-only">
                Document title
              </label>
              <input
                id="document-title"
                ref={renameInput}
                value={draft}
                maxLength={200}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setEditing(false);
                }}
                aria-invalid={renameError ? true : undefined}
                className="field min-w-0 flex-1"
              />
              <button type="submit" className="btn-primary px-3 py-2">
                Save
              </button>
              <button type="button" className="btn-quiet" onClick={() => setEditing(false)}>
                Cancel
              </button>
              {renameError && (
                <p role="alert" className="w-full text-xs text-danger">
                  {renameError}
                </p>
              )}
            </form>
          ) : (
            <div className="min-w-0">
              <h1 className="truncate font-serif text-xl font-medium tracking-tight text-ink">
                {doc.title}
              </h1>
              <p className="mt-0.5 text-xs text-ink-3">
                {[doc.document_type, formatDate(doc.updated_at ?? doc.created_at), `version ${doc.version}`, formatBytes(doc.file_size)].join(" · ")}
              </p>
            </div>
          )}

          {!editing && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary px-4 py-2" onClick={() => setEditingText(true)} disabled={editingText}>
                <SquarePen className="icon" strokeWidth={1.5} />
                Edit
              </button>
              <button type="button" className="btn-quiet" onClick={() => setHistoryOpen(true)}>
                <History className="icon" strokeWidth={1.5} />
                History
              </button>
              <button
                type="button"
                className="btn-quiet"
                aria-pressed={doc.favorite}
                onClick={() => void toggleFavorite()}
              >
                <Star className={`icon ${doc.favorite ? "fill-current text-warn" : ""}`} strokeWidth={1.5} />
                {doc.favorite ? "Favourite" : "Favourite?"}
              </button>
              <button type="button" className="btn-quiet" onClick={() => setShareOpen(true)}>
                <Share2 className="icon" strokeWidth={1.5} />
                Share
              </button>
              <button type="button" className="btn-quiet" onClick={() => void duplicate()}>
                <CopyPlus className="icon" strokeWidth={1.5} />
                Duplicate
              </button>
              <button type="button" className="btn-quiet" onClick={startRename}>
                <Pencil className="icon" strokeWidth={1.5} />
                Rename
              </button>
              <button type="button" className="btn-quiet" onClick={copy}>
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
              <button
                type="button"
                className="btn-quiet"
                onClick={() => download("md")}
                disabled={downloading !== null}
              >
                <Download className="icon" strokeWidth={1.5} />
                {downloading === "md" ? "Preparing" : "Markdown"}
              </button>
              <button
                type="button"
                className="btn-quiet"
                onClick={() => download("docx")}
                disabled={downloading !== null}
              >
                <Download className="icon" strokeWidth={1.5} />
                {downloading === "docx" ? "Building Word file" : "Word"}
              </button>
              <button type="button" className="btn-quiet" onClick={() => setPreviewOpen(true)}>
                <Eye className="icon" strokeWidth={1.5} />
                Preview PDF
              </button>
              <button
                type="button"
                className="btn-quiet"
                onClick={() => download("pdf")}
                disabled={downloading !== null}
              >
                <Download className="icon" strokeWidth={1.5} />
                {downloading === "pdf" ? "Building PDF" : "PDF"}
              </button>
              <button
                type="button"
                className="btn-quiet hover:border-danger/50 hover:text-danger"
                onClick={() => {
                  setDeleteError(null);
                  setConfirmDelete(true);
                }}
              >
                <Trash2 className="icon" strokeWidth={1.5} />
                Delete
              </button>
            </div>
          )}
        </div>

        {!editingText && (
          <div className="border-b border-line px-5 py-2.5">
            <TagEditor tags={doc.tags ?? []} onChange={changeTags} />
          </div>
        )}

        {actionError && (
          <div className="px-5 pt-3">
            <Banner tone="danger">{actionError}</Banner>
          </div>
        )}

        {editingText ? (
          <DocumentEditor
            doc={doc}
            token={token}
            onSaved={(updated) => setDoc(updated)}
            onExit={() => setEditingText(false)}
            onOpenHistory={() => setHistoryOpen(true)}
          />
        ) : (
          <Sheet>
            <article className="doc">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{doc.content}</ReactMarkdown>
            </article>
          </Sheet>
        )}
      </div>

      <SharePanel open={shareOpen} onClose={() => setShareOpen(false)} token={token} documentId={doc.id} />

      <PdfPreview
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        token={token}
        title={doc.title}
        source={{ kind: "saved", id: doc.id, storedTemplate: doc.pdf_template, style: doc.style, documentType: doc.document_type }}
        onTemplateKept={(t) => setDoc((d) => (d ? { ...d, pdf_template: t } : d))}
      />

      <VersionPanel
        open={historyOpen}
        token={token}
        doc={doc}
        onClose={() => setHistoryOpen(false)}
        onRestored={(updated) => setDoc(updated)}
      />

      <Dialog
        open={confirmDelete}
        title="Delete this document?"
        onClose={() => {
          if (!deleting) setConfirmDelete(false);
        }}
      >
        <p>“{doc.title}” will be deleted for good. This cannot be undone.</p>
        {deleteError && (
          <p role="alert" className="mt-3 text-danger">
            {deleteError}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            className="btn-quiet px-4 py-2 text-sm"
            onClick={() => setConfirmDelete(false)}
            disabled={deleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn bg-danger text-paper hover:bg-danger/90 disabled:opacity-50"
            onClick={remove}
            disabled={deleting}
          >
            {deleting ? "Deleting" : "Delete"}
          </button>
        </div>
      </Dialog>
    </div>
  );
}
