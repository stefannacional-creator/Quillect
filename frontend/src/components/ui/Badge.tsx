import type { HTMLAttributes } from "react";

import { cn } from "@/lib/cn";
import type { DocumentStatus } from "@/lib/types";

export type BadgeTone = "neutral" | "primary" | "accent" | "success" | "danger";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-surface-2 text-muted",
  primary: "bg-primary-soft text-primary",
  accent: "bg-accent-soft text-accent",
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
};

export function badgeStyles(tone: BadgeTone = "neutral", className?: string) {
  return cn(
    "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium",
    tones[tone],
    className
  );
}

export default function Badge({
  tone,
  className,
  ...rest
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return <span className={badgeStyles(tone, className)} {...rest} />;
}

const statusTone: Record<DocumentStatus, BadgeTone> = {
  draft: "accent",
  published: "success",
  archived: "neutral",
};

const statusLabel: Record<DocumentStatus, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};

export function StatusBadge({ status }: { status: DocumentStatus }) {
  return <Badge tone={statusTone[status]}>{statusLabel[status]}</Badge>;
}
