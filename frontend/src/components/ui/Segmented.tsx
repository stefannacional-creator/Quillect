import { cn } from "@/lib/cn";

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** "pills" wraps freely; "grid" splits the width evenly. */
  layout?: "pills" | "grid";
}

/** A single-choice button group, exposed to screen readers as a radio group. */
export default function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  layout = "pills",
}: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={layout === "grid" ? "grid auto-cols-fr grid-flow-col gap-2" : "flex flex-wrap gap-2"}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-sm font-medium capitalize transition-colors disabled:opacity-50",
              selected
                ? "border-primary bg-primary-soft text-primary"
                : "border-border-strong bg-surface text-muted hover:bg-surface-2 hover:text-fg"
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
