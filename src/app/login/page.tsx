"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import type { FormEvent } from "react";

import { AuthCard } from "@/components/auth-card";
import { Alert, Button, Field, Input, PageLoading } from "@/components/ui";
import { messageOf } from "@/lib/api";
import { dashboardPath, useAuth } from "@/lib/auth";
import { formatCountdown, useRetryCooldown } from "@/lib/use-retry-cooldown";

/** Only same-site paths are honoured, so ?next= can't bounce users to another site. */
function safeNext(next: string | null): string | null {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}

function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const cooldown = useRetryCooldown(() => setError(null));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const session = await login(email.trim(), password);
      router.replace(next ?? dashboardPath(session.view));
    } catch (err) {
      setError(messageOf(err));
      cooldown.noteError(err);
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Log in"
      subtitle="Welcome back to MedConnect."
      footer={
        <>
          New to MedConnect?{" "}
          <Link href="/register" className="font-semibold text-brand-700 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {next && <Alert tone="info">Please log in to continue.</Alert>}
        <Field label="Email or mobile number" htmlFor="email" hint="e.g. you@example.com or 0300 1234567">
          <Input id="email" type="text" inputMode="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" htmlFor="password">
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <div className="text-right">
          <Link href="/forgot-password" className="text-sm font-medium text-brand-700 hover:underline">
            Forgot password?
          </Link>
        </div>
        {error && <Alert tone={cooldown.secondsLeft ? "warning" : "error"}>{error}</Alert>}
        <Button type="submit" className="w-full" size="lg" disabled={submitting || cooldown.secondsLeft > 0}>
          {cooldown.secondsLeft ? `Try again in ${formatCountdown(cooldown.secondsLeft)}` : submitting ? "Logging in…" : "Log in"}
        </Button>
      </form>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <LoginForm />
    </Suspense>
  );
}
