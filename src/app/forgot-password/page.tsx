"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";

import { AuthCard } from "@/components/auth-card";
import { Alert, Button, ButtonLink, Field, Input } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { formatCountdown, useRetryCooldown } from "@/lib/use-retry-cooldown";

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

  const tab = (value: "email" | "phone", label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === value}
      onClick={() => {
        setMode(value);
        setError(null);
      }}
      className={`flex-1 rounded-md px-3 py-2 text-sm font-semibold ${mode === value ? "bg-white text-brand-800 shadow-sm" : "text-slate-600"}`}
    >
      {label}
    </button>
  );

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
      {done ? (
        <div className="space-y-4">
          <Alert tone="success">Your password has been reset. You can log in with it now.</Alert>
          <ButtonLink href="/login" className="w-full">Log in</ButtonLink>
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
            <Input id="password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm">
            <Input id="confirm" type="password" autoComplete="new-password" minLength={8} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          {error && <Alert tone={cooldown.secondsLeft ? "warning" : "error"}>{error}</Alert>}
          <Button type="submit" className="w-full" size="lg" disabled={submitting || cooldown.secondsLeft > 0}>
            {submitting ? "Saving…" : "Set new password"}
          </Button>
          <button type="button" className="w-full text-sm font-medium text-brand-700 hover:underline" onClick={() => setSent(null)}>
            Send another code
          </button>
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
          <div role="tablist" aria-label="Reset with" className="flex gap-1 rounded-lg bg-slate-100 p-1">
            {tab("email", "Email")}
            {tab("phone", "Mobile number")}
          </div>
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
          <Button type="submit" className="w-full" size="lg" disabled={submitting || cooldown.secondsLeft > 0}>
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
