"use client";

import { createContext, useContext } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { useAuth } from "@/hooks/useAuth";

const SignedInContext = createContext<boolean>(false);

/**
 * Tells the landing page whether the visitor already has an account session, so the buttons can
 * say "Open dashboard" instead of "Start free". The page itself is static and the same for
 * everyone; only these labels change, after the browser has checked.
 */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const { user, session, loading } = useAuth();
  const signedIn: boolean = !loading && Boolean(user && session);
  return <SignedInContext.Provider value={signedIn}>{children}</SignedInContext.Provider>;
}

export function useSignedIn(): boolean {
  return useContext(SignedInContext);
}

interface CtaProps {
  children?: React.ReactNode;
  className?: string;
}

/** The main call to action: creates an account, or opens the app for someone already in. */
export function Cta({
  children = "Start free",
  className = "btn-primary px-6 py-3 text-base",
}: CtaProps) {
  const signedIn: boolean = useSignedIn();
  return (
    <Link
      href={signedIn ? "/dashboard" : "/login?mode=signup"}
      className={`group transition-[background-color,transform] duration-200 active:scale-[0.98] ${className}`}
    >
      {signedIn ? "Open dashboard" : children}
      <ArrowRight
        aria-hidden
        className="icon transition-transform duration-200 ease-out group-hover:translate-x-1"
        strokeWidth={1.75}
      />
    </Link>
  );
}

/** "Already have an account? Sign in", hidden once someone is signed in. */
export function SignInHint({ className = "" }: { className?: string }) {
  const signedIn: boolean = useSignedIn();
  if (signedIn) return null;
  return (
    <p className={className}>
      Already have an account?{" "}
      <Link
        href="/login"
        className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-accent"
      >
        Sign in
      </Link>
    </p>
  );
}

/** The buttons at the right of the header. */
export function HeaderActions() {
  const signedIn: boolean = useSignedIn();
  if (signedIn) {
    return (
      <Link href="/dashboard" className="btn-primary px-4">
        Open dashboard
      </Link>
    );
  }
  return (
    <>
      <Link
        href="/login"
        className="hidden text-sm font-medium text-ink-2 transition-colors duration-150 hover:text-ink sm:block"
      >
        Sign in
      </Link>
      <Link href="/login?mode=signup" className="btn-primary px-4">
        Get started
      </Link>
    </>
  );
}
