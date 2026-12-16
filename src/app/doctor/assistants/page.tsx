"use client";

import { Send, UserRoundPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { RequireRole } from "@/components/require-role";
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Container,
  EmptyState,
  Field,
  Input,
  PageHeader,
  SectionHeading,
  Skeleton,
  SkeletonText,
} from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import type { StaffAssistant } from "@/lib/types";

const PERMS = [
  ["can_manage_appointments", "Appointments", "See your appointments (without patients' reasons or records), accept, cancel, move them, mark no-shows"],
  ["can_manage_schedule", "Schedule", "Change your hours and days off, close or reopen single times"],
  ["can_manage_payments", "Payments", "See payments and mark cash fees paid"],
] as const;

type Perm = (typeof PERMS)[number][0];

function AssistantsPage() {
  const [rows, setRows] = useState<StaffAssistant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [contact, setContact] = useState("");
  const [name, setName] = useState("");
  const [perms, setPerms] = useState<Record<Perm, boolean>>({ can_manage_appointments: true, can_manage_schedule: true, can_manage_payments: false });
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<StaffAssistant | null>(null);
  // The permission change in flight (one at a time per assistant), so its checkbox waits.
  const [pending, setPending] = useState<string | null>(null);

  const load = useCallback(() => api<StaffAssistant[]>("/doctors/me/assistants").then(setRows).catch((e) => setError(messageOf(e))), []);
  useEffect(() => {
    load();
  }, [load]);

  async function invite(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const isEmail = contact.includes("@");
    try {
      await api("/doctors/me/assistants", {
        method: "POST",
        body: { ...(isEmail ? { email: contact.trim() } : { phone: contact.trim() }), name: name.trim() || null, ...perms },
      });
      setContact("");
      setName("");
      await load();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(row: StaffAssistant, perm: Perm) {
    setPending(`${row.id}:${perm}`);
    try {
      await api(`/doctors/me/assistants/${row.id}`, { method: "PATCH", body: { [perm]: !row[perm] } });
      await load();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setPending(null);
    }
  }

  return (
    <Container size="narrow" className="py-8 lg:py-10">
      <PageHeader
        eyebrow="Doctor dashboard"
        title="Assistants"
        subtitle="Let a receptionist or assistant manage your appointments and schedule with their own Hamara Doctor login. They never see medical records, consultation notes or prescriptions."
      />
      {error && (
        <div className="mt-6">
          <Alert
            tone="error"
            action={
              rows === null ? (
                <Button variant="secondary" size="sm" onClick={load}>
                  Try again
                </Button>
              ) : undefined
            }
          >
            {error}
          </Alert>
        </div>
      )}
      <Card as="section" className="mt-6">
        <h2 id="invite-title" className="text-h3">
          Invite someone
        </h2>
        <form onSubmit={invite} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Their email or mobile number" htmlFor="as-contact" hint="If they don't have an account yet, they'll find the invitation when they sign up with it.">
            <Input id="as-contact" required value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="off" />
          </Field>
          <Field label="Name (for you)" htmlFor="as-name" optional>
            <Input id="as-name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Clinic reception" />
          </Field>
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-semibold text-ink">They can manage</legend>
            <div className="mt-1 divide-y divide-line">
              {PERMS.map(([key, label, text]) => (
                <Checkbox key={key} label={label} hint={text} checked={perms[key]} onChange={(e) => setPerms({ ...perms, [key]: e.target.checked })} />
              ))}
            </div>
          </fieldset>
          <div className="sm:col-span-2">
            <Button type="submit" loading={busy} icon={<Send aria-hidden />}>
              {busy ? "Inviting…" : "Send invitation"}
            </Button>
          </div>
        </form>
      </Card>

      <section className="mt-8" aria-labelledby="assistants-title">
        <SectionHeading title="Your assistants" className="mb-4" />
        <div className="space-y-3">
          {rows === null && !error && (
            <div role="status" aria-label="Loading assistants" className="space-y-3">
              {[0, 1].map((i) => (
                <Card key={i}>
                  <Skeleton className="h-4 w-1/3" />
                  <SkeletonText lines={1} className="mt-2" />
                  <div className="mt-3 flex gap-4">
                    <Skeleton className="h-5 w-24" />
                    <Skeleton className="h-5 w-20" />
                    <Skeleton className="h-5 w-20" />
                  </div>
                </Card>
              ))}
            </div>
          )}
          {rows?.length === 0 && (
            <EmptyState
              title="No assistants yet"
              illustration="family"
              compact
              action={
                <Button variant="secondary" icon={<UserRoundPlus aria-hidden />} onClick={() => document.getElementById("as-contact")?.focus()}>
                  Invite someone
                </Button>
              }
            >
              Invite a receptionist or assistant with the form above.
            </EmptyState>
          )}
          {rows?.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 break-all font-semibold text-ink">{r.name ?? r.invite_email ?? r.invite_phone}</p>
                    <Badge tone={r.status === "active" ? "success" : "warning"}>{r.status === "active" ? "Active" : "Invitation sent"}</Badge>
                  </div>
                  <p className="mt-0.5 break-all text-sm text-slate-600">
                    {[r.invite_email, r.invite_phone].filter(Boolean).join(" · ")}
                    {r.status !== "active" && " · waiting for them to accept"}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-x-4">
                    {PERMS.map(([key, label]) => (
                      <Checkbox
                        key={key}
                        label={label}
                        checked={r[key]}
                        disabled={pending === `${r.id}:${key}`}
                        aria-busy={pending === `${r.id}:${key}` || undefined}
                        onChange={() => toggle(r, key)}
                      />
                    ))}
                  </div>
                </div>
                <Button size="sm" variant="danger" onClick={() => setRemoving(r)}>
                  Remove
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </section>
      {removing && (
        <ConfirmDialog
          title="Remove this assistant?"
          confirmLabel="Remove"
          busyLabel="Removing…"
          tone="danger"
          onConfirm={async () => {
            await api(`/doctors/me/assistants/${removing.id}`, { method: "DELETE" });
            setRemoving(null);
            await load();
          }}
          onClose={() => setRemoving(null)}
        >
          <p>{removing.name ?? removing.invite_email ?? removing.invite_phone} won&apos;t be able to manage your appointments any more.</p>
        </ConfirmDialog>
      )}
    </Container>
  );
}

export default function Page() {
  return (
    <RequireRole role="doctor">
      <AssistantsPage />
    </RequireRole>
  );
}
