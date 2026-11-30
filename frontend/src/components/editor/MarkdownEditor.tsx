"use client";

import { useRef } from "react";
import { Bold, Heading2, Italic, Link2, List, ListOrdered, Table } from "lucide-react";

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  id?: string;
}

type Wrap = { kind: "wrap"; before: string; after: string; placeholder: string };
type Prefix = { kind: "prefix"; prefix: string | ((line: number) => string) };
type Insert = { kind: "insert"; text: string };

const TABLE = "\n| Column | Column |\n|---|---|\n| Text | Text |\n";

const TOOLS: { label: string; Icon: typeof Bold; action: Wrap | Prefix | Insert }[] = [
  { label: "Bold", Icon: Bold, action: { kind: "wrap", before: "**", after: "**", placeholder: "bold text" } },
  { label: "Italic", Icon: Italic, action: { kind: "wrap", before: "*", after: "*", placeholder: "italic text" } },
  { label: "Heading", Icon: Heading2, action: { kind: "prefix", prefix: "## " } },
  { label: "Bulleted list", Icon: List, action: { kind: "prefix", prefix: "- " } },
  { label: "Numbered list", Icon: ListOrdered, action: { kind: "prefix", prefix: (n) => `${n + 1}. ` } },
  { label: "Link", Icon: Link2, action: { kind: "wrap", before: "[", after: "](https://)", placeholder: "link text" } },
  { label: "Table", Icon: Table, action: { kind: "insert", text: TABLE } },
];

/** Markdown source editor with a formatting toolbar. Ctrl or Cmd with B, I and S work in the text area. */
export default function MarkdownEditor({ value, onChange, onSave, id = "document-text" }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);

  const apply = (action: Wrap | Prefix | Insert): void => {
    const el: HTMLTextAreaElement | null = area.current;
    if (!el) return;
    const start: number = el.selectionStart;
    const end: number = el.selectionEnd;
    let next: string = value;
    let from: number = start;
    let to: number = end;

    if (action.kind === "wrap") {
      const selected: string = value.slice(start, end) || action.placeholder;
      next = value.slice(0, start) + action.before + selected + action.after + value.slice(end);
      from = start + action.before.length;
      to = from + selected.length;
    } else if (action.kind === "prefix") {
      const lineStart: number = value.lastIndexOf("\n", start - 1) + 1;
      const block: string = value.slice(lineStart, end);
      const prefixed: string = block
        .split("\n")
        .map((line, n) => (typeof action.prefix === "function" ? action.prefix(n) : action.prefix) + line)
        .join("\n");
      next = value.slice(0, lineStart) + prefixed + value.slice(end);
      from = lineStart;
      to = lineStart + prefixed.length;
    } else {
      next = value.slice(0, end) + action.text + value.slice(end);
      from = to = end + action.text.length;
    }

    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(from, to);
    });
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (!(event.ctrlKey || event.metaKey)) return;
    const key: string = event.key.toLowerCase();
    if (key === "s") {
      event.preventDefault();
      onSave();
    } else if (key === "b") {
      event.preventDefault();
      apply(TOOLS[0].action);
    } else if (key === "i") {
      event.preventDefault();
      apply(TOOLS[1].action);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div role="toolbar" aria-label="Formatting" className="flex shrink-0 flex-wrap gap-1 border-b border-line px-3 py-2">
        {TOOLS.map(({ label, Icon, action }) => (
          <button
            key={label}
            type="button"
            title={label}
            aria-label={label}
            onClick={() => apply(action)}
            className="flex h-10 w-10 items-center justify-center rounded-control text-ink-2 transition-colors hover:bg-ink/5 hover:text-ink"
          >
            <Icon className="icon" strokeWidth={1.5} />
          </button>
        ))}
      </div>
      <label htmlFor={id} className="sr-only">
        Document text (Markdown)
      </label>
      <textarea
        ref={area}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        spellCheck
        className="min-h-0 flex-1 resize-none bg-paper p-5 font-mono text-[13px] leading-6 text-ink focus:outline-none"
      />
    </div>
  );
}
