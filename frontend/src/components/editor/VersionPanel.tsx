"use client";

import { useEffect, useState } from "react";

import DiffView from "@/components/editor/DiffView";
import Banner from "@/components/ui/Banner";
import Dialog from "@/components/ui/Dialog";
import {
  getVersion,
  listVersions,
  restoreVersion,
  type DocumentDetail,
  type VersionDetail,
  type VersionInfo,
} from "@/utils/documents";
import { formatBytes, formatDate } from "@/utils/format";

const SOURCE: Record<VersionInfo["source"], string> = {
  generated: "Generated",
  edit: "Edited",
  ai_rewrite: "AI rewrite",
  restore: "Restored",
};

interface Props {
  open: boolean;
  token: string;
  doc: DocumentDetail;
  onClose: () => void;
  /** Called with the document after a restore, so the page can show it. */
  onRestored: (doc: DocumentDetail) => void;
}

export default function VersionPanel({ open, token, doc, onClose, onRestored }: Props) {
  const [versions, setVersions] = useState<VersionInfo[] | null>(null);
  const [chosen, setChosen] = useState<VersionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setVersions(null);
    setChosen(null);
    setError(null);
    setNotice(null);
    setConfirming(false);
    listVersions(token, doc.id)
      .then(setVersions)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load the history."));
    // Not keyed on doc.version: a restore changes it, and the notice shown after it must stay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, token, doc.id]);

  const choose = async (version: number): Promise<void> => {
    setError(null);
    setConfirming(false);
    try {
      setChosen(await getVersion(token, doc.id, version));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load that version.");
    }
  };

  const restore = async (): Promise<void> => {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      const updated: DocumentDetail = await restoreVersion(token, doc.id, chosen.version, doc.version);
      onRestored(updated);
      setNotice(`Version ${chosen.version} is now the current text. The version it replaced is still in this list.`);
      setChosen(null);
      setConfirming(false);
      setVersions(await listVersions(token, doc.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not restore that version.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} title="Version history" onClose={onClose} wide>
      {error && <div className="mb-3"><Banner tone="danger">{error}</Banner></div>}
      {notice && <div className="mb-3"><Banner>{notice}</Banner></div>}
      {!versions && !error && <p>Loading</p>}
      {versions && (
        <div className="grid gap-5 md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
          <ul className="space-y-1" aria-label="Versions">
            {versions.map((v) => (
              <li key={v.version}>
                <button
                  type="button"
                  onClick={() => void choose(v.version)}
                  aria-current={chosen?.version === v.version ? "true" : undefined}
                  className={`w-full rounded-control border px-3 py-2 text-left text-sm transition-colors ${
                    chosen?.version === v.version ? "border-line-strong bg-sunken" : "border-transparent hover:bg-ink/5"
                  }`}
                >
                  <span className="flex items-baseline justify-between gap-2 text-ink">
                    <span className="font-medium">Version {v.version}</span>
                    {v.current && <span className="text-xs text-ok">Current</span>}
                  </span>
                  <span className="block text-xs text-ink-3">
                    {SOURCE[v.source]} · {v.created_at ? formatDate(v.created_at) : ""} · {formatBytes(v.size)}
                  </span>
                  {v.note && <span className="mt-0.5 block truncate text-xs text-ink-2">{v.note}</span>}
                </button>
              </li>
            ))}
          </ul>
          <div className="min-w-0">
            {!chosen && <p className="text-ink-3">Choose a version to compare it with the current text.</p>}
            {chosen && (
              <div className="space-y-3">
                <h3 className="font-medium text-ink">
                  Version {chosen.version}
                  {chosen.current ? " (current)" : ""}
                </h3>
                {chosen.current ? (
                  <p className="text-ink-3">This is the text you are reading now.</p>
                ) : (
                  <>
                    <p className="text-xs text-ink-3">Changes needed to get from this version to the current text:</p>
                    <DiffView before={chosen.content} after={doc.content} />
                    {confirming ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="w-full text-sm">
                          Make version {chosen.version} the current text? The present text is kept as a version.
                        </p>
                        <button type="button" className="btn-primary px-4 py-2" onClick={() => void restore()} disabled={busy}>
                          {busy ? "Restoring" : "Restore"}
                        </button>
                        <button type="button" className="btn-quiet" onClick={() => setConfirming(false)} disabled={busy}>
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button type="button" className="btn-quiet" onClick={() => setConfirming(true)}>
                        Restore this version
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      <div className="mt-6 flex justify-end">
        <button type="button" className="btn-quiet" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
