import { lineDiff, withContext } from "@/components/editor/lineDiff";

/** Added lines have a plus and a tint, removed lines a minus and a strike-through: colour is never the only signal. */
export default function DiffView({ before, after }: { before: string; after: string }) {
  const lines = lineDiff(before, after);
  if (lines === null) {
    return <p className="text-sm text-ink-3">These versions are too large to compare line by line.</p>;
  }
  if (lines.every((l) => l.type === "same")) {
    return <p className="text-sm text-ink-3">No differences.</p>;
  }
  return (
    <div className="max-h-72 overflow-auto rounded-control border border-line bg-paper font-mono text-xs leading-5">
      {withContext(lines).map((line, index) =>
        line.type === "gap" ? (
          <p key={index} className="px-3 py-1 text-ink-3">
            … {line.count} unchanged line{line.count === 1 ? "" : "s"}
          </p>
        ) : (
          <p
            key={index}
            className={`whitespace-pre-wrap break-words px-3 ${
              line.type === "add" ? "bg-ok/10 text-ink" : line.type === "del" ? "bg-danger/10 text-ink-2 line-through" : "text-ink-3"
            }`}
          >
            <span aria-hidden className="mr-2 select-none">
              {line.type === "add" ? "+" : line.type === "del" ? "−" : " "}
            </span>
            <span className="sr-only">{line.type === "add" ? "Added: " : line.type === "del" ? "Removed: " : ""}</span>
            {line.text || " "}
          </p>
        )
      )}
    </div>
  );
}
