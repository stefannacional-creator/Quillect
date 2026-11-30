"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import AuthForm from "@/components/features/AuthForm";
import LoadingState from "@/components/LoadingState";
import { useAuth } from "@/hooks/useAuth";

/** The front door: the sign-in form, or straight on to the dashboard if already signed in. */
export default function Home(): JSX.Element {
  const { user, session, loading } = useAuth();
  const router = useRouter();
  const signedIn: boolean = Boolean(user && session);
  const [notice, setNotice] = useState<string | undefined>(undefined);

  // The settings page sends people here after signing them out, with the reason in the URL.
  useEffect(() => {
    const params: URLSearchParams = new URLSearchParams(window.location.search);
    if (params.get("deleted") === "1") {
      setNotice("Your account and its data were deleted.");
    } else if (params.get("reauth") === "1") {
      setNotice("For your security, sign in again, then retry deleting your account from Settings.");
    }
  }, []);

  useEffect(() => {
    if (signedIn) router.replace("/dashboard");
  }, [signedIn, router]);

  if (loading || signedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <LoadingState />
      </div>
    );
  }

  return <AuthForm notice={notice} />;
}
