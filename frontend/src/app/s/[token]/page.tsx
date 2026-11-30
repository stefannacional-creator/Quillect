"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import Sheet from "@/components/Sheet";
import Skeleton from "@/components/ui/Skeleton";
import Wordmark from "@/components/Wordmark";
import { formatDate } from "@/utils/format";

interface Shared {
  title: string;
  content: string;
  updated_at: string | null;
}

/** A document shared by link. No sign-in, no editing, and the text is rendered as Markdown only (no raw HTML). */
export default function SharedDocumentPage(): JSX.Element {
  const { token } = useParams<{ token: string }>();
  const [doc, setDoc] = useState<Shared | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "busy" | "error">("loading");

  useEffect(() => {
    const controller: AbortController = new AbortController();
    fetch(`/api/public/shares/${encodeURIComponent(token)}`, { signal: controller.signal, cache: "no-store", referrerPolicy: "no-referrer" })
      .then(async (res) => {
        if (res.ok) {
          setDoc((await res.json()) as Shared);
          setState("ready");
        } else if (res.status === 429) {
          setState("busy");
        } else {
          setState("missing"); // unknown, revoked and expired links all look the same
        }
      })
      .catch(() => !controller.signal.aborted && setState("error"));
    return () => controller.abort();
  }, [token]);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[900px] flex-col px-6 py-6">
      <header className="flex items-center justify-between gap-4">
        <Wordmark />
        <p className="text-xs text-ink-3">Shared with you. Read only.</p>
      </header>

      {state === "loading" && (
        <div className="card mt-6 space-y-3 p-6" aria-busy>
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
      )}

      {state === "ready" && doc && (
        <div className="card mt-6 flex flex-1 flex-col overflow-hidden">
          <div className="border-b border-line px-5 py-3">
            <h1 className="truncate font-serif text-xl font-medium tracking-tight text-ink">{doc.title}</h1>
            {doc.updated_at && <p className="mt-0.5 text-xs text-ink-3">Last updated {formatDate(doc.updated_at)}</p>}
          </div>
          <Sheet>
            <article className="doc">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  a: ({ children, href }) => (
                    <a href={href} target="_blank" rel="noopener noreferrer nofollow">
                      {children}
                    </a>
                  ),
                }}
              >
                {doc.content}
              </ReactMarkdown>
            </article>
          </Sheet>
        </div>
      )}

      {(state === "missing" || state === "busy" || state === "error") && (
        <div className="card mt-6 px-5 py-12 text-center" role="alert">
          <h1 className="font-serif text-2xl font-medium text-ink">
            {state === "busy" ? "Too many requests" : state === "error" ? "Could not load this document" : "This link is not available"}
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-ink-2">
            {state === "busy"
              ? "Please wait a minute and try again."
              : state === "error"
                ? "Check your connection and reload the page."
                : "It may have expired or been withdrawn by its owner. Ask them for a new link."}
          </p>
        </div>
      )}

      <footer className="mt-6 text-center text-xs text-ink-3">
        Written with{" "}
        <Link href="/" className="underline underline-offset-2 hover:text-ink">
          Quillect
        </Link>
      </footer>
    </div>
  );
}
