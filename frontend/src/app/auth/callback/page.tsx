"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import AuthLayout from "@/components/auth/AuthLayout";
import { Alert, Spinner, buttonStyles } from "@/components/ui";
import Link from "next/link";
import { syncProfile } from "@/lib/api";
import { consumeNextPath, friendlyAuthError } from "@/lib/auth-utils";
import { completeOAuthSignIn } from "@/lib/oauth";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  // React strict mode runs effects twice in development. A sign-in code can only
  // be exchanged once, so the flow must start once per mount, not once per effect.
  const started = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;

    async function finishSignIn() {
      let redirectType: string | null;
      try {
        ({ redirectType } = await completeOAuthSignIn());
      } catch (authError) {
        if (!mounted.current) return;
        setError(
          authError instanceof Error
            ? friendlyAuthError(authError)
            : "Could not finish signing in."
        );
        return;
      }

      try {
        await syncProfile();
      } catch (profileError) {
        console.warn("Signed in, but profile sync failed.", profileError);
      }

      if (!mounted.current) return;
      router.replace(redirectType === "recovery" ? "/reset-password" : consumeNextPath());
    }

    if (!started.current) {
      started.current = true;
      void finishSignIn();
    }

    return () => {
      mounted.current = false;
    };
  }, [router]);

  if (error) {
    return (
      <AuthLayout title="Sign-in failed">
        <Alert tone="danger">{error}</Alert>
        <Link href="/login" className={buttonStyles({ size: "lg", className: "mt-5 w-full" })}>
          Back to sign in
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Finishing sign-in">
      <div className="flex items-center gap-3 text-sm text-muted">
        <Spinner className="h-4 w-4 text-primary" />
        One moment...
      </div>
    </AuthLayout>
  );
}
