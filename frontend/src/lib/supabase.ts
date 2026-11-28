"use client";

import { createClient } from "@supabase/supabase-js";

const configuredSupabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
const configuredSupabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

const supabaseUrl = configuredSupabaseUrl || "http://localhost:54321";
const supabaseAnonKey = configuredSupabaseAnonKey || "missing-anon-key";

export function getSupabaseConfigError() {
  const missing: string[] = [];

  if (
    !configuredSupabaseUrl ||
    configuredSupabaseUrl === "https://your-project.supabase.co"
  ) {
    missing.push("NEXT_PUBLIC_SUPABASE_URL");
  }
  if (
    !configuredSupabaseAnonKey ||
    configuredSupabaseAnonKey === "your-anon-key-here"
  ) {
    missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }

  if (missing.length) {
    return `Supabase is not configured. Set ${missing.join(
      " and "
    )} in frontend/.env.local, then restart the frontend dev server.`;
  }

  if (!/^https?:\/\//i.test(configuredSupabaseUrl)) {
    return "NEXT_PUBLIC_SUPABASE_URL must start with http:// or https://.";
  }

  return null;
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    flowType: "pkce",
    detectSessionInUrl: false,
    persistSession: true,
    autoRefreshToken: true,
  },
});
