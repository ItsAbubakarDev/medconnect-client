"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { AuthCard } from "@/components/auth-card";
import { Alert, Button, Field, Input, PageLoading, PasswordInput } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { dashboardPath, useAuth } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";
import type { Account } from "@/lib/types";
import { formatCountdown, useRetryCooldown } from "@/lib/use-retry-cooldown";

/** How long "Send a new code" rests after a code goes out, so the first one can arrive. */
const RESEND_SECONDS = 30;

/**
 * The step between signing up and using the account: enter the 6-digit code we emailed. An
 * account that hasn't done it is brought here from every signed-in page (RequireRole).
 */
function VerifyForm() {
  const { status, session, account, needsVerification, reloadAccount } = useAuth();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"send" | "confirm" | null>(null);
  const [changing, setChanging] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const cooldown = useRetryCooldown(() => setError(null));
  const { noteError } = cooldown;

  const email = needsVerification ? (account?.email ?? null) : null;

  useEffect(() => {
    if (status === "anonymous") router.replace("/login");
    else if (session && account && !needsVerification) router.replace(next ?? dashboardPath(session.view));
  }, [status, session, account, needsVerification, next, router]);

  useEffect(() => {
    if (!resendIn) return;
    const id = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  const send = useCallback(
    async (resend: boolean) => {
      setBusy("send");
      setError(null);
      setNotice(null);
      try {
        // resend: false leaves a code that's already in their inbox alone (reopening the page).
        const r = await api<{ sent_to: string }>("/auth/verify/send", { method: "POST", body: { channel: "email", resend } });
        setSentTo(r.sent_to);
        setResendIn(RESEND_SECONDS);
        if (resend) setNotice("We sent a new code. Earlier ones no longer work.");
      } catch (e) {
        setError(messageOf(e));
        noteError(e);
      } finally {
        setBusy(null);
      }
    },
    [noteError],
  );

  // The first code goes out by itself, once per address.
  const sentFor = useRef<string | null>(null);
  useEffect(() => {
    if (!email || sentFor.current === email) return;
    sentFor.current = email;
    void send(false);
  }, [email, send]);

  async function confirm(e: FormEvent) {
    e.preventDefault();
    setBusy("confirm");
    setError(null);
    setNotice(null);
    try {
      await api<Account>("/auth/verify/confirm", { method: "POST", body: { channel: "email", code } });
      await reloadAccount(); // the account is open now: the effect above moves on
    } catch (err) {
      setError(messageOf(err));
      setCode("");
      setBusy(null);
    }
  }

  if (!session || !account || !needsVerification) return <PageLoading />;

  // An account from before email was required has none to send a code to.
  if (!email || changing) {
    return (
      <ChangeEmail
        current={email}
        onSaved={async () => {
          await reloadAccount();
          setChanging(false);
          setCode("");
          setSentTo(null);
          setResendIn(0);
        }}
        onCancel={email ? () => setChanging(false) : undefined}
      />
    );
  }

  return (
    <AuthCard
      title="Confirm your email"
      subtitle={
        sentTo
          ? `We sent a 6-digit code to ${email}. Enter it to start using your account.`
          : `Enter the 6-digit code we send to ${email} to start using your account.`
      }
    >
      <form onSubmit={confirm} className="space-y-4">
        <Field label="6-digit code" htmlFor="code" hint="It can take a minute to arrive. Check your spam folder too.">
          <Input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            required
            maxLength={6}
            pattern="\d{6}"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="text-center text-xl font-semibold tracking-[0.4em] tabular-nums"
          />
        </Field>
        {notice && <Alert tone="success">{notice}</Alert>}
        {error && <Alert tone={cooldown.secondsLeft ? "warning" : "error"}>{error}</Alert>}
        <Button type="submit" className="w-full" size="lg" loading={busy === "confirm"} disabled={code.length !== 6}>
          {busy === "confirm" ? "Checking…" : "Confirm"}
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => send(true)}
            loading={busy === "send"}
            disabled={busy !== null || resendIn > 0 || cooldown.secondsLeft > 0}
          >
            {busy === "send"
              ? "Sending…"
              : cooldown.secondsLeft
                ? `New code in ${formatCountdown(cooldown.secondsLeft)}`
                : resendIn
                  ? `Send a new code in ${formatCountdown(resendIn)}`
                  : "Send a new code"}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setChanging(true)} disabled={busy !== null}>
            Wrong email address?
          </Button>
        </div>
      </form>
    </AuthCard>
  );
}

/** Correct a mistyped address (or add a missing one); the code then goes to the new one. */
function ChangeEmail({ current, onSaved, onCancel }: { current: string | null; onSaved: () => Promise<void>; onCancel?: () => void }) {
  const [email, setEmail] = useState(current ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api<Account>("/auth/me/contact", { method: "PUT", body: { email: email.trim(), current_password: password } });
      await onSaved();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title={current ? "Change your email" : "Add your email"}
      subtitle="We'll send your 6-digit code there. You'll also log in with this address."
    >
      <form onSubmit={save} className="space-y-4">
        <Field label="Email" htmlFor="new-email">
          <Input id="new-email" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Your password" htmlFor="new-email-password">
          <PasswordInput id="new-email-password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" className="w-full" size="lg" loading={busy}>
          {busy ? "Saving…" : "Save and send the code"}
        </Button>
        {onCancel && (
          <Button variant="ghost" className="w-full" onClick={onCancel} disabled={busy}>
            Go back
          </Button>
        )}
      </form>
    </AuthCard>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <VerifyForm />
    </Suspense>
  );
}
