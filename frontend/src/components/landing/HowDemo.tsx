"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, Pause, Play, RotateCcw } from "lucide-react";

import { Cta } from "@/components/landing/SessionProvider";
import {
  BRIEF,
  DURATION,
  SECTIONS,
  STEPS,
  STEP_START,
  STEP_END,
  TABLE,
  stateAt,
  type DemoState,
} from "@/components/landing/demoScript";

// Layout effects warn during server rendering, so fall back to a plain effect there.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const chip = "rounded-control border px-3 py-1 text-xs font-medium transition-colors duration-200";
const fieldBox = "rounded-control border border-line-strong px-3 py-2 text-sm text-ink";

function Caret({ on }: { on: boolean }) {
  return on ? <span aria-hidden className="ml-px inline-block h-4 w-px translate-y-0.5 bg-ink" /> : null;
}

function BriefPane({ s }: { s: DemoState }) {
  const busy: boolean = s.generating;
  return (
    <div className="p-5">
      <p className="text-xs font-medium text-ink-2">Title</p>
      <div className={`mt-2 min-h-[2.375rem] ${fieldBox}`}>
        {BRIEF.title.slice(0, s.titleLength)}
        <Caret on={s.titleTyping} />
      </div>
      <p className="mt-4 text-xs font-medium text-ink-2">Document type</p>
      <div className={`mt-2 flex min-h-[2.375rem] items-center justify-between ${fieldBox}`}>
        <span className={s.typeChosen ? "" : "text-ink-3"}>{s.typeChosen ? BRIEF.type : "Choose a type"}</span>
        <ChevronDown className="icon text-ink-3" strokeWidth={1.5} />
      </div>
      <p className="mt-4 text-xs font-medium text-ink-2">Writing style</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <span className={`${chip} ${s.styleChosen ? "border-ink bg-ink text-paper" : "border-line-strong text-ink-2"}`}>
          Professional
        </span>
        <span className={`${chip} border-line-strong text-ink-2`}>Academic</span>
        <span className={`${chip} border-line-strong text-ink-2`}>Technical</span>
      </div>
      <p className="mt-4 text-xs font-medium text-ink-2">What should it cover</p>
      <div className={`mt-2 min-h-[5.5rem] ${fieldBox} leading-6`}>
        {BRIEF.topic.slice(0, s.topicLength)}
        <Caret on={s.topicTyping} />
      </div>
      <div
        className={`mt-5 flex items-center justify-center rounded-control px-4 py-2.5 text-sm font-medium transition-[transform,opacity,background-color] duration-200 ${
          s.ready || busy || s.done ? "bg-ink text-paper" : "bg-ink/20 text-paper"
        } ${s.pressed ? "scale-[0.97]" : ""} ${busy ? "opacity-70" : ""}`}
      >
        {busy ? "Generating" : "Generate document"}
      </div>
    </div>
  );
}

function Line({ state, label }: { state: "done" | "active" | "idle"; label: string }) {
  return (
    <li className="flex items-center gap-2.5 text-sm text-ink-2">
      {state === "done" ? (
        <Check className="icon text-ok" strokeWidth={2} />
      ) : (
        <span className="flex h-4 w-4 shrink-0 items-center justify-center">
          <span className={`h-2 w-2 rounded-full ${state === "active" ? "live-dot bg-accent" : "bg-line-strong"}`} />
        </span>
      )}
      <span className={state === "active" ? "text-ink" : ""}>{label}</span>
    </li>
  );
}

function ActivityPane({ s }: { s: DemoState }) {
  const started: boolean = s.generating || s.done;
  return (
    <div className="p-5">
      <p className="text-xs font-medium text-ink-2">Activity</p>
      {!started ? (
        <p className="mt-3 text-sm leading-6 text-ink-3">Steps appear here once you press Generate.</p>
      ) : (
        <ol className="mt-3 space-y-2.5">
          <Line state={s.planned ? "done" : "active"} label={s.planned ? "Outline planned" : "Planning the outline"} />
          {s.planning && (
            <li className="ml-[1.625rem] space-y-1 text-xs text-ink-3">
              {SECTIONS.slice(0, s.outlineShown).map((section) => (
                <p key={section.heading}>{section.heading}</p>
              ))}
            </li>
          )}
          {SECTIONS.map((section, i) =>
            s.sections[i].headingShown ? (
              <Line key={section.heading} state={s.sections[i].done ? "done" : "active"} label={section.heading} />
            ) : null
          )}
        </ol>
      )}
    </div>
  );
}

function SheetPane({ s, scroller }: { s: DemoState; scroller: React.RefObject<HTMLDivElement> }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <span className="truncate text-sm font-medium text-ink">{BRIEF.title}</span>
        <span className={`flex shrink-0 gap-2 transition-opacity duration-300 ${s.done ? "opacity-100" : "opacity-40"}`}>
          <span className="rounded-control border border-line-strong px-2.5 py-1 text-xs text-ink-2">Copy</span>
          <span className="rounded-control border border-line-strong px-2.5 py-1 text-xs text-ink-2">PDF</span>
        </span>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto bg-sunken p-4">
        {!s.sheetTitle ? (
          <p className="px-1 py-2 text-sm text-ink-3">Your document appears here.</p>
        ) : (
          <article className="rounded-control border border-line bg-paper p-5 sm:p-6">
            <h4 className="font-serif text-2xl font-medium leading-tight text-ink">{BRIEF.title}</h4>
            {SECTIONS.map((section, i) => {
              const st = s.sections[i];
              if (!st.headingShown) return null;
              return (
                <div key={section.heading} className="mt-5">
                  <h5 className="text-base font-medium text-ink">{section.heading}</h5>
                  <p className="mt-1.5 min-h-[1.75rem] text-sm leading-7 text-ink-2">
                    {section.text.slice(0, st.textLength)}
                    <Caret on={st.active && st.textLength < section.text.length} />
                  </p>
                  {section.table && st.textLength >= section.text.length && (
                    <table className="mt-3 w-full border-collapse text-sm">
                      <thead>
                        <tr>
                          {TABLE.head.map((cell, c) => (
                            <th
                              key={cell}
                              className={`border-b border-line-strong py-1.5 text-xs font-medium text-ink-2 ${c ? "text-right" : "text-left"}`}
                            >
                              {cell}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {TABLE.rows.slice(0, st.tableRows).map((row) => (
                          <tr key={row[0]}>
                            {row.map((cell, c) => (
                              <td key={cell} className={`border-b border-line py-1.5 text-ink ${c ? "text-right tabular-nums" : ""}`}>
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })}
          </article>
        )}
      </div>
      <p
        className={`flex items-center gap-2 border-t border-line px-4 py-3 text-xs text-ink-2 transition-opacity duration-300 ${
          s.done ? "opacity-100" : "opacity-0"
        }`}
      >
        <Check className="icon text-ok" strokeWidth={2} />
        Saved to Documents
      </p>
    </div>
  );
}

export default function HowDemo() {
  const [elapsed, setElapsed] = useState<number>(DURATION); // served as the finished document
  const [playing, setPlaying] = useState<boolean>(false);
  const [reduced, setReduced] = useState<boolean>(false);
  const [started, setStarted] = useState<boolean>(false);
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const clock = useRef<number>(DURATION);
  const autoplayed = useRef<boolean>(false);

  const seek = useCallback((ms: number): void => {
    clock.current = ms;
    setElapsed(ms);
  }, []);

  // Once the browser is running, start from the beginning and wait to be seen.
  useIsoLayoutEffect(() => {
    const noMotion: boolean = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduced(noMotion);
    if (noMotion) return;
    seek(0);

    const node: HTMLDivElement | null = root.current;
    if (!node) return;
    const observer: IntersectionObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || autoplayed.current) return;
        autoplayed.current = true;
        setStarted(true);
        setPlaying(true);
        observer.disconnect();
      },
      { threshold: 0.35 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [seek]);

  // The clock. A long frame (a background tab, a stall) advances at most 100 ms.
  useEffect(() => {
    if (!playing) return;
    let last: number = performance.now();
    let frame: number = requestAnimationFrame(function tick(now: number) {
      const next: number = Math.min(DURATION, clock.current + Math.min(100, now - last));
      last = now;
      clock.current = next;
      setElapsed(next);
      if (next >= DURATION) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const s: DemoState = stateAt(elapsed);

  // Follow the writing down the page, then return to the top of the finished document.
  const writing: boolean = s.step === 3;
  useEffect(() => {
    const box: HTMLDivElement | null = scroller.current;
    if (!box) return;
    if (writing) box.scrollTop = box.scrollHeight;
    else if (s.done) box.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }, [writing, s.done, s.sections, reduced]);

  const jump = (n: number): void => {
    setStarted(true);
    autoplayed.current = true;
    if (reduced) {
      seek(STEP_END[n] - 1);
      setPlaying(false);
      return;
    }
    seek(STEP_START[n]);
    setPlaying(true);
  };

  const toggle = (): void => {
    setStarted(true);
    autoplayed.current = true;
    if (elapsed >= DURATION) {
      seek(0);
      setPlaying(true);
    } else {
      setPlaying(!playing);
    }
  };

  const finished: boolean = elapsed >= DURATION && !playing;
  const show = (steps: number[]): string => (steps.includes(s.step) ? "block" : "hidden lg:block");

  return (
    <div ref={root} role="group" aria-label="Interactive demo: how Quillect writes a document" className="mt-14">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
        <ol className="min-w-0 space-y-2">
          {STEPS.map((step) => {
            const current: boolean = s.step === step.n;
            const past: boolean = s.step > step.n;
            return (
              <li key={step.n}>
                <button
                  type="button"
                  onClick={() => jump(step.n)}
                  aria-current={current ? "step" : undefined}
                  className={`group relative block w-full rounded-card border px-4 py-4 text-left transition-colors duration-300 ${
                    current ? "border-line-strong bg-paper" : "border-transparent hover:bg-sunken"
                  }`}
                >
                  <span className="flex items-baseline gap-3">
                    <span className={`font-serif text-lg ${current ? "text-ink" : "text-ink-2"}`}>
                      {String(step.n).padStart(2, "0")}
                    </span>
                    <span className={`text-lg font-medium ${current ? "text-ink" : "text-ink-2"}`}>{step.title}</span>
                  </span>
                  <span className="mt-2 block pl-9 text-base leading-7 text-ink-2">{step.text}</span>
                  <span aria-hidden className="absolute inset-x-4 bottom-0 h-px bg-line">
                    <span
                      className="block h-px origin-left bg-ink"
                      style={{ transform: `scaleX(${past ? 1 : current ? s.progress : 0})` }}
                    />
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="min-w-0">
          <div
            aria-hidden
            className="card relative h-[32rem] overflow-hidden lg:h-[42rem] lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:grid-rows-[auto_1fr]"
          >
            <div className={`${show([1])} h-full overflow-hidden lg:border-r lg:border-line`}>
              <BriefPane s={s} />
            </div>
            <div className={`${show([3, 4])} row-span-2 h-full min-h-0`}>
              <SheetPane s={s} scroller={scroller} />
            </div>
            <div className={`${show([2])} h-full overflow-hidden border-t-0 lg:border-r lg:border-t lg:border-line`}>
              <ActivityPane s={s} />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p className="text-sm text-ink-2">A sample brief, played back. Not a live run.</p>
            {!reduced && (
              <button type="button" onClick={toggle} className="btn-quiet px-4 py-2 text-sm">
                {finished ? (
                  <>
                    <RotateCcw className="icon" strokeWidth={1.5} />
                    Replay
                  </>
                ) : playing ? (
                  <>
                    <Pause className="icon" strokeWidth={1.5} />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="icon" strokeWidth={1.5} />
                    Play
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-12 flex justify-center">
        <Cta className="btn-primary px-6 py-3 text-base">Try it with your own brief</Cta>
      </div>

      <p className="sr-only" aria-live="polite">
        {started ? `Step ${s.step} of ${STEPS.length}: ${STEPS[s.step - 1].title}` : ""}
      </p>
    </div>
  );
}
