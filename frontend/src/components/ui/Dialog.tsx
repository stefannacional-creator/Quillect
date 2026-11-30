"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  /** A larger panel that scrolls inside itself, for content such as a version history. */
  wide?: boolean;
  children: React.ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A modal dialog. Focus moves into it when it opens, Tab stays inside, Escape or a click on
 * the dim background closes it, and focus returns to whatever opened it.
 */
export default function Dialog({ open, title, onClose, wide = false, children }: Props) {
  const titleId: string = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // Keep the latest onClose without re-running the focus effect on every parent render.
  const onCloseRef = useRef<() => void>(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open || !panelRef.current) return;
    const panel: HTMLDivElement = panelRef.current;
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow: string = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    (panel.querySelector<HTMLElement>(FOCUSABLE) ?? panel).focus();

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items: HTMLElement[] = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first: HTMLElement = items[0];
      const last: HTMLElement = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      opener?.focus();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`card w-full p-6 focus:outline-none ${wide ? "max-h-[88vh] max-w-3xl overflow-y-auto" : "max-w-md"}`}
      >
        <h2 id={titleId} className="font-serif text-xl font-medium tracking-tight text-ink">
          {title}
        </h2>
        <div className="mt-3 text-sm leading-6 text-ink-2">{children}</div>
      </div>
    </div>,
    document.body
  );
}
