import Link from "next/link";
import { FileQuestion } from "lucide-react";

import { EmptyState, buttonStyles } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md">
        <EmptyState
          icon={<FileQuestion />}
          title="Page not found"
          description="The page you're looking for doesn't exist or has moved."
          action={
            <Link href="/dashboard" className={buttonStyles()}>
              Go to dashboard
            </Link>
          }
        />
      </div>
    </main>
  );
}
