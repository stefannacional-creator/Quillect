"use client";

import { ListOrdered, PenLine, PackageCheck, Circle } from "lucide-react";
import { type AgentEvent } from "@/utils/api";

interface Props {
  events: AgentEvent[];
  generating: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────────

const STEP_LABELS: Record<string, string> = {
  plan_document_outline: "Outline",
  write_section: "Section",
  finalize_document: "Finalize",
};

const STEP_ICONS: Record<string, React.ReactNode> = {
  plan_document_outline: <ListOrdered className="icon" strokeWidth={1.5} />,
  write_section: <PenLine className="icon" strokeWidth={1.5} />,
  finalize_document: <PackageCheck className="icon" strokeWidth={1.5} />,
};

function stepLabel(name: string): string {
  const known = STEP_LABELS[name];
  if (known) return known;
  const plain = name.replace(/_/g, " ");
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

// ── Event row ─────────────────────────────────────────────────────────────

function EventRow({ event }: { event: AgentEvent }) {
  if (event.type === "tool_call" && event.name) {
    const args = event.args as Record<string, unknown> | undefined;
    const subtitle =
      event.name === "write_section"
        ? (args?.heading as string) ?? ""
        : event.name === "plan_document_outline"
        ? `${(args?.sections as unknown[])?.length ?? 0} sections`
        : "";

    return (
      <div className="flex items-center gap-3 py-2 text-sm">
        <span className="text-ink-3">
          {STEP_ICONS[event.name] ?? <Circle className="icon" strokeWidth={1.5} />}
        </span>
        <span className="text-ink">{stepLabel(event.name)}</span>
        {subtitle && <span className="truncate text-ink-3">{subtitle}</span>}
      </div>
    );
  }

  if (event.type === "outline_planned") {
    const sections = event.sections as Array<{ id: string; heading: string }>;
    return (
      <ol className="ml-2 space-y-1 border-l border-line py-2 pl-4">
        {sections?.map((s, i) => (
          <li key={s.id ?? i} className="flex gap-3 text-xs text-ink-3">
            <span className="w-4 shrink-0 text-right tabular-nums">{i + 1}</span>
            <span className="truncate">{s.heading}</span>
          </li>
        ))}
      </ol>
    );
  }

  return null;
}

// ── Main component ─────────────────────────────────────────────────────────

export default function AgentLog({ events, generating }: Props) {
  const visible = events.filter(
    (e) => e.type === "tool_call" || e.type === "outline_planned"
  );

  return (
    <section className="card p-4" aria-label="Agent activity">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-medium text-ink">Activity</h3>
        {generating && (
          <span className="flex items-center gap-2 text-xs text-ink-3">
            <span className="live-dot h-2 w-2 rounded-full bg-accent" />
            Writing
          </span>
        )}
      </div>

      <div className="max-h-72 overflow-y-auto">
        {visible.length === 0 ? (
          <p className="py-2 text-sm text-ink-3">Waiting for the agent</p>
        ) : (
          <div className="divide-y divide-line">
            {visible.map((event, i) => (
              <EventRow key={i} event={event} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
