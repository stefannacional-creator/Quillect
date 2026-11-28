"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import AuthLayout from "@/components/auth/AuthLayout";
import { Alert, Button, Field, PasswordInput, Spinner, buttonStyles } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { friendlyAuthError } from "@/lib/auth-utils";
import { supabase } from "@/lib/supabase";

export default function ResetPasswordForm() {
  const router = useRouter();
  const { loading: authLoading, user } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(friendlyAuthError(updateError));
      setSaving(false);
      return;
    }

    // A new password should end every other signed-in session.
    await supabase.auth.signOut({ scope: "others" }).catch(() => undefined);
    router.replace("/dashboard");
  };

  if (authLoading) {
    return (
      <AuthLayout title="Checking your link">
        <div className="flex items-center gap-3 text-sm text-muted">
          <Spinner className="h-4 w-4 text-primary" />
          One moment...
        </div>
      </AuthLayout>
    );
  }

  if (!user) {
    return (
      <AuthLayout
        title="Reset link expired"
        subtitle="This link is invalid, already used, or was opened in a different browser. Request a new one to continue."
      >
        <Link href="/forgot-password" className={buttonStyles({ size: "lg", className: "w-full" })}>
          Request a new link
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Choose a new password">
      <form onSubmit={submit} className="space-y-5">
        <Field label="New password" hint="At least 8 characters.">
          <PasswordInput
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <Field label="Confirm new password">
          <PasswordInput
            required
            minLength={8}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </Field>
        {error && <Alert tone="danger">{error}</Alert>}
        <Button type="submit" size="lg" className="w-full" loading={saving}>
          {saving ? "Saving..." : "Update password"}
        </Button>
      </form>
    </AuthLayout>
  );
}
