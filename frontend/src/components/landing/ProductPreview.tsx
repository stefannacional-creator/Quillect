import { ActivityMini } from "@/components/landing/Mini";

const chip = "rounded-control border px-2.5 py-1 text-xs font-medium";

const at = (ms: number): React.CSSProperties => ({ ["--d" as string]: `${ms}ms` });

/** When each step of the activity list ticks off, in step with the part of the report it writes. */
export const ACTIVITY_DELAYS: number[] = [900, 1250, 1800, 2400];

/**
 * The hero picture: the generator as it looks mid-run, with the brief and the agent's activity
 * on the left and the document on its sheet. It plays once on load: the brief appears, then the
 * report is written part by part while the activity list ticks along, ending on the section
 * being written (the pulsing dot). Static HTML in the app's own style, so there is no image to
 * load. The sample figures are illustrative and the caption says so.
 */
export default function ProductPreview() {
  return (
    <figure className="reveal-up" style={at(250)}>
      <div
        role="img"
        aria-label="A preview of Quillect: a short brief on the left, the activity as the outline and sections are written, and a finished report on a sheet of paper."
        className="card overflow-hidden"
      >
        <div className="grid lg:grid-cols-[15rem_minmax(0,1fr)]">
          <div aria-hidden className="hidden flex-col gap-6 border-r border-line p-5 lg:flex">
            <div>
              <div className="reveal" style={at(550)}>
                <p className="text-xs font-medium text-ink-2">Title</p>
                <div className="mt-2 rounded-control border border-line-strong px-3 py-2 text-sm text-ink">
                  Q3 performance analysis
                </div>
              </div>
              <div className="reveal" style={at(700)}>
                <p className="mt-4 text-xs font-medium text-ink-2">Writing style</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <span className={`${chip} border-ink bg-ink text-paper`}>Professional</span>
                  <span className={`${chip} border-line-strong bg-paper text-ink-2`}>Academic</span>
                </div>
              </div>
            </div>
            <ActivityMini delays={ACTIVITY_DELAYS} />
          </div>

          <div aria-hidden className="bg-sunken p-4 sm:p-6">
            <div className="rounded-control border border-line bg-paper px-6 py-8 font-serif sm:px-10 sm:py-10">
              <div className="reveal" style={at(500)}>
                <p className="font-sans text-xs text-ink-3">Business report</p>
                <p className="mt-2 text-3xl font-medium leading-9 tracking-tight text-ink">
                  Q3 performance analysis
                </p>
              </div>
              <div className="reveal" style={at(ACTIVITY_DELAYS[1])}>
                <p className="mt-7 text-lg font-medium text-ink">Executive summary</p>
                <p className="mt-2 text-base leading-7 text-ink-2">
                  Revenue grew 12% quarter over quarter, driven by enterprise renewals. Costs
                  stayed flat, which widened the operating margin to 31%.
                </p>
              </div>
              <div className="reveal" style={at(ACTIVITY_DELAYS[2])}>
                <table className="mt-5 w-full border-collapse font-sans text-sm tabular-nums">
                  <thead>
                    <tr className="text-left text-ink-2">
                      <th className="border-b border-line-strong py-2 font-medium">Metric</th>
                      <th className="border-b border-line-strong py-2 text-right font-medium">Q2</th>
                      <th className="border-b border-line-strong py-2 text-right font-medium">Q3</th>
                    </tr>
                  </thead>
                  <tbody className="text-ink">
                    <tr>
                      <td className="border-b border-line py-2">Revenue</td>
                      <td className="border-b border-line py-2 text-right">$1.20M</td>
                      <td className="border-b border-line py-2 text-right">$1.34M</td>
                    </tr>
                    <tr>
                      <td className="border-b border-line py-2">Churn</td>
                      <td className="border-b border-line py-2 text-right">3.1%</td>
                      <td className="border-b border-line py-2 text-right">2.4%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="reveal" style={at(ACTIVITY_DELAYS[3])}>
                <p className="mt-7 text-lg font-medium text-ink">Method</p>
                <div className="mt-3 space-y-2">
                  <div className="grow-line h-2 w-full rounded-sm bg-ink/10" style={at(ACTIVITY_DELAYS[3] + 250)} />
                  <div className="flex items-center gap-2">
                    <div
                      className="grow-line h-2 w-3/5 rounded-sm bg-ink/10"
                      style={at(ACTIVITY_DELAYS[3] + 600)}
                    />
                    <span className="live-dot h-2 w-2 shrink-0 rounded-full bg-accent" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-xs text-ink-2">
        Sample output. The figures are illustrative.
      </figcaption>
    </figure>
  );
}
