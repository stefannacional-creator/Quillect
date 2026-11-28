"use client";

import Link from "next/link";
import { useState } from "react";
import { Mail } from "lucide-react";

import AuthLayout from "@/components/auth/AuthLayout";
import { Alert, Button, Field, Input } from "@/components/ui";
import { friendlyAuthError } from "@/lib/auth-utils";
import { getOAuthCallbackUrl } from "@/lib/oauth";
import { supabase } from "@/lib/supabase";

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: getOAuthCallbackUrl(),
    });
    setLoading(false);

    if (resetError) {
      setError(friendlyAuthError(resetError));
      return;
    }
    setSent(true);
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your account email and we'll send you a link to choose a new password."
      footer={
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <Alert tone="success">
          If an account exists for {email.trim()}, a reset link is on its way. Open it in this
          browser.
        </Alert>
      ) : (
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
          {error && <Alert tone="danger">{error}</Alert>}
          <Button type="submit" size="lg" className="w-full" loading={loading}>
            {loading ? "Sending..." : "Send reset link"}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
