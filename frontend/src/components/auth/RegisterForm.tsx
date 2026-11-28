"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Mail, User } from "lucide-react";

import AuthLayout from "@/components/auth/AuthLayout";
import GoogleAuthButton from "@/components/auth/GoogleAuthButton";
import OrDivider from "@/components/auth/OrDivider";
import { Alert, Button, Field, Input, PasswordInput } from "@/components/ui";
import { syncProfile } from "@/lib/api";
import { useRedirectIfSignedIn } from "@/lib/auth";
import { friendlyAuthError, nextPathFromUrl, rememberNextPath } from "@/lib/auth-utils";
import { getOAuthCallbackUrl, signInWithGoogle } from "@/lib/oauth";
import { supabase } from "@/lib/supabase";

export default function RegisterForm() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useRedirectIfSignedIn(!loading && !googleLoading);

  const signInWithGoogleAccount = async () => {
    setGoogleLoading(true);
    setError(null);
    setMessage(null);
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
    setError(null);
    setMessage(null);
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setLoading(true);
    rememberNextPath();
    const { data, error: authError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: displayName.trim() },
        // The confirmation link must come back through /auth/callback to
        // create a session; the default (site root) never would.
        emailRedirectTo: getOAuthCallbackUrl(),
      },
    });

    if (authError) {
      setError(friendlyAuthError(authError));
      setLoading(false);
      return;
    }

    // Supabase hides whether an email is registered: an existing account comes
    // back as a user with no identities.
    if (data.user && data.user.identities?.length === 0) {
      setError("An account with this email already exists. Try signing in.");
      setLoading(false);
      return;
    }

    // Email confirmation disabled: the account is already signed in.
    if (data.session) {
      await syncProfile().catch(() => undefined);
      router.push(nextPathFromUrl());
      return;
    }

    setLoading(false);
    setMessage("Account created. Check your email and follow the link to confirm your address.");
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start generating documents in a few minutes."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <GoogleAuthButton
        loading={googleLoading}
        disabled={loading}
        label="Sign up with Google"
        onClick={signInWithGoogleAccount}
      />
      <OrDivider>or create with email</OrDivider>

      <form onSubmit={submit} className="space-y-5">
        <Field label="Display name">
          <Input
            required
            autoComplete="name"
            icon={<User />}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </Field>
        <Field label="Email">
          <Input
            type="email"
            required
            autoComplete="email"
            icon={<Mail />}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </Field>
        <Field label="Password" hint="At least 8 characters.">
          <PasswordInput
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <Field label="Confirm password">
          <PasswordInput
            required
            minLength={8}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </Field>

        {error && <Alert tone="danger">{error}</Alert>}
        {message && <Alert tone="success">{message}</Alert>}

        <Button type="submit" size="lg" className="w-full" loading={loading} disabled={googleLoading}>
          {loading ? "Creating account..." : "Create account"}
        </Button>
      </form>
    </AuthLayout>
  );
}
