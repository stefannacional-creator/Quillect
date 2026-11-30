"use client";

import { useState } from "react";
import { Download } from "lucide-react";

import SettingsCard, { FormStatus } from "@/components/settings/SettingsCard";
import { exportData } from "@/utils/settings";

export default function DataSection({ token }: { token: string }) {
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const download = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await exportData(token);
      setMessage("Your export has been downloaded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download your data.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsCard
      id="data"
      title="Your data"
      description="A zip with your profile, settings, usage history and every saved document as a Markdown file."
    >
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-quiet" onClick={download} disabled={busy}>
          <Download className="icon" strokeWidth={1.5} />
          {busy ? "Preparing" : "Download my data"}
        </button>
        <FormStatus error={error} message={message} />
      </div>
    </SettingsCard>
  );
}
