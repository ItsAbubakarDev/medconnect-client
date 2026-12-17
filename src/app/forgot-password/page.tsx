"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";

import { AuthCard } from "@/components/auth-card";
import { Alert, Button, Field, Input, Stepper } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { formatCountdown, useRetryCooldown } from "@/lib/use-retry-cooldown";

const STEPS = ["Your email", "Check your inbox"];

/**
 * Reset by email only, with a link. The API can also reset by a code texted to a mobile number,
 * but there's no SMS provider to send it, so it isn't offered here.
 */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const cooldown = useRetryCooldown(() => setError(null));

  async function send(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await api<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        body: { email: email.trim() },
        auth: false,
      });
      setSent(res.message);
    } catch (err) {
      setError(messageOf(err));
      cooldown.noteError(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Reset your password"
      subtitle="We'll email you a reset link."
      footer={
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">
          Back to log in
        </Link>
      }
    >
      <Stepper steps={STEPS} current={sent ? 1 : 0} className="mb-6" />
      {sent ? (
        <div className="space-y-4">
          <Alert tone="success">{sent}</Alert>
          <p className="text-sm text-slate-600">It can take a minute to arrive. Check your spam folder too. The link works once and expires after 15 minutes.</p>
          <Button variant="ghost" className="w-full" onClick={() => setSent(null)}>
            Use a different email
          </Button>
        </div>
      ) : (
        <form onSubmit={send} className="space-y-4">
          <Field label="Email" htmlFor="email">
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {error && <Alert tone={cooldown.secondsLeft ? "warning" : "error"}>{error}</Alert>}
          <Button type="submit" className="w-full" size="lg" loading={submitting} disabled={cooldown.secondsLeft > 0}>
            {cooldown.secondsLeft ? `Try again in ${formatCountdown(cooldown.secondsLeft)}` : submitting ? "Sending…" : "Send reset link"}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
