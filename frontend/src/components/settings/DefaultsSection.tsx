"use client";

import { useState } from "react";

import SettingsCard, { FormStatus } from "@/components/settings/SettingsCard";
import { DOCUMENT_TYPES, STYLES } from "@/utils/documentOptions";
import { saveSettings, type Settings } from "@/utils/settings";

interface Props {
  token: string;
  settings: Settings;
  onSaved: (settings: Settings) => void;
}

const MAX_INSTRUCTIONS = 2000;

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

const capitalise = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export default function DefaultsSection({ token, settings, onSaved }: Props) {
  const [type, setType] = useState<string>(settings.default_document_type ?? "");
  const [style, setStyle] = useState<string>(settings.default_style ?? "");
  const [instructions, setInstructions] = useState<string>(settings.default_instructions ?? "");
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const dirty: boolean =
    type !== (settings.default_document_type ?? "") ||
    style !== (settings.default_style ?? "") ||
    instructions.trim() !== (settings.default_instructions ?? "");

  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setMessage(null);
  };

  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const result: Settings = await saveSettings(token, {
        default_document_type: type || null,
        default_style: style || null,
        default_instructions: instructions.trim() || null,
      });
      onSaved(result);
      setInstructions(result.default_instructions ?? "");
      setMessage("Saved");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsCard
      id="defaults"
      title="Defaults"
      description="New documents start with these choices. You can still change them each time."
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="default-type" className="label">
              Document type
            </label>
            <select
              id="default-type"
              className="field"
              value={type}
              onChange={(event) => edit(setType)(event.target.value)}
            >
              <option value="">App default</option>
              {DOCUMENT_TYPES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="default-style" className="label">
              Writing style
            </label>
            <select
              id="default-style"
              className="field"
              value={style}
              onChange={(event) => edit(setStyle)(event.target.value)}
            >
              <option value="">App default</option>
              {STYLES.map((item) => (
                <option key={item} value={item}>
                  {capitalise(item)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="default-instructions" className="label">
            Extra instructions
          </label>
          <textarea
            id="default-instructions"
            className="field min-h-24 resize-y"
            value={instructions}
            maxLength={MAX_INSTRUCTIONS}
            placeholder="For example: use British spelling and keep paragraphs short"
            onChange={(event) => edit(setInstructions)(event.target.value)}
          />
          <p className="mt-1 text-right text-xs tabular-nums text-ink-3">
            {instructions.length.toLocaleString()} / {MAX_INSTRUCTIONS.toLocaleString()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-primary" disabled={!dirty || saving}>
            {saving ? "Saving" : "Save"}
          </button>
          <FormStatus error={error} message={message} />
        </div>
      </form>
    </SettingsCard>
  );
}
