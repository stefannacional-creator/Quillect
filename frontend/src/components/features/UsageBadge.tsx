"use client";

/**
 * components/features/UsageBadge.tsx
 * ------------------------------------
 * Summary card shown after each generation completes.
 * Displays total tokens consumed and the estimated USD cost for that run.
 */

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
    <dl className="card grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 p-4 text-sm tabular-nums">
      <dt className="text-ink-2">Tokens used</dt>
      <dd className="text-right text-ink">{Number(totalTokens).toLocaleString()}</dd>

      <dt className="text-ink-3">Input / output</dt>
      <dd className="text-right text-ink-3">
        {Number(inputTokens).toLocaleString()} / {Number(outputTokens).toLocaleString()}
      </dd>

      <dt className="text-ink-2">Estimated cost</dt>
      <dd className="text-right text-ink">{formattedCost}</dd>
    </dl>
  );
}
