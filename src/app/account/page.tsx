"use client";

import { BadgeCheck, Clock, Stethoscope, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { RequireRole } from "@/components/require-role";
import { SignOutEverywhere } from "@/components/sign-out-everywhere";
import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  PageLoading,
  PasswordInput,
  SectionHeading,
  SkeletonText,
} from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Account, AssistantInvitation, Role } from "@/lib/types";

function Verified({ at }: { at: string | null }) {
  return at ? (
    <Badge tone="success" icon={<BadgeCheck aria-hidden />}>
      Confirmed
    </Badge>
  ) : (
    <Badge tone="warning" icon={<Clock aria-hidden />}>
      Not confirmed
    </Badge>
  );
}

const ROLE_ICONS: Record<Role, typeof UserRound> = { patient: UserRound, doctor: Stethoscope };

/** Confirm an email or number with a 6-digit code. */
function VerifyContact({ channel, onDone }: { channel: "email" | "phone"; onDone: (a: Account) => void }) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ sent_to: string }>("/auth/verify/send", { method: "POST", body: { channel } });
      setSentTo(r.sent_to);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  async function confirm(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(await api<Account>("/auth/verify/confirm", { method: "POST", body: { channel, code: code.trim() } }));
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 rounded-card-sm border border-line bg-surface-tint p-4">
      {!sentTo ? (
        <Button size="sm" variant="secondary" onClick={send} loading={busy}>
          {busy ? "Sending…" : `Send a code to confirm this ${channel === "email" ? "email" : "number"}`}
        </Button>
      ) : (
        <form onSubmit={confirm} className="flex flex-wrap items-end gap-3">
          <Field
            label={`Code sent to ${sentTo}`}
            htmlFor={`code-${channel}`}
            hint="Printed in the backend terminal until SMS/email delivery is set up."
            className="min-w-0 flex-1 basis-56"
          >
            <Input id={`code-${channel}`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" required value={code} onChange={(e) => setCode(e.target.value)} />
          </Field>
          <Button type="submit" loading={busy}>
            {busy ? "Checking…" : "Confirm"}
          </Button>
        </form>
      )}
      {error && (
        <Alert tone="error" className="mt-3">
          {error}
        </Alert>
      )}
    </div>
  );
}

function ContactForm({ account, onSaved }: { account: Account; onSaved: (a: Account) => void }) {
  const [email, setEmail] = useState(account.email ?? "");
  const [phone, setPhone] = useState(account.phone ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const saved = await api<Account>("/auth/me/contact", {
        method: "PUT",
        body: { email: email.trim() || null, phone: phone.trim() || null, current_password: password },
      });
      setPassword("");
      setMessage({ tone: "success", text: "Saved. A changed email or number needs to be confirmed again." });
      onSaved(saved);
    } catch (err) {
      setMessage({ tone: "error", text: messageOf(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
      <Field label="Email" htmlFor="c-email">
        <Input id="c-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Mobile number" htmlFor="c-phone" hint="e.g. 0300 1234567">
        <Input id="c-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <Field label="Current password" htmlFor="c-pw" hint="Needed to change how you sign in.">
        <PasswordInput id="c-pw" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <div className="flex items-end">
        <Button type="submit" loading={busy}>
          {busy ? "Saving…" : "Save sign-in details"}
        </Button>
      </div>
      {message && (
        <div className="sm:col-span-2">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      )}
    </form>
  );
}

function AccountPage() {
  const { account, reloadAccount, session, setView } = useAuth();
  const router = useRouter();
  const [me, setMe] = useState<Account | null>(account);
  const [invites, setInvites] = useState<AssistantInvitation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<null | { kind: "doctor" } | { kind: "decline" | "leave"; id: number; name: string }>(null);
  const [editing, setEditing] = useState(false);
  /** The invitation being accepted, so its button can't be pressed twice. */
  const [accepting, setAccepting] = useState<number | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [a, i] = await Promise.all([api<Account>("/auth/me"), api<AssistantInvitation[]>("/auth/me/assistant-invitations")]);
      setMe(a);
      setInvites(i);
    } catch (e) {
      setError(messageOf(e));
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load on open
    load();
  }, [load]);

  async function changed(a: Account) {
    setMe(a);
    await reloadAccount();
  }

  async function becomeDoctor() {
    const a = await api<Account>("/auth/me/become-doctor", { method: "POST" });
    await changed(a);
    setConfirming(null);
    setView("doctor");
    router.push("/doctor/profile?welcome=1");
  }

  async function respond(id: number, accept: boolean) {
    if (accept) setAccepting(id);
    try {
      const a = await api<Account>(`/auth/me/assistant-invitations/${id}/${accept ? "accept" : "decline"}`, { method: "POST" });
      await changed(a);
      await load();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      if (accept) setAccepting(null);
    }
  }

  async function leave(id: number) {
    const a = await api<Account>(`/auth/me/assistant-invitations/${id}`, { method: "DELETE" });
    await changed(a);
    await load();
  }

  if (!me) {
    return error ? (
      <Container size="narrow" className="py-8 lg:py-10">
        <ErrorState title="We couldn't load your account" message={error} onRetry={load} />
      </Container>
    ) : (
      <PageLoading label="Loading your account…" />
    );
  }

  const pending = (invites ?? []).filter((i) => i.status === "invited");
  const active = (invites ?? []).filter((i) => i.status === "active");

  return (
    <Container size="narrow" className="py-8 lg:py-10">
      <PageHeader title="Account" subtitle="How you sign in, what your account can do, and the doctors you assist." />
      {(error || me.needs_verification) && (
        <div className="mt-6 space-y-3">
          {error && <Alert tone="error">{error}</Alert>}
          {me.needs_verification && <Alert tone="warning">Please confirm your mobile number or email before booking an appointment.</Alert>}
        </div>
      )}

      <Card as="section" className="mt-6">
        <SectionHeading title="Sign-in details" />
        <dl className="mt-4 space-y-4">
          <div>
            <dt className="text-sm text-slate-500">Email</dt>
            <dd className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="min-w-0 break-all font-medium text-ink">{me.email ?? "—"}</span>
              {me.email && <Verified at={me.email_verified_at} />}
            </dd>
            {me.email && !me.email_verified_at && <VerifyContact channel="email" onDone={changed} />}
          </div>
          <div>
            <dt className="text-sm text-slate-500">Mobile number</dt>
            <dd className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="min-w-0 break-all font-medium text-ink">{me.phone ?? "—"}</span>
              {me.phone && <Verified at={me.phone_verified_at} />}
            </dd>
            {me.phone && !me.phone_verified_at && <VerifyContact channel="phone" onDone={changed} />}
          </div>
        </dl>
        {editing ? (
          <ContactForm
            account={me}
            onSaved={(a) => {
              changed(a);
              setEditing(false);
            }}
          />
        ) : (
          <Button variant="secondary" size="sm" className="mt-5" onClick={() => setEditing(true)}>
            Change email or mobile number
          </Button>
        )}
      </Card>

      <Card as="section" className="mt-6">
        <SectionHeading title="Your account" />
        <p className="mt-2 text-sm text-slate-600">
          {me.roles.includes("doctor")
            ? "This account is a patient account and a doctor account: switch between them from the menu. As a patient you can book care for yourself and your family."
            : "This is a patient account. If you're a doctor, you can add the doctor role to this same account — no second sign-up."}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {me.roles.map((r) => {
            const Icon = ROLE_ICONS[r] ?? UserRound;
            return (
              <Badge key={r} tone="brand" size="md" icon={<Icon aria-hidden />} className="capitalize">
                {r}
              </Badge>
            );
          })}
        </div>
        {!me.roles.includes("doctor") && (
          <Button className="mt-5" icon={<Stethoscope aria-hidden />} onClick={() => setConfirming({ kind: "doctor" })}>
            I&apos;m a doctor — add the doctor role
          </Button>
        )}
      </Card>

      <Card as="section" className="mt-6">
        <SectionHeading title="Doctor's assistant" />
        <p className="mt-2 text-sm text-slate-600">
          A doctor can invite you to help manage their appointments and schedule. You never see patients&apos; medical records.
        </p>
        <div className="mt-4">
          {!invites && (
            <div role="status" aria-live="polite">
              <span className="sr-only">Loading invitations…</span>
              <SkeletonText lines={2} />
            </div>
          )}
          {invites && pending.length === 0 && active.length === 0 && (
            <EmptyState compact illustration="doctor" title="No invitations yet">
              When a doctor invites you to assist them, it will appear here.
            </EmptyState>
          )}
          {(pending.length > 0 || active.length > 0) && (
            <ul className="space-y-3">
              {pending.map((i) => (
                <li key={i.id} className="rounded-card-sm border border-warning-200 bg-warning-50 p-4">
                  <p className="font-medium text-ink">
                    {i.doctor_name ?? "A doctor"} {i.doctor_specialty && <span className="text-slate-600">· {i.doctor_specialty}</span>} invited you
                  </p>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Can manage: {[i.can_manage_appointments && "appointments", i.can_manage_schedule && "schedule", i.can_manage_payments && "payments"].filter(Boolean).join(", ")}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" loading={accepting === i.id} onClick={() => respond(i.id, true)}>
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={accepting === i.id}
                      onClick={() => setConfirming({ kind: "decline", id: i.id, name: i.doctor_name ?? "this doctor" })}
                    >
                      Decline
                    </Button>
                  </div>
                </li>
              ))}
              {active.map((i) => (
                <li key={i.id} className="rounded-card-sm border border-line p-4">
                  <p className="font-medium text-ink">Assistant for {i.doctor_name ?? "a doctor"}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        setView("assistant", i.doctor_id);
                        router.push("/doctor");
                      }}
                      disabled={session?.view === "assistant" && session.assistantFor?.doctor_id === i.doctor_id}
                    >
                      Work as their assistant
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setConfirming({ kind: "leave", id: i.id, name: i.doctor_name ?? "this doctor" })}>
                      Stop being their assistant
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <div className="mt-6">
        <SignOutEverywhere />
      </div>

      {confirming?.kind === "doctor" && (
        <ConfirmDialog
          title="Add the doctor role?"
          confirmLabel="Add the doctor role"
          busyLabel="Adding…"
          onConfirm={becomeDoctor}
          onClose={() => setConfirming(null)}
        >
          <p>You&apos;ll get a draft doctor profile to complete and submit for verification. Patients can find you once Hamara Doctor has checked your PMDC registration.</p>
          <p>Your patient side — profile, family and appointments — stays as it is.</p>
        </ConfirmDialog>
      )}
      {confirming && confirming.kind !== "doctor" && (
        <ConfirmDialog
          title={confirming.kind === "decline" ? "Decline the invitation?" : "Stop being their assistant?"}
          confirmLabel={confirming.kind === "decline" ? "Decline" : "Stop"}
          busyLabel="Saving…"
          tone="danger"
          onConfirm={async () => {
            if (confirming.kind === "decline") await respond(confirming.id, false);
            else await leave(confirming.id);
            setConfirming(null);
          }}
          onClose={() => setConfirming(null)}
        >
          <p>
            {confirming.kind === "decline"
              ? `${confirming.name} would need to invite you again.`
              : `You won't be able to manage ${confirming.name}'s appointments any more.`}
          </p>
        </ConfirmDialog>
      )}
    </Container>
  );
}

export default function Page() {
  return (
    <RequireRole>
      <AccountPage />
    </RequireRole>
  );
}
