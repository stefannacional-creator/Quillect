"use client";

import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";

import { displayNameOf } from "@/components/layout/nav";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Alert,
  Button,
  Field,
  Input,
  PageHeader,
  PasswordInput,
  Panel,
  ThemeToggle,
} from "@/components/ui";
import { updateProfile } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { friendlyAuthError } from "@/lib/auth-utils";
import { supabase } from "@/lib/supabase";

function ProfileSection() {
  const { user } = useAuth();
  const toast = useToast();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(displayNameOf(user));
  }, [user]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await updateProfile(name.trim());
      // Keep the sign-in record in step so the sidebar updates straight away.
      await supabase.auth.updateUser({ data: { display_name: name.trim() } });
      toast.success("Profile updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update your profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel title="Profile">
      <form onSubmit={save} className="space-y-5 p-5">
        <Field label="Display name">
          <Input
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Email" hint="Your sign-in email can't be changed here.">
          <Input value={user?.email ?? ""} readOnly disabled />
        </Field>
        <Button type="submit" loading={saving} disabled={!name.trim() || name.trim() === displayNameOf(user)}>
          Save changes
        </Button>
      </form>
    </Panel>
  );
}

function PasswordSection() {
  const toast = useToast();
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
    await supabase.auth.signOut({ scope: "others" }).catch(() => undefined);
    setPassword("");
    setConfirmPassword("");
    setSaving(false);
    toast.success("Password updated. Other devices were signed out.");
  };

  return (
    <Panel title="Password">
      <form onSubmit={submit} className="space-y-5 p-5">
        <Field label="New password" hint="At least 8 characters.">
          <PasswordInput
            autoComplete="new-password"
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <Field label="Confirm new password">
          <PasswordInput
            autoComplete="new-password"
            minLength={8}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </Field>
        {error && <Alert tone="danger">{error}</Alert>}
        <Button type="submit" loading={saving} disabled={!password}>
          Update password
        </Button>
      </form>
    </Panel>
  );
}

function SessionSection() {
  const { signOut } = useAuth();
  const toast = useToast();

  const signOutOthers = async () => {
    const { error } = await supabase.auth.signOut({ scope: "others" });
    if (error) toast.error(friendlyAuthError(error));
    else toast.success("Signed out of all other devices.");
  };

  return (
    <Panel title="Appearance and sessions">
      <div className="divide-y divide-border">
        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <p className="text-sm font-medium text-fg">Theme</p>
            <p className="text-sm text-muted">Switch between light and dark.</p>
          </div>
          <ThemeToggle />
        </div>
        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <p className="text-sm font-medium text-fg">Other devices</p>
            <p className="text-sm text-muted">Sign out everywhere except this browser.</p>
          </div>
          <Button variant="secondary" onClick={() => void signOutOthers()}>
            Sign out others
          </Button>
        </div>
        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <p className="text-sm font-medium text-fg">This device</p>
            <p className="text-sm text-muted">You will need to sign in again.</p>
          </div>
          <Button variant="secondary" icon={<LogOut className="h-4 w-4" />} onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    </Panel>
  );
}

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader eyebrow="Settings" title="Your account" description="Manage how you appear and how you sign in." />
      <ProfileSection />
      <PasswordSection />
      <SessionSection />
    </div>
  );
}
