"use client";

import { useState } from "react";
import { X } from "lucide-react";

interface Props {
  tags: string[];
  onChange: (tags: string[]) => Promise<void> | void;
  disabled?: boolean;
}

const MAX_TAGS = 10;

/** Chips with a box to add more. Enter or a comma adds a tag; the server cleans and checks them. */
export default function TagEditor({ tags, onChange, disabled }: Props) {
  const [text, setText] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const apply = async (next: string[]): Promise<void> => {
    setError(null);
    try {
      await onChange(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not change the tags.");
    }
  };

  const add = async (raw: string): Promise<void> => {
    const entries: string[] = raw.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
    setText("");
    if (!entries.length) return;
    await apply(Array.from(new Set([...tags, ...entries])));
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-control border border-line-strong px-2 py-1 text-xs text-ink">
            {tag}
            <button
              type="button"
              aria-label={`Remove the tag ${tag}`}
              className="text-ink-3 hover:text-ink"
              disabled={disabled}
              onClick={() => void apply(tags.filter((t) => t !== tag))}
            >
              <X className="h-3 w-3" strokeWidth={2} />
            </button>
          </span>
        ))}
        {tags.length < MAX_TAGS ? (
          <>
            <label htmlFor="add-tag" className="sr-only">
              Add a tag
            </label>
            <input
              id="add-tag"
              value={text}
              disabled={disabled}
              maxLength={30}
              placeholder={tags.length ? "Add a tag" : "Add a tag to find this later"}
              className="field w-44 py-1 text-xs"
              onChange={(e) => (e.target.value.includes(",") ? void add(e.target.value) : setText(e.target.value))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void add(text);
                }
              }}
              onBlur={() => void add(text)}
            />
          </>
        ) : (
          <span className="text-xs text-ink-3">At most {MAX_TAGS} tags.</span>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
