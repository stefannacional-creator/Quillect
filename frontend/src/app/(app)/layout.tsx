"use client";

import AuthForm from "@/components/features/AuthForm";
import { AppProvider } from "@/components/AppContext";
import AppShell from "@/components/AppShell";
import LoadingState from "@/components/LoadingState";
import { useAuth } from "@/hooks/useAuth";
import { useMonthlyUsage } from "@/hooks/useMonthlyUsage";
import { supabase } from "@/utils/supabase";

/**
 * Every signed-in route lives under this layout. Signed out, it shows the sign-in form at
 * whatever URL was asked for; signed in, it wraps the page in the header and navigation.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, session, loading } = useAuth();
  const token: string = String(session?.access_token ?? "");
  const { usage, refresh } = useMonthlyUsage(token);

  // Show nothing while the session is being hydrated
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <LoadingState />
      </div>
    );
  }

  if (!user || !session) {
    return <AuthForm />;
  }

  const email: string = String(user.email ?? "");

  return (
    <AppProvider value={{ token, email, usage, refreshUsage: refresh }}>
      <AppShell email={email} usage={usage} onSignOut={() => void supabase.auth.signOut()}>
        {children}
      </AppShell>
    </AppProvider>
  );
}
