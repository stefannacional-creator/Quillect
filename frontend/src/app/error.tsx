"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";

import { Button, EmptyState } from "@/components/ui";

export default function GlobalError({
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
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md">
        <EmptyState
          icon={<TriangleAlert />}
          title="Something went wrong"
          description="An unexpected error stopped this page from loading. Your documents are safe."
          action={<Button onClick={reset}>Try again</Button>}
        />
      </div>
    </main>
  );
}
