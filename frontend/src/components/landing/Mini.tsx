import { Check, ChevronDown, Paperclip } from "lucide-react";

/**
 * Small, static pictures of the real interface, used on the landing page. They copy the app's
 * own classes and wording; nothing here is interactive.
 */

const chip = "rounded-control border px-3 py-1 text-xs font-medium";

export function BriefMini() {
  return (
    <div aria-hidden className="card p-5">
      <p className="text-xs font-medium text-ink-2">Title</p>
      <div className="mt-2 rounded-control border border-line-strong px-3 py-2 text-sm text-ink">
        Q3 performance analysis
      </div>
      <p className="mt-4 text-xs font-medium text-ink-2">Document type</p>
      <div className="mt-2 flex items-center justify-between rounded-control border border-line-strong px-3 py-2 text-sm text-ink">
        Business Report
        <ChevronDown className="icon text-ink-3" strokeWidth={1.5} />
      </div>
      <p className="mt-4 text-xs font-medium text-ink-2">Writing style</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <span className={`${chip} border-ink bg-ink text-paper`}>Professional</span>
        <span className={`${chip} border-line-strong bg-paper text-ink-2`}>Academic</span>
        <span className={`${chip} border-line-strong bg-paper text-ink-2`}>Technical</span>
      </div>
      <div className="mt-5 flex items-center gap-2 rounded-control border border-dashed border-line-strong px-3 py-2 text-sm text-ink-3">
        <Paperclip className="icon" strokeWidth={1.5} />
        Attach a file
      </div>
    </div>
  );
}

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

export function ActivityCard() {
  return (
    <div className="card p-5">
      <ActivityMini />
    </div>
  );
}

/** A finished document with the actions that follow it. */
export function DoneMini() {
  return (
    <div aria-hidden className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <span className="truncate text-sm font-medium text-ink">Q3 performance analysis</span>
        <span className="flex shrink-0 gap-2">
          <span className="rounded-control border border-line-strong px-2.5 py-1 text-xs text-ink-2">Copy</span>
          <span className="rounded-control border border-line-strong px-2.5 py-1 text-xs text-ink-2">PDF</span>
        </span>
      </div>
      <div className="bg-sunken p-4">
        <div className="space-y-2 rounded-control border border-line bg-paper p-4">
          <div className="h-3 w-2/3 rounded-sm bg-ink/80" />
          <div className="h-2 w-full rounded-sm bg-ink/15" />
          <div className="h-2 w-full rounded-sm bg-ink/15" />
          <div className="h-2 w-4/5 rounded-sm bg-ink/15" />
        </div>
      </div>
      <p className="flex items-center gap-2 border-t border-line px-4 py-3 text-xs text-ink-2">
        <Check className="icon text-ok" strokeWidth={2} />
        Saved to Documents
      </p>
    </div>
  );
}
