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
// A typeset sample of what the product produces. Pure markup, no real data.
// ---------------------------------------------------------------------------

function SampleSheet(): JSX.Element {
  return (
    <div
      aria-hidden
      className="mx-auto w-full max-w-[560px] rounded-t-card border border-b-0 border-line bg-paper px-12 pt-12 font-serif"
    >
      <p className="font-sans text-xs text-ink-3">Business report</p>
      <h2 className="mt-2 text-3xl font-medium leading-10 tracking-tight text-ink">
        Q3 performance analysis
      </h2>
      <h3 className="mt-8 text-xl font-medium text-ink">Executive summary</h3>
      <p className="mt-3 text-base leading-7 text-ink-2">
        Revenue grew 12% quarter over quarter, driven by enterprise renewals. Costs stayed
        flat, which widened the operating margin to 31%.
      </p>
      <table className="mt-6 w-full border-collapse font-sans text-sm tabular-nums">
        <thead>
          <tr className="text-left text-ink-2">
            <th className="border-b border-line-strong py-2 font-medium">Metric</th>
            <th className="border-b border-line-strong py-2 text-right font-medium">Q2</th>
            <th className="border-b border-line-strong py-2 text-right font-medium">Q3</th>
          </tr>
        </thead>
        <tbody className="text-ink">
          <tr>
            <td className="border-b border-line py-2">Revenue</td>
            <td className="border-b border-line py-2 text-right">$1.20M</td>
            <td className="border-b border-line py-2 text-right">$1.34M</td>
          </tr>
          <tr>
            <td className="border-b border-line py-2">Churn</td>
            <td className="border-b border-line py-2 text-right">3.1%</td>
            <td className="border-b border-line py-2 text-right">2.4%</td>
          </tr>
        </tbody>
      </table>
      <div className="h-24" />
    </div>
  );
}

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
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
      {/* Left: what the product does, and a sample of its output */}
      <section className="hidden flex-col justify-between overflow-hidden px-12 pt-12 lg:flex">
        <div>
          <Link href="/" aria-label="Quillect home" className="inline-block rounded-control">
            <Wordmark />
          </Link>
          <h1 className="mt-16 max-w-xl font-serif text-5xl font-medium leading-[56px] tracking-tight text-ink">
            Write the brief. Get the finished document.
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-ink-2">
            Quillect plans the outline, writes each section and compiles a PDF you can
            download.
          </p>
        </div>
        <SampleSheet />
      </section>

      {/* Right: the form */}
      <main className="flex items-center justify-center border-line bg-paper px-6 py-12 lg:border-l">
        <div className="w-full max-w-sm">
          <Link href="/" aria-label="Quillect home" className="mb-12 inline-block rounded-control lg:hidden">
            <Wordmark />
          </Link>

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
