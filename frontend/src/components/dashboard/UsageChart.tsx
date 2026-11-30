"use client";

import { useState } from "react";

import type { UsagePoint } from "@/utils/dashboard";
import { formatUtcDay } from "@/utils/format";

const SLOT = 10; // width of one day in SVG units
const HEIGHT = 160;

interface Props {
  points: UsagePoint[];
  /** "30 days", "90 days": used in the summary sentence. */
  periodLabel: string;
}

/**
 * Tokens per day as bars. Today's bar is the one accent. Hover (or touch), or the arrow keys
 * after focusing the chart, show a day's figures in the line above it; a hidden table gives
 * screen readers the same data.
 */
export default function UsageChart({ points, periodLabel }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const count: number = points.length;
  const max: number = Math.max(1, ...points.map((p) => p.total_tokens));
  const total: number = points.reduce((sum, p) => sum + p.total_tokens, 0);
  const today: number = count - 1; // the API ends the series on today (UTC)

  const labelAt: number[] =
    count > 1
      ? Array.from(new Set([0, 1, 2, 3, 4].map((i) => Math.round((i * (count - 1)) / 4))))
      : [0];

  const select = (event: React.PointerEvent<HTMLDivElement>): void => {
    const box: DOMRect = event.currentTarget.getBoundingClientRect();
    const index: number = Math.floor(((event.clientX - box.left) / box.width) * count);
    setActive(Math.min(count - 1, Math.max(0, index)));
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    const moves: Record<string, (current: number | null) => number> = {
      ArrowLeft: (c) => Math.max(0, (c ?? count) - 1),
      ArrowRight: (c) => Math.min(count - 1, (c ?? -1) + 1),
      Home: () => 0,
      End: () => count - 1,
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setActive(move);
  };

  const point: UsagePoint | null = active === null ? null : points[active];
  const readout: string = point
    ? `${formatUtcDay(point.date)} · ${point.total_tokens.toLocaleString()} tokens · ${point.generations} ${
        point.generations === 1 ? "generation" : "generations"
      }`
    : total === 0
    ? `No usage in the last ${periodLabel}.`
    : `${total.toLocaleString()} tokens in the last ${periodLabel}`;

  if (count === 0) return <p className="text-sm text-ink-3">No data for this period.</p>;

  return (
    <div>
      <p aria-live="polite" className="mb-3 min-h-5 text-sm tabular-nums text-ink-2">
        {readout}
      </p>

      <div className="flex gap-3">
        <div
          aria-hidden
          className="flex h-40 shrink-0 flex-col justify-between text-right text-xs tabular-nums text-ink-3"
        >
          <span>{total === 0 ? "" : max.toLocaleString()}</span>
          <span>0</span>
        </div>

        <div className="min-w-0 flex-1">
          <div
            tabIndex={0}
            role="group"
            aria-label="Tokens per day. Use the left and right arrow keys to move between days."
            onPointerMove={select}
            onPointerDown={select}
            onPointerLeave={() => setActive(null)}
            onKeyDown={onKeyDown}
            onFocus={() => setActive((current) => current ?? today)}
            onBlur={() => setActive(null)}
            className="touch-pan-y rounded-control"
          >
            <svg
              viewBox={`0 0 ${count * SLOT} ${HEIGHT}`}
              preserveAspectRatio="none"
              className="block h-40 w-full"
              aria-hidden
            >
              {[0, 0.5, 1].map((fraction) => (
                <line
                  key={fraction}
                  x1={0}
                  x2={count * SLOT}
                  y1={HEIGHT - fraction * HEIGHT}
                  y2={HEIGHT - fraction * HEIGHT}
                  className="stroke-line"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {points.map((p, index) => {
                // Every day gets a faint full-height track, so a new account sees the chart it will
                // fill. The bar on top is scaled to the busiest day; a day with no usage keeps a
                // 2-unit stub on the baseline.
                const used: boolean = p.total_tokens > 0;
                const height: number = used ? Math.max(2, (p.total_tokens / max) * HEIGHT) : 2;
                const fill: string =
                  index === active
                    ? "fill-ink"
                    : index === today
                    ? "fill-accent"
                    : used
                    ? "fill-ink/30"
                    : "fill-ink/20";
                return (
                  <g key={p.date}>
                    <rect
                      data-track
                      x={index * SLOT + 1}
                      y={0}
                      width={SLOT - 2}
                      height={HEIGHT}
                      className="fill-ink/[0.06]"
                    />
                    <rect
                      x={index * SLOT + 1}
                      y={HEIGHT - height}
                      width={SLOT - 2}
                      height={height}
                      className={fill}
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          <div aria-hidden className="mt-2 flex justify-between text-xs tabular-nums text-ink-3">
            {labelAt.map((index) => (
              <span key={index}>{formatUtcDay(points[index].date)}</span>
            ))}
          </div>
        </div>
      </div>

      <table className="sr-only">
        <caption>Tokens per day, last {periodLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Tokens</th>
            <th scope="col">Generations</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.date}>
              <th scope="row">{formatUtcDay(p.date)}</th>
              <td>{p.total_tokens}</td>
              <td>{p.generations}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
