"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import type { FormEvent } from "react";

import { AuthCard } from "@/components/auth-card";
import { Alert, Button, ButtonLink, Field, Illustration, PageLoading, PasswordInput } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { formatCountdown, useRetryCooldown } from "@/lib/use-retry-cooldown";

function ResetForm() {
  const token = useSearchParams().get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const cooldown = useRetryCooldown(() => setError(null));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api("/auth/reset-password", { method: "POST", body: { token, new_password: password }, auth: false });
      setDone(true);
    } catch (err) {
      setError(messageOf(err));
      cooldown.noteError(err);
    } finally {
      setSubmitting(false);
    }
  }

  if (!token) {
    return (
      <AuthCard title="Reset link missing">
        <Alert tone="error">This page needs the link from your password reset email.</Alert>
        <ButtonLink href="/forgot-password" variant="secondary" className="mt-4 w-full">
          Request a new link
        </ButtonLink>
      </AuthCard>
    );
  }

  if (done) {
    return (
      <AuthCard title="Password updated">
        <div className="flex flex-col items-center gap-4 text-center">
          <Illustration name="success" className="h-32" />
          <p role="status" className="text-base text-ink">
            Your password has been reset. You can now log in with it.
          </p>
          <ButtonLink href="/login" size="lg" className="w-full">
            Log in
          </ButtonLink>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Choose a new password"
      footer={
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">
          Back to log in
        </Link>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="New password" htmlFor="password" hint="At least 8 characters.">
          <PasswordInput id="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Confirm new password" htmlFor="confirm">
          <PasswordInput id="confirm" autoComplete="new-password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        {error && <Alert tone={cooldown.secondsLeft ? "warning" : "error"}>{error}</Alert>}
        <Button type="submit" className="w-full" size="lg" loading={submitting} disabled={cooldown.secondsLeft > 0}>
          {cooldown.secondsLeft ? `Try again in ${formatCountdown(cooldown.secondsLeft)}` : submitting ? "Saving…" : "Reset password"}
        </Button>
      </form>
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <ResetForm />
    </Suspense>
  );
}
