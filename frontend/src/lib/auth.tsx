"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { Session, User } from "@supabase/supabase-js";

import { nextPathFromUrl } from "@/lib/auth-utils";
import { clearRecentDocs } from "@/lib/recent-docs";
import { supabase } from "@/lib/supabase";

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  /** True while an explicit sign-out is running, so guards don't add `?next=`. */
  isSigningOut: () => boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const signingOut = useRef(false);

  const signOut = useCallback(async () => {
    // Stays true until the next sign-in: the guard in AppShell re-runs after this
    // returns and must still know this was deliberate.
    signingOut.current = true;
    await supabase.auth.signOut();
    clearRecentDocs();
    setSession(null);
    router.replace("/login");
  }, [router]);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (nextSession) signingOut.current = false;
      setSession(nextSession);
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      isSigningOut: () => signingOut.current,
      signOut,
    }),
    [loading, session, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return context;
}

/**
 * For the login and register pages: send someone who is already signed in to
 * their destination. Pass `enabled=false` while a form submit is in flight so
 * the form's own post-sign-in steps (like profile sync) finish first.
 */
export function useRedirectIfSignedIn(enabled = true) {
  const router = useRouter();
  const { loading, user } = useAuth();

  useEffect(() => {
    if (enabled && !loading && user) {
      router.replace(nextPathFromUrl());
    }
  }, [enabled, loading, router, user]);
}
