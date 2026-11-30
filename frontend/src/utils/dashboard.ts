/**
 * utils/dashboard.ts
 * ------------------
 * Typed calls for GET /api/dashboard and GET /api/usage/history.
 */

import { apiFetch } from "@/utils/apiClient";
import type { DocumentSummary } from "@/utils/documents";

export interface Dashboard {
  plan: { id: string; name: string; status: string };
  tokens: { used: number; quota: number; cost_usd: number; resets_at: string };
  storage: {
    used_bytes: number;
    max_storage_bytes: number;
    document_count: number;
    max_documents: number;
  };
  documents_this_month: number;
  recent_documents: DocumentSummary[];
}

export interface UsagePoint {
  /** UTC day, "2026-11-29" */
  date: string;
  total_tokens: number;
  estimated_cost_usd: number;
  generations: number;
}

export type UsageRange = "30d" | "90d";

export function fetchDashboard(token: string, signal?: AbortSignal): Promise<Dashboard> {
  return apiFetch<Dashboard>("/api/dashboard", { token, signal });
}

export async function fetchUsageHistory(
  token: string,
  range: UsageRange,
  signal?: AbortSignal
): Promise<UsagePoint[]> {
  const data = await apiFetch<{ range: string; points: UsagePoint[] }>(
    `/api/usage/history?range=${range}`,
    { token, signal }
  );
  return data.points;
}
