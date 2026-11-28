import { describe, expect, it } from "vitest";

import { parseTags, relativeTime } from "@/lib/format";

describe("parseTags", () => {
  it("splits, trims, lowercases and drops empties", () => {
    expect(parseTags(" API, Notes ,, planning ")).toEqual(["api", "notes", "planning"]);
    expect(parseTags("")).toEqual([]);
  });
});

describe("relativeTime", () => {
  const now = new Date("2026-06-15T12:00:00Z").getTime();
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it("uses minutes, hours and days", () => {
    expect(relativeTime(ago(30 * 1000), now)).toBe("1m ago");
    expect(relativeTime(ago(5 * 60_000), now)).toBe("5m ago");
    expect(relativeTime(ago(3 * 3_600_000), now)).toBe("3h ago");
    expect(relativeTime(ago(2 * 86_400_000), now)).toBe("2d ago");
  });

  it("falls back to a date after a month", () => {
    expect(relativeTime(ago(60 * 86_400_000), now)).toMatch(/^[A-Z][a-z]{2} \d{1,2}$/);
  });
});
