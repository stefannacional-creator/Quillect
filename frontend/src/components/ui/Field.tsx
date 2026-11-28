import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react";

import { cn } from "@/lib/cn";

interface FieldProps {
  label: string;
  /** Muted note after the label, for example "(optional)". */
  note?: string;
  hint?: ReactNode;
  error?: string | null;
  /** Shown to the right of the label, for example a "Forgot password?" link. */
  action?: ReactNode;
  className?: string;
  children: ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>;
}

/** Label + control + hint/error, wired together with ids for screen readers. */
export default function Field({
  label,
  note,
  hint,
  error,
  action,
  className,
  children,
}: FieldProps) {
  const id = useId();
  const describedBy = error || hint ? `${id}-desc` : undefined;
  const control = isValidElement(children)
    ? cloneElement(children, {
        id: children.props.id ?? id,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
      })
    : children;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={children.props.id ?? id} className="text-sm font-medium text-fg">
          {label}
          {note && <span className="ml-1 font-normal text-subtle">{note}</span>}
        </label>
        {action}
      </div>
      {control}
      {(error || hint) && (
        <p
          id={describedBy}
          className={cn("text-xs", error ? "text-danger" : "text-muted")}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
}
