/**
 * utils/format.ts
 * ---------------
 * Display formatting shared by every page, so sizes and dates read the same everywhere.
 */

/** 3355443 → "3.2 MB", 25 * 1024 * 1024 → "25 MB", 512 → "512 B". */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;

  const units: string[] = ["KB", "MB", "GB", "TB"];
  let value: number = bytes;
  let unit: number = -1;
  do {
    value /= 1024;
    unit += 1;
  } while (value >= 1024 && unit < units.length - 1);

  const text: string = value >= 10 ? String(Math.round(value)) : String(Number(value.toFixed(1)));
  return `${text} ${units[unit]}`;
}

const dateFormat: Intl.DateTimeFormat = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
});

/** An ISO timestamp as a short local date ("30 Nov 2026"); "" if it is not a date. */
export function formatDate(iso: string): string {
  const date: Date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
}

const utcDayFormat: Intl.DateTimeFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/**
 * "2026-11-29" or a full ISO timestamp as "Nov 29", read as a UTC day. Usage is bucketed by UTC
 * day and the monthly quota resets at 00:00 UTC, so these dates must not shift with the viewer's
 * time zone. "" if it is not a date.
 */
export function formatUtcDay(value: string): string {
  const date: Date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : utcDayFormat.format(date);
}
