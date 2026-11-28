const KEY = "quillect:new-document-draft";

export interface GenerateDraft {
  title: string;
  document_type: string;
  topic: string;
  style: string;
  additional_instructions: string;
  tagsInput: string;
  status: "draft" | "published";
  url_reference?: string;
}

/** Keep what was typed if the page reloads or the tab is closed mid-way. */
export function loadGenerateDraft(): Partial<GenerateDraft> | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Partial<GenerateDraft>) : null;
  } catch {
    return null;
  }
}

export function saveGenerateDraft(draft: GenerateDraft) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Storage blocked or full: losing the draft is not worth an error.
  }
}

export function clearGenerateDraft() {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
