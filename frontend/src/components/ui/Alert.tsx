import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

import { cn } from "@/lib/cn";

export type AlertTone = "danger" | "success" | "info";

const tones: Record<AlertTone, { box: string; icon: ReactNode }> = {
  danger: {
    box: "border-danger/30 bg-danger-soft text-danger",
    icon: <AlertCircle className="h-4 w-4" />,
  },
  success: {
    box: "border-success/30 bg-success-soft text-success",
    icon: <CheckCircle2 className="h-4 w-4" />,
  },
  info: {
    box: "border-primary/25 bg-primary-soft text-primary",
    icon: <Info className="h-4 w-4" />,
  },
};

export default function Alert({
  tone = "info",
  children,
  className,
}: {
  tone?: AlertTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm",
        tones[tone].box,
        className
      )}
    >
      <span className="mt-0.5 shrink-0">{tones[tone].icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
