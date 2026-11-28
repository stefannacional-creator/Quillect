"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";

import { Button, Input, Select } from "@/components/ui";
import type { DocumentStatus } from "@/lib/types";

export interface DocumentFilters {
  search: string;
  status: string;
  tag: string;
}

const SEARCH_DEBOUNCE_MS = 300;

const statusLabels: Record<DocumentStatus, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};

export default function DocumentFilter({
  value,
  onChange,
}: {
  value: DocumentFilters;
  onChange: (value: DocumentFilters) => void;
}) {
  const [search, setSearch] = useState(value.search);

  // Follow the URL when it changes from outside (chips, back button, tag links).
  useEffect(() => {
    setSearch(value.search);
  }, [value.search]);

  // Only report a change the user actually typed, not the initial value.
  useEffect(() => {
    if (search === value.search) return;
    const timeout = window.setTimeout(() => onChange({ ...value, search }), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timeout);
  }, [search, value, onChange]);

  const active = [
    value.search && { key: "search" as const, label: `Title: ${value.search}` },
    value.status && {
      key: "status" as const,
      label: statusLabels[value.status as DocumentStatus] ?? value.status,
    },
    value.tag && { key: "tag" as const, label: `Tag: ${value.tag}` },
  ].filter(Boolean) as Array<{ key: keyof DocumentFilters; label: string }>;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-[1fr_180px_200px]">
        <Input
          type="search"
          aria-label="Search by title"
          icon={<Search />}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by title"
        />
        <Select
          aria-label="Filter by status"
          value={value.status}
          onChange={(event) => onChange({ ...value, status: event.target.value })}
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
        </Select>
        <Input
          aria-label="Filter by tag"
          value={value.tag}
          onChange={(event) => onChange({ ...value, tag: event.target.value })}
          placeholder="Tag"
        />
      </div>

      {active.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {active.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => onChange({ ...value, [chip.key]: "" })}
              aria-label={`Remove filter ${chip.label}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
            >
              {chip.label}
              <X className="h-3 w-3" />
            </button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange({ search: "", status: "", tag: "" })}
          >
            Clear all
          </Button>
        </div>
      )}
    </div>
  );
}
