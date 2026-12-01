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
    <div className="grid min-h-screen bg-paper lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Left: a quiet dark panel with the product in three lines */}
      <aside className="relative hidden flex-col justify-between bg-ink px-14 py-12 text-paper lg:flex">
        <Link href="/" aria-label="Quillect home" className="reveal inline-block w-fit rounded-control">
          <Wordmark tone="light" />
        </Link>

        <div>
          <h1 className="reveal max-w-md font-serif text-[2.75rem] font-medium leading-[1.1] tracking-tight" style={{ ["--d" as string]: "80ms" }}>
            Write the brief.
            <br />
            Get the finished document.
          </h1>
          <ul className="mt-12 max-w-sm divide-y divide-paper/15 border-y border-paper/15">
            {[
              "It plans the outline, then writes each section",
              "Edit, rewrite and keep every version",
              "Preview the PDF, download it or a Word file",
            ].map((line, i) => (
              <li key={line} className="reveal py-4 text-[15px] leading-6 text-paper/75" style={{ ["--d" as string]: `${220 + i * 90}ms` }}>
                {line}
              </li>
            ))}
          </ul>
        </div>

        <p className="reveal text-xs text-paper/50" style={{ ["--d" as string]: "560ms" }}>
          <Link href="/privacy" className="hover:text-paper">Privacy</Link>
          <span aria-hidden className="mx-2">·</span>
          <Link href="/terms" className="hover:text-paper">Terms</Link>
        </p>
      </aside>

      {/* Right: the form */}
      <main className="relative flex flex-col px-6 pb-12 pt-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="Quillect home" className="rounded-control lg:invisible">
            <Wordmark />
          </Link>
          <Link href="/" className="text-sm text-ink-2 transition-colors duration-200 hover:text-ink">
            Back to home
          </Link>
        </div>

        <div className="flex flex-1 items-start justify-center pb-10 pt-[10vh]">
          <div className="reveal w-full max-w-[22rem]">
            {notice && (
              <div className="mb-6">
                <Banner>{notice}</Banner>
              </div>
            )}

            {/* Sign in / Create account: a switch with a sliding marker */}
            <div role="group" aria-label="Sign in or create an account" className="relative grid grid-cols-2 rounded-control bg-sunken p-1 text-sm font-medium">
              <span
                aria-hidden
                className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-[8px] bg-paper shadow-sm transition-transform duration-300 ease-out ${
                  isSignIn ? "translate-x-0" : "translate-x-full"
                }`}
              />
              {(["sign_in", "sign_up"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => (mode === m ? undefined : toggleMode())}
                  className={`relative z-10 py-2 transition-colors duration-200 ${mode === m ? "text-ink" : "text-ink-3 hover:text-ink-2"}`}
                >
                  {m === "sign_in" ? "Sign in" : "Create account"}
                </button>
              ))}
            </div>

            <div key={mode} className="reveal">
              <h2 className="mt-8 font-serif text-[2rem] font-medium leading-tight tracking-tight text-ink">
                {isSignIn ? "Welcome back" : "Create your account"}
              </h2>
              <p className="mt-2 text-[15px] leading-6 text-ink-2">
                {isSignIn
                  ? "Sign in to generate, edit and save your documents."
                  : "Free to start. Your documents are saved to your account."}
              </p>

              <form onSubmit={handleSubmit} className="mt-8 space-y-5">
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
                    className="field h-12 px-4 text-base"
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
                      className="field h-12 px-4 pr-12 text-base"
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
                  <p role="alert" className="rounded-control border border-danger/30 px-3 py-2 text-sm text-danger">
                    {error}
                  </p>
                )}

                {/* Success message */}
                {message && (
                  <p role="status" className="rounded-control border border-ok/30 px-3 py-2 text-sm text-ok">
                    {message}
                  </p>
                )}

                {/* Submit */}
                <button type="submit" disabled={loading} className="btn-primary h-12 w-full text-base">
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
                <p className="mt-5 text-xs leading-5 text-ink-3">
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
            </div>

            <p className="mt-8 flex items-start gap-2 text-xs leading-5 text-ink-3">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden />
              Your documents are private to your account. Export or delete them any time from Settings.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
