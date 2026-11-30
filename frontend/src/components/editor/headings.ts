export interface Heading {
  /** Position among all headings: the number the server uses to find the section. */
  index: number;
  level: number;
  text: string;
}

/** Headings outside fenced code. Must agree with split_sections in backend/services/markdown_sections.py. */
export function listHeadings(markdown: string): Heading[] {
  const out: Heading[] = [];
  let inFence = false;
  for (const line of markdown.split("\n")) {
    const plain: string = line.replace(/\r$/, "");
    if (/^\s*(```|~~~)/.test(plain)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match: RegExpMatchArray | null = plain.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (match) out.push({ index: out.length, level: match[1].length, text: match[2] });
  }
  return out;
}
