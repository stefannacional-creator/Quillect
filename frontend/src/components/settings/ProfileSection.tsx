"use client";

import { useState } from "react";

import SettingsCard, { FormStatus } from "@/components/settings/SettingsCard";
import { saveSettings, type Settings } from "@/utils/settings";
import { supabase } from "@/utils/supabase";

interface Props {
  token: string;
  email: string;
  settings: Settings;
  onSaved: (settings: Settings) => void;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

export default function ProfileSection({ token, email, settings, onSaved }: Props) {
  const saved: string = settings.display_name ?? "";
  const [name, setName] = useState<string>(saved);
  const [saving, setSaving] = useState<boolean>(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameMessage, setNameMessage] = useState<string | null>(null);

  const [changing, setChanging] = useState<boolean>(false);
  const [newEmail, setNewEmail] = useState<string>("");
  const [emailBusy, setEmailBusy] = useState<boolean>(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailMessage, setEmailMessage] = useState<string | null>(null);

  const dirty: boolean = name.trim() !== saved;

  const saveName = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setSaving(true);
    setNameError(null);
    setNameMessage(null);
    try {
      const result: Settings = await saveSettings(token, { display_name: name.trim() || null });
      onSaved(result);
      setName(result.display_name ?? "");
      setNameMessage("Saved");
    } catch (err) {
      setNameError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const changeEmail = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setEmailBusy(true);
    setEmailError(null);
    setEmailMessage(null);
    const { error } = await supabase.auth.updateUser({ email: newEmail.trim() });
    setEmailBusy(false);
    if (error) {
      setEmailError(error.message);
      return;
    }
    setEmailMessage(
      "Check your inbox to confirm the change. You may need to confirm from both your current and your new address."
    );
    setChanging(false);
    setNewEmail("");
  };

  return (
    <SettingsCard id="profile" title="Profile">
      <form onSubmit={saveName} className="space-y-3">
        <div>
          <label htmlFor="display-name" className="label">
            Display name
          </label>
          <input
            id="display-name"
            className="field max-w-sm"
            value={name}
            maxLength={80}
            autoComplete="name"
            onChange={(event) => {
              setName(event.target.value);
              setNameMessage(null);
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-primary" disabled={!dirty || saving}>
            {saving ? "Saving" : "Save"}
          </button>
          <FormStatus error={nameError} message={nameMessage} />
        </div>
      </form>

      <div className="mt-8 border-t border-line pt-6">
        <p className="label">Email</p>
        <p className="text-sm text-ink">{email}</p>

        {changing ? (
          <form onSubmit={changeEmail} className="mt-4 space-y-3">
            <div>
              <label htmlFor="new-email" className="label">
                New email address
              </label>
              <input
                id="new-email"
                type="email"
                required
                autoComplete="email"
                className="field max-w-sm"
                value={newEmail}
                onChange={(event) => setNewEmail(event.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className="btn-primary" disabled={emailBusy || !newEmail.trim()}>
                {emailBusy ? "Sending" : "Send confirmation"}
              </button>
              <button
                type="button"
                className="btn-quiet"
                onClick={() => {
                  setChanging(false);
                  setEmailError(null);
                }}
              >
                Cancel
              </button>
              <FormStatus error={emailError} />
            </div>
          </form>
        ) : (
          <div className="mt-3 space-y-3">
            <button
              type="button"
              className="btn-quiet"
              onClick={() => {
                setChanging(true);
                setEmailMessage(null);
              }}
            >
              Change email
            </button>
            <FormStatus message={emailMessage} />
          </div>
        )}
      </div>
    </SettingsCard>
  );
}
