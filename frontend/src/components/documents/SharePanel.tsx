"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

import Banner from "@/components/ui/Banner";
import Dialog from "@/components/ui/Dialog";
import {
  createShare,
  listShares,
  revokeShare,
  type CreatedShare,
  type ShareInfo,
} from "@/utils/documents";
import { formatDate } from "@/utils/format";

interface Props {
  open: boolean;
  onClose: () => void;
  token: string;
  documentId: string;
}

const EXPIRY: { value: "7" | "30" | "never"; label: string }[] = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "never", label: "No expiry" },
];

/** Make, copy and withdraw read-only links to a document. */
export default function SharePanel({ open, onClose, token, documentId }: Props) {
  const [shares, setShares] = useState<ShareInfo[] | null>(null);
  const [expiry, setExpiry] = useState<"7" | "30" | "never">("7");
  const [created, setCreated] = useState<CreatedShare | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async (): Promise<void> => {
    try {
      setShares(await listShares(token, documentId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the links.");
    }
  };

  useEffect(() => {
    if (!open) return;
    setShares(null);
    setCreated(null);
    setCopied(false);
    setConfirming(null);
    setError(null);
    void load();
    // load only when the panel opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, documentId]);

  const make = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      setCreated(await createShare(token, documentId, expiry === "never" ? null : expiry === "7" ? 7 : 30));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not make the link.");
    } finally {
      setBusy(false);
    }
  };

  const address: string = created ? `${window.location.origin}${created.path}` : "";

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
    } catch {
      setError("Could not copy. Select the link and copy it by hand.");
    }
  };

  const revoke = async (id: string): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await revokeShare(token, documentId, id);
      setConfirming(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not revoke the link.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} title="Share this document" onClose={onClose} wide>
      <p>
        Anyone with a link can read the <strong className="font-medium text-ink">current version</strong> of this document, without signing in.
        They cannot edit it. Revoke a link to stop access at once. A link can end up in browser history and in server logs, so prefer a short expiry.
      </p>

      {error && (
        <div className="mt-3">
          <Banner tone="danger">{error}</Banner>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="share-expiry" className="label">
            Link expires after
          </label>
          <select id="share-expiry" className="field w-40" value={expiry} onChange={(e) => setExpiry(e.target.value as "7" | "30" | "never")}>
            {EXPIRY.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="btn-primary px-4 py-2.5" onClick={() => void make()} disabled={busy}>
          Create link
        </button>
      </div>

      {created && (
        <div className="mt-4 rounded-control border border-line-strong p-3">
          <p className="text-xs font-medium text-ink-2">Your new link. It is shown only now, so copy it before you close this.</p>
          <div className="mt-2 flex gap-2">
            <label htmlFor="share-url" className="sr-only">
              Share link
            </label>
            <input id="share-url" readOnly value={address} className="field text-xs" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn-quiet shrink-0" onClick={() => void copy()}>
              {copied ? (
                <>
                  <Check className="icon text-ok" strokeWidth={2} /> Copied
                </>
              ) : (
                <>
                  <Copy className="icon" strokeWidth={1.5} /> Copy
                </>
              )}
            </button>
          </div>
          <p className="sr-only" role="status">
            {copied ? "Link copied to the clipboard." : ""}
          </p>
        </div>
      )}

      <h3 className="mt-6 text-xs font-medium text-ink-2">Active links</h3>
      {!shares && <p className="mt-2">Loading</p>}
      {shares && shares.length === 0 && <p className="mt-2 text-ink-3">No active links. This document is private.</p>}
      {shares && shares.length > 0 && (
        <ul className="mt-2 divide-y divide-line rounded-control border border-line">
          {shares.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
              <span className="text-sm text-ink-2">
                Made {formatDate(s.created_at)}
                {s.expires_at ? `, expires ${formatDate(s.expires_at)}` : ", never expires"} · {s.views} view{s.views === 1 ? "" : "s"}
              </span>
              {confirming === s.id ? (
                <span className="flex items-center gap-2">
                  <span className="text-xs text-ink-2">Stop access now?</span>
                  <button type="button" className="btn-quiet px-3 py-1.5 text-xs" onClick={() => void revoke(s.id)} disabled={busy}>
                    Revoke
                  </button>
                  <button type="button" className="btn-quiet px-3 py-1.5 text-xs" onClick={() => setConfirming(null)} disabled={busy}>
                    Keep
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="btn-quiet px-3 py-1.5 text-xs hover:border-danger/50 hover:text-danger"
                  aria-label={`Revoke the link made ${formatDate(s.created_at)}`}
                  onClick={() => setConfirming(s.id)}
                >
                  Revoke
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 flex justify-end">
        <button type="button" className="btn-quiet" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
