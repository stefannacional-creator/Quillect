const shortDateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

export function shortDate(value: string): string {
  return shortDateFormat.format(new Date(value));
}

export function relativeTime(value: string, now = Date.now()): string {
  const minutes = Math.max(1, Math.round((now - new Date(value).getTime()) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return shortDate(value);
}

export function parseTags(value: string): string[] {
  return value
    .split(",")
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean);
}
