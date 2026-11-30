import { Check } from "lucide-react";

/**
 * Small, static pictures of the real interface, used on the landing page. They copy the app's
 * own classes and wording; nothing here is interactive.
 */

const STEPS: { label: string; done: boolean }[] = [
  { label: "Outline planned", done: true },
  { label: "Executive summary", done: true },
  { label: "Results", done: true },
  { label: "Method", done: false },
];

/**
 * The agent's activity list. The last line is the one being written. Pass `delays` (ms, one per
 * line) to have the lines appear in turn on load; without it the list is simply there.
 */
export function ActivityMini({ title = true, delays }: { title?: boolean; delays?: number[] }) {
  return (
    <div aria-hidden>
      {title && <p className="text-xs font-medium text-ink-2">Activity</p>}
      <ol className={`space-y-2.5 ${title ? "mt-3" : ""}`}>
        {STEPS.map((step, index) => (
          <li
            key={step.label}
            className={`flex items-center gap-2.5 text-sm text-ink-2 ${delays ? "reveal" : ""}`}
            style={delays ? { ["--d" as string]: `${delays[index]}ms` } : undefined}
          >
            {step.done ? (
              <Check className="icon text-ok" strokeWidth={2} />
            ) : (
              <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                <span className="live-dot h-2 w-2 rounded-full bg-accent" />
              </span>
            )}
            <span className={step.done ? "" : "text-ink"}>{step.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
