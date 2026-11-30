"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";

import { AuthCard } from "@/components/auth-card";
import { Alert, Button, ButtonLink, Field, Illustration, Input, PasswordInput, SegmentedControl, Stepper } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { formatCountdown, useRetryCooldown } from "@/lib/use-retry-cooldown";

const EMAIL_STEPS = ["Your email", "Check your inbox"];
const PHONE_STEPS = ["Your number", "Code & new password", "Done"];

/** Reset by email (a link) or by mobile number (a 6-digit code, then a new password here). */
export default function ForgotPasswordPage() {
  const [mode, setMode] = useState<"email" | "phone">("email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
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
        body: mode === "email" ? { email: email.trim() } : { phone: phone.trim() },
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

  async function reset(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api("/auth/reset-password", {
        method: "POST",
        body: { phone: phone.trim(), code: code.trim(), new_password: password },
        auth: false,
      });
      setDone(true);
    } catch (err) {
      setError(messageOf(err));
      cooldown.noteError(err);
    } finally {
      setSubmitting(false);
    }
  }

  const steps = mode === "email" ? EMAIL_STEPS : PHONE_STEPS;
  const step = done ? 2 : sent ? 1 : 0;

  return (
    <AuthCard
      title="Reset your password"
      subtitle={mode === "email" ? "We'll email you a reset link." : "We'll text a 6-digit code to your mobile number."}
      footer={
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">
          Back to log in
        </Link>
      }
    >
      <Stepper steps={steps} current={step} className="mb-6" />
      {done ? (
        <div className="flex flex-col items-center gap-4 text-center">
          <Illustration name="success" className="h-32" />
          <p role="status" className="text-base text-ink">
            Your password has been reset. You can log in with it now.
          </p>
          <ButtonLink href="/login" size="lg" className="w-full">
            Log in
          </ButtonLink>
        </div>
      ) : sent && mode === "phone" ? (
        <form onSubmit={reset} className="space-y-4">
          <Alert tone="success">{sent}</Alert>
          <p className="text-sm text-slate-600">
            Text messages aren&apos;t set up yet in this build: the code is printed in the terminal where the backend is running.
          </p>
          <Field label="6-digit code" htmlFor="code">
            <Input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} />
          </Field>
          <Field label="New password" htmlFor="password" hint="At least 8 characters.">
            <PasswordInput id="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm">
            <PasswordInput id="confirm" autoComplete="new-password" minLength={8} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          {error && <Alert tone={cooldown.secondsLeft ? "warning" : "error"}>{error}</Alert>}
          <Button type="submit" className="w-full" size="lg" loading={submitting} disabled={cooldown.secondsLeft > 0}>
            {submitting ? "Saving…" : "Set new password"}
          </Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => setSent(null)}>
            Send another code
          </Button>
        </form>
      ) : sent ? (
        <div className="space-y-4">
          <Alert tone="success">{sent}</Alert>
          <p className="text-sm text-slate-600">
            Email delivery isn&apos;t set up yet in this build: the reset link is printed in the terminal where the
            backend is running.
          </p>
        </div>
      ) : (
        <form onSubmit={send} className="space-y-4">
          <SegmentedControl
            label="Reset with"
            className="w-full [&>button]:flex-1"
            value={mode}
            onChange={(value) => {
              setMode(value);
              setError(null);
            }}
            options={[
              { value: "email", label: "Email" },
              { value: "phone", label: "Mobile number" },
            ]}
          />
          {mode === "email" ? (
            <Field label="Email" htmlFor="email">
              <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
          ) : (
            <Field label="Mobile number" htmlFor="phone" hint="e.g. 0300 1234567">
              <Input id="phone" type="tel" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
          )}
          {error && <Alert tone={cooldown.secondsLeft ? "warning" : "error"}>{error}</Alert>}
          <Button type="submit" className="w-full" size="lg" loading={submitting} disabled={cooldown.secondsLeft > 0}>
            {cooldown.secondsLeft
              ? `Try again in ${formatCountdown(cooldown.secondsLeft)}`
              : submitting
                ? "Sending…"
                : mode === "email"
                  ? "Send reset link"
                  : "Text me a code"}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
