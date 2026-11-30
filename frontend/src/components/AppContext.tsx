"use client";

import { createContext, useContext } from "react";
import type { UsageSummary } from "@/types/auth.types";

/** What every signed-in page needs. Provided once by the (app) layout. */
export interface AppContextValue {
  /** Supabase access token for API calls. */
  token: string;
  email: string;
  /** This month's token use; null until the first fetch finishes. */
  usage: UsageSummary | null;
  /** Re-fetch usage, e.g. after a generation. */
  refreshUsage: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider = AppContext.Provider;

export function useApp(): AppContextValue {
  const value: AppContextValue | null = useContext(AppContext);
  if (!value) throw new Error("useApp() must be used inside the signed-in app layout.");
  return value;
}
