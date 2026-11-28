/**
 * utils/supabase.ts
 * -----------------
 * Singleton Supabase browser client.
 * Reads public env vars — safe to import in any client or server component.
 */

import { createClient, SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl: string = String(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""
);
const supabaseAnonKey: string = String(
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""
);

export const supabase: SupabaseClient = createClient(
  supabaseUrl,
  supabaseAnonKey
);
