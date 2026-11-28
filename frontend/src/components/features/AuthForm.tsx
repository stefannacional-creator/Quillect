"use client";

/**
 * components/features/AuthForm.tsx
 * ----------------------------------
 * Email + password sign-in / sign-up form backed by Supabase Auth.
 * Toggles between modes and surfaces inline error messages.
 */

import { useState } from "react";
import { FileText, LogIn, UserPlus, Loader2 } from "lucide-react";
import { supabase } from "@/utils/supabase";
import type { AuthMode } from "@/types/auth.types";

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/** Full-page auth gate rendered when no active session exists. */
export default function AuthForm(): JSX.Element {
  const [mode, setMode] = useState<AuthMode>(String("sign_in") as AuthMode);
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
        String("Account created! Check your email to confirm your address.")
      );
    }
  };

  // --- public ---

  const handleSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ): Promise<void> => {
    e.preventDefault();
    _resetMessages();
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
    <div className="min-h-screen bg-slate-900 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <div className="p-2 bg-indigo-600 rounded-lg shadow-lg shadow-indigo-900/40">
            <FileText className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-white leading-tight">
              Quillect
            </h1>
            <p className="text-xs text-slate-400">
              Powered by Grok&nbsp;/&nbsp;LLaMA agentic AI
            </p>
          </div>
        </div>

        {/* Card */}
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 shadow-xl">
          <h2 className="text-lg font-semibold text-white mb-1">
            {isSignIn ? "Welcome back" : "Create an account"}
          </h2>
          <p className="text-sm text-slate-400 mb-6">
            {isSignIn
              ? "Sign in to generate and save documents."
              : "Sign up to get started with Quillect."}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email */}
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(String(e.target.value))}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg
                           text-sm text-white placeholder-slate-500
                           focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                placeholder="you@example.com"
              />
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="password"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete={isSignIn ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(String(e.target.value))}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg
                           text-sm text-white placeholder-slate-500
                           focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                placeholder="••••••••"
              />
            </div>

            {/* Error */}
            {error && (
              <p className="text-xs text-red-400 bg-red-950/40 border border-red-800 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            {/* Success message */}
            {message && (
              <p className="text-xs text-emerald-400 bg-emerald-950/40 border border-emerald-800 rounded-lg px-3 py-2">
                {message}
              </p>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 px-4 py-2
                         bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50
                         text-sm font-medium text-white rounded-lg transition-colors"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isSignIn ? (
                <LogIn className="w-4 h-4" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              {loading ? "Please wait…" : buttonLabel}
            </button>
          </form>

          {/* Toggle mode */}
          <p className="mt-4 text-center text-xs text-slate-400">
            {isSignIn ? "Don't have an account?" : "Already have an account?"}
            <button
              type="button"
              onClick={toggleMode}
              className="ml-1 text-indigo-400 hover:text-indigo-300 font-medium transition-colors"
            >
              {isSignIn ? "Sign up" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
