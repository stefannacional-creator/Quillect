"use client";

import { useEffect, useRef, useState } from "react";

const DURATION_MS = 1000;

/**
 * A whole number that counts up to `value` when it scrolls into view. The real value is always
 * in the page for screen readers and for visitors without JavaScript; the counting digits are
 * decoration only.
 */
export default function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState<number>(value);

  useEffect(() => {
    const element: HTMLSpanElement | null = ref.current;
    if (!element) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (element.getBoundingClientRect().top < window.innerHeight * 0.92) return;

    setShown(0);
    let frame = 0;
    const observer: IntersectionObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        const started: number = performance.now();
        const tick = (now: number): void => {
          const progress: number = Math.min(1, (now - started) / DURATION_MS);
          setShown(Math.round(value * (1 - Math.pow(1 - progress, 3)))); // ease out
          if (progress < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.6 }
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return (
    <span ref={ref}>
      <span className="sr-only">{value}</span>
      <span aria-hidden>{shown}</span>
    </span>
  );
}
