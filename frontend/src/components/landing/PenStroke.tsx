"use client";

import { useReveal } from "@/components/landing/Reveal";

interface Props {
  className?: string;
  /** Wait this long (ms) before drawing. */
  delay?: number;
  /** Draw when scrolled into view instead of when the page loads. */
  onView?: boolean;
}

/**
 * The red pen stroke from the logo, drawn under a phrase as if with a pen. Decorative.
 * On load it draws by CSS alone; lower down the page it draws when it comes into view.
 * With reduced motion, or no JavaScript for the lower one, it is simply there.
 */
export default function PenStroke({ className = "", delay = 0, onView = false }: Props) {
  const [ref, waiting] = useReveal<SVGSVGElement>();
  const hidden: boolean = onView && waiting;

  return (
    <svg
      ref={ref}
      aria-hidden
      viewBox="0 0 240 14"
      preserveAspectRatio="none"
      className={`pointer-events-none absolute left-0 w-full text-accent ${onView ? "" : "draw-stroke"} ${className}`}
      style={{ ["--d" as string]: `${delay}ms` }}
    >
      <path
        d="M2 9 C 52 3, 118 12, 238 5"
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        style={
          onView
            ? {
                strokeDasharray: 1,
                strokeDashoffset: hidden ? 1 : 0,
                transition: hidden ? "none" : `stroke-dashoffset 900ms cubic-bezier(0.4, 0, 0.2, 1) ${delay}ms`,
              }
            : undefined
        }
      />
    </svg>
  );
}
