/**
 * utils/supabase.ts
 * -----------------
 * Singleton Supabase browser client.
 * Reads public env vars — safe to import in any client or server component.
 */

import { createClient, SupabaseClient } from "@supabase/supabase-js";

const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const envKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

/** False when the deploy was built without the Supabase env vars. */
export const supabaseConfigured: boolean = Boolean(envUrl && envKey);

if (!supabaseConfigured) {
  console.warn(
    "NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are not set. " +
      "Sign-in will not work until they are set (Vercel: Project Settings > Environment Variables)."
  );
}

// createClient throws on an empty URL, which would crash `next build` while
// prerendering. The placeholders only keep the build alive; they never reach a
// real Supabase project.
export const supabase: SupabaseClient = createClient(
  envUrl || "http://localhost:54321",
  envKey || "missing-anon-key"
);
