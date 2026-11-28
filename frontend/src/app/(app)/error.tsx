"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";

import { Button, EmptyState } from "@/components/ui";

/** Catches errors inside the signed-in app so the sidebar stays usable. */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg pt-10">
      <EmptyState
        icon={<TriangleAlert />}
        title="This page hit a problem"
        description="Try again, or use the menu to go somewhere else."
        action={<Button onClick={reset}>Try again</Button>}
      />
    </div>
  );
}
