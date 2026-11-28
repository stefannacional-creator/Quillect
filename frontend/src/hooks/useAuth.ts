"use client";

/**
 * hooks/useAuth.ts
 * ----------------
 * Subscribes to Supabase auth state and exposes the current user and session.
 * Re-renders consumers automatically on sign-in, sign-out, and token refresh.
 */

import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/utils/supabase";
import type { AuthState } from "@/types/auth.types";

export function useAuth(): AuthState {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(true));

  useEffect((): (() => void) => {
    // Hydrate immediately from the existing session cookie
    supabase.auth.getSession().then(({ data }) => {
      const currentSession: Session | null = data.session ?? null;
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      setLoading(Boolean(false));
    });

    // Keep state in sync with any future auth events
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      const updated: Session | null = newSession ?? null;
      setSession(updated);
      setUser(updated?.user ?? null);
      setLoading(Boolean(false));
    });

    return (): void => subscription.unsubscribe();
  }, []);

  return { user, session, loading };
}
