export interface DiffLine {
  type: "same" | "add" | "del";
  text: string;
}

/** Past this many lines on either side the comparison is skipped, so a huge document cannot freeze the tab. */
export const MAX_DIFF_LINES = 2000;

/** A line-by-line comparison (longest common subsequence). Returns null when too large to compare. */
export function lineDiff(before: string, after: string): DiffLine[] | null {
  const a: string[] = before.split("\n");
  const b: string[] = after.split("\n");
  if (a.length > MAX_DIFF_LINES || b.length > MAX_DIFF_LINES) return null;

  const rows: number = a.length + 1;
  const cols: number = b.length + 1;
  const table: Uint16Array = new Uint16Array(rows * cols);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * cols + j] =
        a[i] === b[j]
          ? table[(i + 1) * cols + j + 1] + 1
          : Math.max(table[(i + 1) * cols + j], table[i * cols + j + 1]);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ type: "same", text: a[i] });
      i++;
      j++;
    } else if (table[(i + 1) * cols + j] >= table[i * cols + j + 1]) {
      out.push({ type: "del", text: a[i++] });
    } else {
      out.push({ type: "add", text: b[j++] });
    }
  }
  while (i < a.length) out.push({ type: "del", text: a[i++] });
  while (j < b.length) out.push({ type: "add", text: b[j++] });
  return out;
}

/** Lines to show: changes with a little context, and "…" where unchanged text is hidden. */
export function withContext(lines: DiffLine[], context = 2): (DiffLine | { type: "gap"; count: number })[] {
  const keep: boolean[] = lines.map(() => false);
  lines.forEach((line, index) => {
    if (line.type === "same") return;
    for (let k = Math.max(0, index - context); k <= Math.min(lines.length - 1, index + context); k++) keep[k] = true;
  });
  const out: (DiffLine | { type: "gap"; count: number })[] = [];
  let hidden = 0;
  lines.forEach((line, index) => {
    if (keep[index]) {
      if (hidden) out.push({ type: "gap", count: hidden });
      hidden = 0;
      out.push(line);
    } else {
      hidden++;
    }
  });
  if (hidden) out.push({ type: "gap", count: hidden });
  return out;
}
