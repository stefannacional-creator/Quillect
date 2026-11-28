"use client";

import { rememberNextPath } from "@/lib/auth-utils";
import { getSupabaseConfigError, supabase } from "@/lib/supabase";

const OAUTH_CALLBACK_PATH = "/auth/callback";

function normalizeSiteUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const withProtocol = trimmed.startsWith("http")
    ? trimmed
    : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, "");
}

function getSiteUrl() {
  const configuredSiteUrl = normalizeSiteUrl(
    process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_VERCEL_URL || ""
  );

  if (typeof window !== "undefined") {
    const currentOrigin = normalizeSiteUrl(window.location.origin);
    if (!configuredSiteUrl) {
      return currentOrigin;
    }

    const currentUrl = new URL(currentOrigin);
    const configuredUrl = new URL(configuredSiteUrl);
    const bothLocal =
      ["localhost", "127.0.0.1"].includes(currentUrl.hostname) &&
      ["localhost", "127.0.0.1"].includes(configuredUrl.hostname);

    if (bothLocal) {
      return currentOrigin;
    }
  }

  if (configuredSiteUrl) {
    return configuredSiteUrl;
  }

  return "http://localhost:3000";
}

export function getOAuthCallbackUrl() {
  return `${getSiteUrl()}${OAUTH_CALLBACK_PATH}`;
}

export async function signInWithGoogle(): Promise<{ error: Error | null }> {
  const configError = getSupabaseConfigError();
  if (configError) {
    return { error: new Error(configError) };
  }

  rememberNextPath();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: getOAuthCallbackUrl(),
      skipBrowserRedirect: true,
    },
  });

  if (error) {
    return { error };
  }

  if (!data.url) {
    return { error: new Error("Google did not return a redirect URL.") };
  }

  window.location.assign(data.url);
  return { error: null };
}

/**
 * Finishes any sign-in that returns through /auth/callback: Google OAuth,
 * email confirmation and password recovery. Resolves with the link type
 * (`"recovery"` for password reset links, otherwise `null`).
 */
export async function completeOAuthSignIn(): Promise<{
  redirectType: string | null;
}> {
  const configError = getSupabaseConfigError();
  if (configError) {
    throw new Error(configError);
  }

  const url = new URL(window.location.href);
  const hashParams = new URLSearchParams(window.location.hash.slice(1));
  const errorDescription =
    url.searchParams.get("error_description") ||
    hashParams.get("error_description") ||
    url.searchParams.get("error") ||
    hashParams.get("error");

  if (errorDescription) {
    throw new Error(errorDescription);
  }

  let redirectType: string | null = null;
  const code = url.searchParams.get("code");
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    // auth-js returns this at runtime, but its declared type omits it.
    redirectType =
      (data as { redirectType?: string | null }).redirectType ?? null;
  } else {
    const accessToken = hashParams.get("access_token");
    const refreshToken = hashParams.get("refresh_token");

    if (accessToken && refreshToken) {
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) throw error;
    }
  }

  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error) throw error;
  if (!session) {
    throw new Error("No active sign-in was found. Please try signing in again.");
  }

  window.history.replaceState({}, document.title, OAUTH_CALLBACK_PATH);
  return { redirectType };
}
