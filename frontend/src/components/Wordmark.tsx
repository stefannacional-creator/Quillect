/**
 * The Quillect logo: the Q whose tail is a pen stroke, plus the name in the
 * serif face. The masters live in /brand; this is the same geometry inline so
 * it takes the page's ink colour. Uses the small-size cut of the mark.
 */
export function QuillectMark({ className = "h-6 w-6", tone = "dark" }: { className?: string; tone?: "dark" | "light" }) {
  return (
    <svg viewBox="7 -1 248 248" className={className} aria-hidden>
      {/* tail first, ring on top: only the stroke leaving the letter shows red */}
      <path
        className="fill-[#c2410c]" /* the logo keeps its own red, whatever the interface accent is */
        d="M146 158C176 174 208 192 246 200C210 236 164 232 130 190Z"
      />
      <path
        className={tone === "light" ? "fill-paper" : "fill-ink"}
        fillRule="evenodd"
        d="M112 16a96 96 0 1 0 0 192a96 96 0 1 0 0-192ZM112 56a56 56 0 1 1 0 112a56 56 0 1 1 0-112Z"
      />
    </svg>
  );
}

/** `tone="light"` is for dark backgrounds. */
export default function Wordmark({ className = "", tone = "dark" }: { className?: string; tone?: "dark" | "light" }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <QuillectMark tone={tone} />
      <span className={`font-serif text-xl font-medium tracking-tight ${tone === "light" ? "text-paper" : "text-ink"}`}>
        Quillect
      </span>
    </span>
  );
}
