import { Card } from "@/components/ui";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "accent" | "success" | "primary";

const dots: Record<Tone, string> = {
  neutral: "bg-border-strong",
  accent: "bg-accent",
  success: "bg-success",
  primary: "bg-primary",
};

export default function StatsCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: Tone;
}) {
  return (
    <Card className="p-5">
      <p className="flex items-center gap-2 text-sm font-medium text-muted">
        <span className={cn("h-2 w-2 rounded-full", dots[tone])} aria-hidden="true" />
        {label}
      </p>
      <p className="mt-3 font-serif text-4xl font-semibold tracking-tight text-fg">{value}</p>
    </Card>
  );
}
