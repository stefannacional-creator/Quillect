"use client";

import { createElement, useEffect, useRef, useState, type ElementType, type RefObject } from "react";

/**
 * Scroll reveal that can never leave content hidden.
 *
 * Everything is visible when the page is served (so search engines, link previews, printing and
 * visitors without JavaScript all get the full page). Once the browser is running, anything that
 * starts below the fold is hidden just before it scrolls into view and eased in as it arrives.
 * Anything already on screen is left alone, and nothing moves for visitors who ask for reduced
 * motion.
 *
 * Returns the ref to attach and whether the element is currently waiting to be revealed.
 */
export function useReveal<T extends Element>(): [RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [waiting, setWaiting] = useState<boolean>(false);

  useEffect(() => {
    const element: T | null = ref.current;
    if (!element) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (element.getBoundingClientRect().top < window.innerHeight * 0.92) return; // already in view

    setWaiting(true);
    const observer: IntersectionObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setWaiting(false);
        observer.disconnect();
      },
      { threshold: 0.12 }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, waiting];
}

interface RevealProps {
  as?: ElementType;
  /** Wait this long (ms) after arriving, to stagger neighbours. */
  delay?: number;
  className?: string;
  children: React.ReactNode;
}

/** Fades and lifts its children into place as they scroll into view. */
export default function Reveal({ as = "div", delay = 0, className = "", children }: RevealProps) {
  const [ref, waiting] = useReveal<HTMLElement>();
  return createElement(
    as,
    {
      ref,
      className: [
        className,
        // The transition only exists once revealing starts, so hiding itself is instant and unseen.
        waiting ? "translate-y-6 opacity-0" : "transition-[opacity,transform] duration-[800ms] ease-out",
      ].join(" "),
      style: { transitionDelay: waiting ? "0ms" : `${delay}ms` },
    },
    children
  );
}
