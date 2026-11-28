const NEXT_STORAGE_KEY = "quillect:auth-next";
const DEFAULT_PATH = "/dashboard";

const PARSE_BASE = "http://quillect.invalid";

/**
 * Only allow same-site relative paths, so `?next=` can't be used as an open
 * redirect. The value is parsed the way a browser would parse it: browsers drop
 * tabs and newlines and treat `\` as `/`, so string checks like
 * `startsWith("//")` are not enough (`/%09/evil.com` becomes `//evil.com`).
 */
export function safeNextPath(
  value: string | null | undefined,
  fallback = DEFAULT_PATH
): string {
  if (!value || !value.startsWith("/")) return fallback;

  let url: URL;
  try {
    url = new URL(value, PARSE_BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== PARSE_BASE) return fallback;
  if (/^\/(login|register|forgot-password|reset-password|auth)(\/|$)/.test(url.pathname)) {
    return fallback;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The `?next=` destination from the current URL (browser only). */
export function nextPathFromUrl(): string {
  return safeNextPath(new URLSearchParams(window.location.search).get("next"));
}

/**
 * OAuth and email links round-trip through Supabase, whose redirect allow-list
 * dislikes query strings, so the destination is parked in sessionStorage instead.
 */
export function rememberNextPath(path: string = nextPathFromUrl()) {
  try {
    window.sessionStorage.setItem(NEXT_STORAGE_KEY, path);
  } catch {
    // Storage can be unavailable (private mode); fall back to the dashboard.
  }
}

export function consumeNextPath(): string {
  try {
    const stored = window.sessionStorage.getItem(NEXT_STORAGE_KEY);
    window.sessionStorage.removeItem(NEXT_STORAGE_KEY);
    return safeNextPath(stored);
  } catch {
    return DEFAULT_PATH;
  }
}

interface AuthErrorLike {
  message: string;
  code?: string;
}

const FRIENDLY_MESSAGES: Record<string, string> = {
  invalid_credentials: "Incorrect email or password.",
  email_not_confirmed: "Confirm your email address before signing in.",
  user_already_exists: "An account with this email already exists. Try signing in.",
  email_exists: "An account with this email already exists. Try signing in.",
  weak_password:
    "That password is too weak. Use at least 8 characters with a mix of letters and numbers.",
  same_password: "Choose a password you haven't used before.",
  over_request_rate_limit: "Too many attempts. Wait a minute and try again.",
  over_email_send_rate_limit:
    "Too many emails requested. Wait a few minutes and try again.",
  signup_disabled: "Sign-ups are currently disabled.",
  user_banned: "This account has been suspended.",
};

export function friendlyAuthError(error: AuthErrorLike): string {
  if (error.code && FRIENDLY_MESSAGES[error.code]) {
    return FRIENDLY_MESSAGES[error.code];
  }
  if (/code verifier/i.test(error.message)) {
    return "This link has to be opened in the same browser where you started. Request a new one and try again.";
  }
  if (/expired|invalid/i.test(error.message) && /link|token|otp|code/i.test(error.message)) {
    return "This link is invalid or has expired. Request a new one and try again.";
  }
  return error.message;
}
