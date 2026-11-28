"use client";

import { Bot, ListOrdered, PackageCheck, PenLine } from "lucide-react";
import type { ReactNode } from "react";

import { Card, badgeStyles } from "@/components/ui";
import type { AgentEvent } from "@/lib/api";
import { cn } from "@/lib/cn";

interface Props {
  events: AgentEvent[];
  generating: boolean;
}

const toolStyles: Record<string, { icon: ReactNode; tone: "primary" | "success" | "accent" }> = {
  plan_document_outline: { icon: <ListOrdered className="h-3.5 w-3.5" />, tone: "primary" },
  write_section: { icon: <PenLine className="h-3.5 w-3.5" />, tone: "success" },
  finalize_document: { icon: <PackageCheck className="h-3.5 w-3.5" />, tone: "accent" },
};

function ToolBadge({ name }: { name: string }) {
  const style = toolStyles[name] ?? { icon: <Bot className="h-3.5 w-3.5" />, tone: "primary" as const };
  return (
    <span className={cn(badgeStyles(style.tone), "capitalize")}>
      {style.icon}
      {name.replace(/_/g, " ")}
    </span>
  );
}

function EventRow({ event }: { event: AgentEvent }) {
  if (event.type === "tool_call" && event.name) {
    const args = event.args as Record<string, unknown> | undefined;
    const subtitle =
      event.name === "write_section"
        ? ((args?.heading as string) ?? "")
        : event.name === "plan_document_outline"
          ? `${(args?.sections as unknown[])?.length ?? 0} sections`
          : "";

    return (
      <li className="flex items-center gap-2 py-2">
        <ToolBadge name={event.name} />
        {subtitle && <span className="truncate text-xs text-muted">{subtitle}</span>}
      </li>
    );
  }

  if (event.type === "outline_planned") {
    const sections = (event.sections as Array<{ id: string; heading: string }>) ?? [];
    return (
      <li className="py-2">
        <ol className="ml-2 space-y-0.5 border-l-2 border-border pl-3">
          {sections.map((section, index) => (
            <li key={section.id ?? index} className="text-xs text-muted">
              {index + 1}. {section.heading}
            </li>
          ))}
        </ol>
      </li>
    );
  }

  return null;
}

export default function AgentLog({ events, generating }: Props) {
  const visible = events.filter((e) => e.type === "tool_call" || e.type === "outline_planned");

  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center gap-2">
        <Bot className="h-4 w-4 text-primary" />
        <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">Agent activity</h2>
        {generating && (
          <span className="ml-auto flex items-center gap-1" aria-label="Working">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="pulse-dot h-1.5 w-1.5 rounded-full bg-primary"
                style={{ animationDelay: `${i * 0.18}s` }}
              />
            ))}
          </span>
        )}
      </div>

      <div className="max-h-72 overflow-y-auto" aria-live="polite">
        {visible.length === 0 ? (
          <p className="py-1 text-xs text-muted">Waiting for the agent to start...</p>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((event, index) => (
              <EventRow key={index} event={event} />
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
