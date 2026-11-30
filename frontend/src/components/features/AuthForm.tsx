"use client";

/**
 * components/features/AuthForm.tsx
 * ----------------------------------
 * Email + password sign-in / sign-up form backed by Supabase Auth.
 * Toggles between modes and surfaces inline error messages.
 */

import Link from "next/link";
import { useState } from "react";
import { Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { supabase, supabaseConfigured } from "@/utils/supabase";
import type { AuthMode } from "@/types/auth.types";
import Wordmark from "@/components/Wordmark";
import Banner from "@/components/ui/Banner";

// ---------------------------------------------------------------------------
// A typeset sample of what the product produces, on frosted glass. Pure markup, no real data.
// ---------------------------------------------------------------------------

function SampleSheet(): JSX.Element {
  return (
    <div
      aria-hidden
      className="mx-auto w-full max-w-[560px] rounded-t-card border border-b-0 border-white/70 bg-white/80 px-12 pt-12 font-serif shadow-[0_-20px_80px_-30px_rgba(60,40,20,0.35)] supports-[backdrop-filter]:bg-white/50 supports-[backdrop-filter]:backdrop-blur-xl"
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

  const [showPassword, setShowPassword] = useState<boolean>(false);
  const isSignIn: boolean = Boolean(mode === "sign_in");
  const buttonLabel: string = String(isSignIn ? "Sign in" : "Create account");

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-canvas">
      {/* Soft colour behind the glass. Decorative only. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-32 top-[-4rem] h-[30rem] w-[30rem] rounded-full bg-accent/25 blur-3xl" />
        <div className="absolute right-[-8rem] top-[18%] h-[32rem] w-[32rem] rounded-full bg-amber-300/30 blur-3xl" />
        <div className="absolute bottom-[-10rem] left-[28%] h-[28rem] w-[28rem] rounded-full bg-stone-400/25 blur-3xl" />
      </div>

      <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)]">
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
              Quillect plans the outline, writes each section, and lets you edit it and download a PDF.
            </p>
          </div>
          <SampleSheet />
        </section>

        {/* Right: the form, on frosted glass */}
        <main className="flex items-center justify-center px-5 py-10 sm:px-8 sm:py-12">
          <div className="w-full max-w-sm">
            <Link href="/" aria-label="Quillect home" className="mb-10 inline-block rounded-control lg:hidden">
              <Wordmark />
            </Link>

            {notice && (
              <div className="mb-6">
                <Banner>{notice}</Banner>
              </div>
            )}

            <div className="rounded-card border border-white/70 bg-white/80 p-6 shadow-[0_28px_80px_-28px_rgba(60,40,20,0.4)] supports-[backdrop-filter]:bg-white/55 supports-[backdrop-filter]:backdrop-blur-2xl sm:p-8">
              <h2 className="font-serif text-3xl font-medium tracking-tight text-ink">
                {isSignIn ? "Welcome back" : "Create your account"}
              </h2>
              <p className="mb-7 mt-2 text-sm leading-6 text-ink-2">
                {isSignIn
                  ? "Sign in to generate, edit and save your documents."
                  : "Free to start. Your documents are saved to your account."}
              </p>

              <form onSubmit={handleSubmit} className="space-y-5">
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
                    className="field bg-white/75 py-3"
                    placeholder="you@example.com"
                  />
                </div>

                {/* Password */}
                <div>
                  <label htmlFor="password" className="label">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete={isSignIn ? "current-password" : "new-password"}
                      value={password}
                      onChange={(e) => setPassword(String(e.target.value))}
                      className="field bg-white/75 py-3 pr-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-control text-ink-3 transition-colors duration-200 hover:bg-ink/5 hover:text-ink"
                    >
                      {showPassword ? (
                        <EyeOff className="icon" strokeWidth={1.5} />
                      ) : (
                        <Eye className="icon" strokeWidth={1.5} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Error */}
                {error && (
                  <p
                    role="alert"
                    className="rounded-control border border-danger/30 bg-white/60 px-3 py-2 text-sm text-danger"
                  >
                    {error}
                  </p>
                )}

                {/* Success message */}
                {message && (
                  <p
                    role="status"
                    className="rounded-control border border-ok/30 bg-white/60 px-3 py-2 text-sm text-ok"
                  >
                    {message}
                  </p>
                )}

                {/* Submit */}
                <button type="submit" disabled={loading} className="btn-primary w-full py-3.5 text-base">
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
              <p className="mt-6 border-t border-line pt-5 text-sm text-ink-2">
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

            <p className="mt-5 flex items-start gap-2 text-xs leading-5 text-ink-3">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden />
              Your documents are private to your account. Export or delete them any time from Settings.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
