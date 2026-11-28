"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { RequireRole } from "@/components/require-role";
import { Alert, Button, Card, Container, EmptyState, Field, Input, PageHeader } from "@/components/ui";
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
    try {
      await api(`/doctors/me/assistants/${row.id}`, { method: "PATCH", body: { [perm]: !row[perm] } });
      await load();
    } catch (e) {
      setError(messageOf(e));
    }
  }

  return (
    <Container className="max-w-4xl py-10">
      <PageHeader title="Assistants" subtitle="Let a receptionist or assistant manage your appointments and schedule with their own MedConnect login. They never see medical records, consultation notes or prescriptions." />
      {error && <Alert tone="error">{error}</Alert>}
      <Card className="mt-6">
        <h2 className="text-lg font-semibold text-ink">Invite someone</h2>
        <form onSubmit={invite} className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field label="Their email or mobile number" htmlFor="as-contact" hint="If they don't have an account yet, they'll find the invitation when they sign up with it.">
            <Input id="as-contact" required value={contact} onChange={(e) => setContact(e.target.value)} />
          </Field>
          <Field label="Name (for you)" htmlFor="as-name">
            <Input id="as-name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Clinic reception" />
          </Field>
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="text-sm font-medium text-ink">They can manage</legend>
            {PERMS.map(([key, label, text]) => (
              <label key={key} className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-700" checked={perms[key]} onChange={(e) => setPerms({ ...perms, [key]: e.target.checked })} />
                <span><span className="font-medium text-ink">{label}</span> <span className="text-slate-600">— {text}</span></span>
              </label>
            ))}
          </fieldset>
          <div className="sm:col-span-2"><Button type="submit" disabled={busy}>{busy ? "Inviting…" : "Send invitation"}</Button></div>
        </form>
      </Card>
      <div className="mt-6 space-y-3">
        {rows?.length === 0 && <EmptyState title="No assistants yet" />}
        {rows?.map((r) => (
          <Card key={r.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-ink">{r.name ?? r.invite_email ?? r.invite_phone}</p>
                <p className="text-sm text-slate-600">
                  {[r.invite_email, r.invite_phone].filter(Boolean).join(" · ")} ·{" "}
                  {r.status === "active" ? "Active" : "Invitation sent — waiting for them to accept"}
                </p>
                <div className="mt-2 flex flex-wrap gap-3">
                  {PERMS.map(([key, label]) => (
                    <label key={key} className="flex items-center gap-1.5 text-sm">
                      <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={r[key]} onChange={() => toggle(r, key)} /> {label}
                    </label>
                  ))}
                </div>
              </div>
              <Button size="sm" variant="danger" onClick={() => setRemoving(r)}>Remove</Button>
            </div>
          </Card>
        ))}
      </div>
      {removing && (
        <ConfirmDialog title="Remove this assistant?" confirmLabel="Remove" busyLabel="Removing…" tone="danger"
          onConfirm={async () => { await api(`/doctors/me/assistants/${removing.id}`, { method: "DELETE" }); setRemoving(null); await load(); }}
          onClose={() => setRemoving(null)}>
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
