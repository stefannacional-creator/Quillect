/**
 * utils/settings.ts
 * -----------------
 * Typed calls for /api/settings and /api/account.
 */

import { apiFetch, apiFetchBlob, saveBlob } from "@/utils/apiClient";

export interface Settings {
  display_name: string | null;
  default_document_type: string | null;
  default_style: string | null;
  default_instructions: string | null;
}

export function fetchSettings(token: string, signal?: AbortSignal): Promise<Settings> {
  return apiFetch<Settings>("/api/settings", { token, signal });
}

/** Send only the fields to change. null clears a field; a field left out keeps its value. */
export function saveSettings(token: string, changes: Partial<Settings>): Promise<Settings> {
  return apiFetch<Settings>("/api/settings", { token, method: "PUT", body: changes });
}

/** Download everything we hold about the user as a zip. */
export async function exportData(token: string): Promise<void> {
  const blob: Blob = await apiFetchBlob("/api/account/export", { token });
  saveBlob(blob, "quillect-export.zip");
}

/** Delete the account. The backend also requires a recent sign-in ("reauth_required"). */
export function deleteAccount(token: string, confirmEmail: string): Promise<void> {
  return apiFetch<void>("/api/account", {
    token,
    method: "DELETE",
    body: { confirm_email: confirmEmail },
  });
}
