"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Mail } from "lucide-react";

import AuthLayout from "@/components/auth/AuthLayout";
import GoogleAuthButton from "@/components/auth/GoogleAuthButton";
import OrDivider from "@/components/auth/OrDivider";
import { Alert, Button, Field, Input, PasswordInput } from "@/components/ui";
import { syncProfile } from "@/lib/api";
import { useRedirectIfSignedIn } from "@/lib/auth";
import { friendlyAuthError, nextPathFromUrl } from "@/lib/auth-utils";
import { getOAuthCallbackUrl, signInWithGoogle } from "@/lib/oauth";
import { supabase } from "@/lib/supabase";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useRedirectIfSignedIn(!loading && !googleLoading);

  const resendConfirmation = async () => {
    setError(null);
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: getOAuthCallbackUrl() },
    });
    if (resendError) {
      setError(friendlyAuthError(resendError));
      return;
    }
    setUnconfirmed(false);
    setNotice("Confirmation email sent. Check your inbox.");
  };

  const signInWithGoogleAccount = async () => {
    setGoogleLoading(true);
    setError(null);
    try {
      const { error: authError } = await signInWithGoogle();
      if (authError) {
        setError(authError.message);
        setGoogleLoading(false);
      }
    } catch (authError) {
      setError(
        authError instanceof Error ? authError.message : "Could not start Google sign-in."
      );
      setGoogleLoading(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    setUnconfirmed(false);

    const { data, error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (authError) {
      setError(friendlyAuthError(authError));
      setUnconfirmed(authError.code === "email_not_confirmed");
      setLoading(false);
      return;
    }
    if (data.session) {
      try {
        await syncProfile();
      } catch (profileError) {
        setError(
          profileError instanceof Error ? profileError.message : "Could not sync your profile."
        );
        setLoading(false);
        return;
      }
    }
    router.push(nextPathFromUrl());
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to continue to your document workspace."
      footer={
        <>
          Need an account?{" "}
          <Link href="/register" className="font-semibold text-primary hover:underline">
            Register
          </Link>
        </>
      }
    >
      <GoogleAuthButton
        loading={googleLoading}
        disabled={loading}
        onClick={signInWithGoogleAccount}
      />
      <OrDivider>or sign in with email</OrDivider>

      <form onSubmit={submit} className="space-y-5">
        <Field label="Email">
          <Input
            type="email"
            autoComplete="email"
            required
            icon={<Mail />}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </Field>

        <Field
          label="Password"
          action={
            <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">
              Forgot password?
            </Link>
          }
        >
          <PasswordInput
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
          />
        </Field>

        {error && (
          <Alert tone="danger">
            {error}
            {unconfirmed && (
              <button
                type="button"
                onClick={resendConfirmation}
                className="ml-1 font-semibold underline underline-offset-2"
              >
                Resend confirmation email
              </button>
            )}
          </Alert>
        )}
        {notice && <Alert tone="success">{notice}</Alert>}

        <Button type="submit" size="lg" className="w-full" loading={loading} disabled={googleLoading}>
          {loading ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </AuthLayout>
  );
}
