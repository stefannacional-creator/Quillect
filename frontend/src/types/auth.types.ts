/**
 * types/auth.types.ts
 * --------------------
 * Shared TypeScript interfaces for Supabase authentication state and UI modes.
 */

import type { Session, User } from "@supabase/supabase-js";

export interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
}

/** Controls whether the AuthForm renders sign-in or sign-up fields. */
export type AuthMode = "sign_in" | "sign_up";

/** Monthly token consumption returned by GET /api/usage/me. */
export interface UsageSummary {
  used: number;
  quota: number;
  cost_usd: number;
  plan?: { id: string; name: string };
}
