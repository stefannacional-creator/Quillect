import { Feather } from "lucide-react";

import { cn } from "@/lib/cn";

export default function Logo({
  className,
  showName = true,
}: {
  className?: string;
  showName?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-fg">
        <Feather className="h-4 w-4" aria-hidden="true" />
      </span>
      {showName && (
        <span className="font-serif text-lg font-semibold tracking-tight text-fg">
          Quillect
        </span>
      )}
    </span>
  );
}
