"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import AuthForm from "@/components/features/AuthForm";
import LoadingState from "@/components/LoadingState";
import { useAuth } from "@/hooks/useAuth";
import type { AuthMode } from "@/types/auth.types";

interface Arrival {
  mode: AuthMode;
  notice?: string;
}

/** Reads how the visitor got here from the URL: ?mode=signup, ?deleted=1, ?reauth=1. */
function readArrival(): Arrival {
  const params: URLSearchParams = new URLSearchParams(window.location.search);
  const mode: AuthMode = params.get("mode") === "signup" ? "sign_up" : "sign_in";
  if (params.get("deleted") === "1") {
    return { mode, notice: "Your account and its data were deleted." };
  }
  if (params.get("reauth") === "1") {
    return {
      mode,
      notice: "For your security, sign in again, then retry deleting your account from Settings.",
    };
  }
  return { mode };
}

/** Sign in or create an account. Anyone already signed in goes straight to the app. */
export default function LoginPage(): JSX.Element {
  const { user, session, loading } = useAuth();
  const router = useRouter();
  const signedIn: boolean = Boolean(user && session);
  const [arrival, setArrival] = useState<Arrival | null>(null);

  useEffect(() => setArrival(readArrival()), []);

  useEffect(() => {
    if (signedIn) router.replace("/dashboard");
  }, [signedIn, router]);

  if (loading || signedIn || !arrival) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <LoadingState />
      </div>
    );
  }

  return <AuthForm initialMode={arrival.mode} notice={arrival.notice} />;
}
