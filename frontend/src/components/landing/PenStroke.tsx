/** The red pen stroke from the logo, drawn under a phrase. Decorative. */
export default function PenStroke({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 240 14"
      preserveAspectRatio="none"
      className={`pointer-events-none absolute left-0 w-full text-accent ${className}`}
    >
      <path
        d="M2 9 C 52 3, 118 12, 238 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
