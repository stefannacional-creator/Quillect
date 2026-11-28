/** A safe file name from a document title. */
export function fileNameFor(title: string, fallback = "document"): string {
  const cleaned = title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-");
  return cleaned.slice(0, 80) || fallback;
}

export function downloadMarkdown(content: string, title: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileNameFor(title)}.md`;
  link.click();
  URL.revokeObjectURL(url);
}
