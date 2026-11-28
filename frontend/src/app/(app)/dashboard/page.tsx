"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FilePlus } from "lucide-react";

import RecentDocuments from "@/components/dashboard/RecentDocuments";
import StatsCard from "@/components/dashboard/StatsCard";
import TagCloud from "@/components/dashboard/TagCloud";
import { displayNameOf } from "@/components/layout/nav";
import { Alert, PageHeader, Skeleton, buttonStyles } from "@/components/ui";
import { getDashboardStats } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { DashboardStats } from "@/lib/types";

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getDashboardStats()
      .then(setStats)
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Could not load dashboard.");
      });
  }, []);

  const loading = !stats && !error;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        eyebrow="Dashboard"
        title={`Welcome back, ${displayNameOf(user)}`}
        description="Here is where your documents stand."
        actions={
          <Link href="/inventory/new" className={buttonStyles()}>
            <FilePlus className="h-4 w-4" />
            New document
          </Link>
        }
      />

      {error && <Alert tone="danger">{error}</Alert>}

      <section aria-label="Totals" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-[108px]" />)
        ) : (
          <>
            <StatsCard label="Total" value={stats?.total_documents ?? 0} tone="neutral" />
            <StatsCard label="Drafts" value={stats?.by_status.draft ?? 0} tone="accent" />
            <StatsCard label="Published" value={stats?.by_status.published ?? 0} tone="success" />
            <StatsCard label="Archived" value={stats?.by_status.archived ?? 0} tone="primary" />
          </>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        {loading ? (
          <>
            <Skeleton className="h-72" />
            <Skeleton className="h-48" />
          </>
        ) : (
          <>
            <RecentDocuments documents={stats?.recent_documents ?? []} />
            <TagCloud tags={stats?.top_tags ?? []} />
          </>
        )}
      </div>
    </div>
  );
}
