"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import SettingsCard from "@/components/settings/SettingsCard";
import Dialog from "@/components/ui/Dialog";
import { ApiError } from "@/utils/apiClient";
import { deleteAccount } from "@/utils/settings";
import { supabase } from "@/utils/supabase";

export default function DangerSection({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const [open, setOpen] = useState<boolean>(false);
  const [typed, setTyped] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const matches: boolean = typed.trim().toLowerCase() === email.toLowerCase();

  const close = (): void => {
    if (busy) return;
    setOpen(false);
    setTyped("");
    setError(null);
  };

  const remove = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount(token, typed.trim());
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.detail === "reauth_required") {
        // Signing out sends them to the sign-in page; the notice there says why.
        await supabase.auth.signOut();
        router.replace("/login?reauth=1");
        return;
      }
      setError(err instanceof Error ? err.message : "Could not delete the account.");
      return;
    }
    await supabase.auth.signOut();
    router.replace("/login?deleted=1");
  };

  return (
    <SettingsCard
      id="delete"
      title="Delete account"
      description="Permanently removes your account, your saved documents and your usage history."
      danger
    >
      <button
        type="button"
        className="btn-quiet hover:border-danger/50 hover:text-danger"
        onClick={() => setOpen(true)}
      >
        Delete my account
      </button>

      <Dialog open={open} title="Delete your account?" onClose={close}>
        <p>
          This deletes your account and everything in it: every saved document and your usage
          history. It cannot be undone. Download your data first if you want a copy.
        </p>
        <form
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (matches && !busy) void remove();
          }}
        >
          <label htmlFor="confirm-email" className="label">
            Type <span className="font-medium text-ink">{email}</span> to confirm
          </label>
          <input
            id="confirm-email"
            type="email"
            autoComplete="off"
            className="field"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          {error && (
            <p role="alert" className="mt-3 text-danger">
              {error}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" className="btn-quiet px-4 py-2 text-sm" onClick={close} disabled={busy}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn bg-danger text-paper hover:bg-danger/90 disabled:opacity-50"
              disabled={!matches || busy}
            >
              {busy ? "Deleting" : "Delete account"}
            </button>
          </div>
        </form>
      </Dialog>
    </SettingsCard>
  );
}
