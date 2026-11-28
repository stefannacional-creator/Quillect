import Link from "next/link";

import { Panel, badgeStyles } from "@/components/ui";
import { cn } from "@/lib/cn";

export default function TagCloud({ tags }: { tags: Array<{ tag: string; count: number }> }) {
  return (
    <Panel title="Top tags">
      <div className="flex flex-wrap gap-2 p-5">
        {tags.map((tag) => (
          <Link
            key={tag.tag}
            href={`/inventory?tag=${encodeURIComponent(tag.tag)}`}
            className={cn(
              badgeStyles("neutral"),
              "px-2.5 py-1 text-sm transition-colors hover:bg-primary-soft hover:text-primary"
            )}
          >
            {tag.tag}
            <span className="text-subtle">{tag.count}</span>
          </Link>
        ))}
        {tags.length === 0 && (
          <p className="text-sm text-muted">Tags you add to documents will appear here.</p>
        )}
      </div>
    </Panel>
  );
}
