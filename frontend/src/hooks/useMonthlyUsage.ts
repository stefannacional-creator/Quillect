"use client";

/**
 * hooks/useMonthlyUsage.ts
 * -------------------------
 * Fetches and refreshes the authenticated user's current-month token usage
 * from GET /api/usage/me. Exposes a `refresh()` method so the caller can
 * re-fetch after each generation completes.
 */

import { useCallback, useEffect, useState } from "react";
import { fetchMonthlyUsage } from "@/utils/api";
import type { UsageSummary } from "@/types/auth.types";

export interface UseMonthlyUsageResult {
  usage: UsageSummary | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

/** Fetch and track the authenticated user's monthly token consumption. */
export function useMonthlyUsage(token: string): UseMonthlyUsageResult {
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(true));

  const refresh = useCallback(async (): Promise<void> => {
    if (!token) return;
    setLoading(Boolean(true));
    try {
      const data: UsageSummary = await fetchMonthlyUsage(token);
      setUsage(data);
    } catch {
      // Silently ignore — quota pill simply won't render
    } finally {
      setLoading(Boolean(false));
    }
  }, [token]);

  useEffect((): void => {
    void refresh();
  }, [refresh]);

  return { usage, loading, refresh };
}
