"use client";

/**
 * components/features/AuthForm.tsx
 * ----------------------------------
 * Email + password sign-in / sign-up form backed by Supabase Auth.
 * Toggles between modes and surfaces inline error messages.
 */

import Link from "next/link";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase, supabaseConfigured } from "@/utils/supabase";
import type { AuthMode } from "@/types/auth.types";
import Wordmark from "@/components/Wordmark";
import Banner from "@/components/ui/Banner";

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/** Full-page auth gate rendered when no active session exists. */
interface AuthFormProps {
  /** A one-line message shown above the form, e.g. after deleting an account. */
  notice?: string;
  /** Which form to start on. Defaults to signing in. */
  initialMode?: AuthMode;
}

export default function AuthForm({ notice, initialMode = "sign_in" }: AuthFormProps): JSX.Element {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState<string>(String(""));
  const [password, setPassword] = useState<string>(String(""));
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(false));

  // --- private ---

  const _resetMessages = (): void => {
    setError(null);
    setMessage(null);
  };

  const _handleSignIn = async (): Promise<void> => {
    const { error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (authError) {
      setError(String(authError.message));
    }
  };

  const _handleSignUp = async (): Promise<void> => {
    const { error: authError } = await supabase.auth.signUp({
      email,
      password,
    });
    if (authError) {
      setError(String(authError.message));
    } else {
      setMessage(
        String("Account created. Check your email to confirm your address.")
      );
    }
  };

  // --- public ---

  const handleSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ): Promise<void> => {
    e.preventDefault();
    _resetMessages();
    if (!supabaseConfigured) {
      setError(
        "This deployment is missing its Supabase settings (NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY). Add them in Vercel and redeploy."
      );
      return;
    }
    setLoading(Boolean(true));

    if (mode === "sign_in") {
      await _handleSignIn();
    } else {
      await _handleSignUp();
    }

    setLoading(Boolean(false));
  };

  const toggleMode = (): void => {
    _resetMessages();
    setMode((prev: AuthMode): AuthMode =>
      prev === "sign_in" ? "sign_up" : "sign_in"
    );
  };

  // --- render ---

  const isSignIn: boolean = Boolean(mode === "sign_in");
  const buttonLabel: string = String(isSignIn ? "Sign in" : "Create account");

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      {/* The same top bar as the signed-in app, so signing in feels like the same product */}
      <header className="shrink-0 border-b border-line bg-paper">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-4 px-6">
          <Link href="/" aria-label="Quillect home" className="rounded-control">
            <Wordmark />
          </Link>
          <Link href="/" className="text-sm text-ink-2 transition-colors duration-200 hover:text-ink">
            Back to home
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:px-6 sm:py-16">
        <div className="card w-full max-w-md p-6 sm:p-8">
          {notice && (
            <div className="mb-8">
              <Banner>{notice}</Banner>
            </div>
          )}

          <h2 className="font-serif text-3xl font-medium tracking-tight text-ink">
            {isSignIn ? "Sign in" : "Create an account"}
          </h2>
          <p className="mb-8 mt-2 text-sm text-ink-2">
            {isSignIn
              ? "Sign in to generate and save documents."
              : "Sign up to start writing with Quillect."}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email */}
            <div>
              <label htmlFor="email" className="label">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(String(e.target.value))}
                className="field"
                placeholder="you@example.com"
              />
            </div>

            {/* Password */}
            <div>
              <label htmlFor="password" className="label">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete={isSignIn ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(String(e.target.value))}
                className="field"
              />
            </div>

            {/* Error */}
            {error && (
              <p
                role="alert"
                className="rounded-control border border-danger/30 px-3 py-2 text-xs text-danger"
              >
                {error}
              </p>
            )}

            {/* Success message */}
            {message && (
              <p
                role="status"
                className="rounded-control border border-ok/30 px-3 py-2 text-xs text-ok"
              >
                {message}
              </p>
            )}

            {/* Submit */}
            <button type="submit" disabled={loading} className="btn-primary w-full py-3">
              {loading ? (
                <>
                  <Loader2 className="icon animate-spin" strokeWidth={1.5} />
                  Please wait
                </>
              ) : (
                buttonLabel
              )}
            </button>
          </form>

          {!isSignIn && (
            <p className="mt-4 text-xs leading-5 text-ink-3">
              By creating an account you agree to the{" "}
              <Link href="/terms" className="underline underline-offset-2 hover:text-ink">
                Terms
              </Link>{" "}
              and the{" "}
              <Link href="/privacy" className="underline underline-offset-2 hover:text-ink">
                Privacy Policy
              </Link>
              .
            </p>
          )}

          {/* Toggle mode */}
          <p className="mt-6 text-sm text-ink-2">
            {isSignIn ? "No account yet?" : "Already have an account?"}
            <button
              type="button"
              onClick={toggleMode}
              className="ml-2 font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors duration-150 hover:decoration-accent"
            >
              {isSignIn ? "Create one" : "Sign in"}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}
