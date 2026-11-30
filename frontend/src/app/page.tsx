"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import AuthForm from "@/components/features/AuthForm";
import LoadingState from "@/components/LoadingState";
import { useAuth } from "@/hooks/useAuth";

/** The front door: the sign-in form, or straight on to the dashboard if already signed in. */
export default function Home(): JSX.Element {
  const { user, session, loading } = useAuth();
  const router = useRouter();
  const signedIn: boolean = Boolean(user && session);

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

  return <AuthForm />;
}
