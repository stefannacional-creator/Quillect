"use client";

import { useState } from "react";

import MarkdownViewer from "@/components/inventory/MarkdownViewer";
import { Card, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";

type Pane = "write" | "preview";

/** Markdown editor with a live preview: side by side on wide screens, tabs on narrow ones. */
export default function DocumentEditor({
  content,
  onChange,
}: {
  content: string;
  onChange: (value: string) => void;
}) {
  const [pane, setPane] = useState<Pane>("write");

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Editor view" className="flex gap-1 lg:hidden">
        {(["write", "preview"] as const).map((name) => (
          <button
            key={name}
            role="tab"
            type="button"
            aria-selected={pane === name}
            onClick={() => setPane(name)}
            className={cn(
              "rounded-lg px-4 py-1.5 text-sm font-medium capitalize transition-colors",
              pane === name ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-2"
            )}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Textarea
          aria-label="Markdown content"
          value={content}
          onChange={(event) => onChange(event.target.value)}
          spellCheck
          className={cn(
            "min-h-[65vh] resize-none font-mono leading-6",
            pane === "preview" && "hidden lg:block"
          )}
        />
        <Card
          className={cn("min-h-[65vh] overflow-y-auto p-6 sm:p-8", pane === "write" && "hidden lg:block")}
        >
          <MarkdownViewer content={content} />
        </Card>
      </div>
    </div>
  );
}
