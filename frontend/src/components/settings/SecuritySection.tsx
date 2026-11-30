"use client";

import { useState } from "react";

import SettingsCard, { FormStatus } from "@/components/settings/SettingsCard";
import { supabase } from "@/utils/supabase";

const MIN_LENGTH = 8;

export default function SecuritySection() {
  const [password, setPassword] = useState<string>("");
  const [confirm, setConfirm] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [otherBusy, setOtherBusy] = useState<boolean>(false);
  const [otherError, setOtherError] = useState<string | null>(null);
  const [otherMessage, setOtherMessage] = useState<string | null>(null);

  const changePassword = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (password.length < MIN_LENGTH) {
      setError(`Use at least ${MIN_LENGTH} characters.`);
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    const { error: authError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (authError) {
      setError(authError.message);
      return;
    }
    setPassword("");
    setConfirm("");
    setMessage("Password updated.");
  };

  const signOutElsewhere = async (): Promise<void> => {
    setOtherBusy(true);
    setOtherError(null);
    setOtherMessage(null);
    const { error: authError } = await supabase.auth.signOut({ scope: "others" });
    setOtherBusy(false);
    if (authError) setOtherError(authError.message);
    else setOtherMessage("Signed out of every other device.");
  };

  return (
    <SettingsCard id="security" title="Security">
      <form onSubmit={changePassword} className="space-y-4">
        <div>
          <label htmlFor="new-password" className="label">
            New password
          </label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            className="field max-w-sm"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <p className="mt-1 text-xs text-ink-3">At least {MIN_LENGTH} characters.</p>
        </div>
        <div>
          <label htmlFor="confirm-password" className="label">
            Confirm new password
          </label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            className="field max-w-sm"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-primary" disabled={busy || !password || !confirm}>
            {busy ? "Updating" : "Change password"}
          </button>
          <FormStatus error={error} message={message} />
        </div>
      </form>

      <div className="mt-8 border-t border-line pt-6">
        <p className="text-sm leading-6 text-ink-2">
          Signed in on a device you no longer use? End those sessions. This one stays signed in.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" className="btn-quiet" onClick={signOutElsewhere} disabled={otherBusy}>
            {otherBusy ? "Signing out" : "Sign out of other devices"}
          </button>
          <FormStatus error={otherError} message={otherMessage} />
        </div>
      </div>
    </SettingsCard>
  );
}
