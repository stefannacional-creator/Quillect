"use client";

/**
 * components/features/UsageBadge.tsx
 * ------------------------------------
 * Inline badge rendered in the agent log after each generation completes.
 * Displays total tokens consumed and the estimated USD cost for that run.
 */

import { Zap } from "lucide-react";

interface UsageBadgeProps {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

/** Shows per-generation token count and estimated cost after a completed run. */
export default function UsageBadge({
  inputTokens,
  outputTokens,
  totalTokens,
}: UsageBadgeProps): JSX.Element {
  // Estimate cost client-side for immediate display (backend stores the authoritative value)
  const estimatedCost: number = Number(
    (inputTokens / 1000) * 0.00059 + (outputTokens / 1000) * 0.00079
  );

  const formattedCost: string = String(
    estimatedCost < 0.000001
      ? "< $0.000001"
      : `$${estimatedCost.toFixed(6)}`
  );

  return (
    <div className="flex items-start gap-2 p-3 bg-indigo-950/40 border border-indigo-700/40 rounded-lg text-xs">
      <Zap className="w-3.5 h-3.5 text-indigo-400 mt-0.5 flex-shrink-0" />
      <div className="flex flex-col gap-0.5">
        <span className="font-medium text-indigo-300">Generation complete</span>
        <div className="text-slate-400 space-y-0.5">
          <div>
            <span className="text-slate-300">{Number(totalTokens).toLocaleString()}</span>
            {" tokens used "}
            <span className="text-slate-500">
              ({Number(inputTokens).toLocaleString()} in
              {" / "}
              {Number(outputTokens).toLocaleString()} out)
            </span>
          </div>
          <div>
            Estimated cost:{" "}
            <span className="text-indigo-300 font-mono">{formattedCost}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
