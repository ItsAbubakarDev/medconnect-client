"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { RequireRole } from "@/components/require-role";
import { Alert, Avatar, Button, Card, Container, EmptyState, Field, Input, PageHeader, PageLoading, Select } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { RELATION_LABELS, ageYears, firstName, useFamily } from "@/lib/family";
import { clinicToday } from "@/lib/format";
import { useDiscardConfirm } from "@/lib/leave-guard";
import type { FamilyMemberRemoved, PatientProfile, Relation } from "@/lib/types";
import { useFocusTrap } from "@/lib/use-focus-trap";

const GENDERS = ["Female", "Male", "Other", "Prefer not to say"];
type FamilyRelation = Exclude<Relation, "self">;

function MemberDialog({ member, onClose, onSaved }: { member?: PatientProfile; onClose: () => void; onSaved: () => void }) {
  const trapRef = useRef<HTMLDivElement>(null);
  useFocusTrap(trapRef);
  const [form, setForm] = useState({
    full_name: member?.full_name ?? "",
    relation: (member?.relation && member.relation !== "self" ? member.relation : "child") as FamilyRelation,
    date_of_birth: member?.date_of_birth ?? "",
    gender: member?.gender ?? "",
    phone: member?.phone ?? "",
  });
  const [initial] = useState(form);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { requestClose, discardDialog } = useDiscardConfirm(JSON.stringify(form) !== JSON.stringify(initial), onClose);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const genderOptions = form.gender && !GENDERS.includes(form.gender) ? [form.gender, ...GENDERS] : GENDERS;

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = {
      full_name: form.full_name,
      relation: form.relation,
      date_of_birth: form.date_of_birth,
      gender: form.gender || null,
      phone: form.phone.trim() || null,
      emergency_contact: member?.emergency_contact ?? null,
    };
    try {
      if (member) await api(`/patients/me/family/${member.id}`, { method: "PUT", body });
      else await api("/patients/me/family", { method: "POST", body });
      onSaved();
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={() => !saving && requestClose()}>
        <div
          ref={trapRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-title"
          className="max-h-full w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <h2 id="member-title" className="text-lg font-bold text-ink">
            {member ? `Edit ${firstName(member.full_name)}'s details` : "Add a family member"}
          </h2>
          {!member && (
            <p className="mt-1 text-sm text-slate-600">
              They get their own health record, appointments and prescriptions, managed from your account.
            </p>
          )}
          <form onSubmit={save} className="mt-5 space-y-4">
            <Field label="Full name" htmlFor="m-name">
              <Input id="m-name" required maxLength={255} value={form.full_name} onChange={set("full_name")} autoFocus />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="They are your" htmlFor="m-relation">
                <Select id="m-relation" value={form.relation} onChange={set("relation")}>
                  {(Object.keys(RELATION_LABELS) as FamilyRelation[]).map((r) => (
                    <option key={r} value={r}>
                      {RELATION_LABELS[r]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Date of birth" htmlFor="m-dob" hint="Doctors need their age (a child's doses depend on it).">
                <Input id="m-dob" type="date" required max={clinicToday()} value={form.date_of_birth} onChange={set("date_of_birth")} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Gender" htmlFor="m-gender">
                <Select id="m-gender" value={form.gender} onChange={set("gender")}>
                  <option value="">Not given</option>
                  {genderOptions.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Their phone (optional)" htmlFor="m-phone" hint="Otherwise yours is used.">
                <Input id="m-phone" type="tel" maxLength={50} value={form.phone} onChange={set("phone")} />
              </Field>
            </div>
            {!member && (
              <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                Add adults (a husband or wife, a parent) only with their permission: you&apos;ll see and manage their health
                record and appointments.
              </p>
            )}
            {error && <Alert tone="error">{error}</Alert>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={requestClose} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : member ? "Save changes" : "Add family member"}
              </Button>
            </div>
          </form>
        </div>
      </div>
      {discardDialog}
    </>
  );
}

function MemberCard({ member, actions }: { member: PatientProfile; actions: ReactNode }) {
  const age = ageYears(member.date_of_birth);
  return (
    <Card>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar text={member.full_name ?? "?"} />
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold text-ink">
              {member.full_name}
              {member.is_account_holder && <span className="ml-2 text-sm font-normal text-slate-500">(you)</span>}
            </p>
            <p className="text-sm text-slate-600">
              {[
                member.is_account_holder ? "Account holder" : RELATION_LABELS[member.relation as FamilyRelation],
                age !== null ? `${age} year${age === 1 ? "" : "s"}` : null,
                member.gender,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
      </div>
    </Card>
  );
}

type Dialog =
  | { type: "add" }
  | { type: "edit"; member: PatientProfile }
  | { type: "remove"; member: PatientProfile }
  | { type: "restore"; member: PatientProfile };

function FamilyPage() {
  const { family, error, reload } = useFamily();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const close = () => setDialog(null);
  const done = (message?: string) => {
    setDialog(null);
    setNotice(message ?? null);
    reload();
  };

  if (error && !family) {
    return (
      <Container className="py-16">
        <Alert tone="error">{error}</Alert>
      </Container>
    );
  }
  if (!family) return <PageLoading />;
  const members = family.people.filter((p) => !p.is_account_holder);
  const full = members.length >= family.max_family_members;

  return (
    <Container className="max-w-3xl py-10">
      <PageHeader
        title="My family"
        subtitle="Book appointments and keep health records for your children, parents or partner — each person's history stays separate."
        actions={
          <Button onClick={() => setDialog({ type: "add" })} disabled={full}>
            + Add family member
          </Button>
        }
      />
      <div className="mt-6 space-y-3">
        {notice && <Alert tone="success">{notice}</Alert>}
        {full && (
          <Alert tone="info">
            You can manage up to {family.max_family_members} family members. Remove someone you no longer look after to add
            another.
          </Alert>
        )}
        {family.people.map((p) => (
          <MemberCard
            key={p.id}
            member={p}
            actions={
              <>
                <Link
                  href={p.is_account_holder ? "/patient/history" : `/patient/history?person=${p.id}`}
                  className="inline-flex items-center rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-brand-600 hover:text-brand-800"
                >
                  Health record
                </Link>
                {p.is_account_holder ? (
                  <Link
                    href="/patient/profile"
                    className="inline-flex items-center rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-brand-600 hover:text-brand-800"
                  >
                    My profile
                  </Link>
                ) : (
                  <>
                    <Button variant="secondary" size="sm" onClick={() => setDialog({ type: "edit", member: p })}>
                      Edit
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => setDialog({ type: "remove", member: p })}>
                      Remove
                    </Button>
                  </>
                )}
              </>
            }
          />
        ))}
        {members.length === 0 && (
          <EmptyState title="No family members yet">
            Add a child, parent or partner to book doctors for them and keep their reports, prescriptions and visits in one
            place — separate from yours.
          </EmptyState>
        )}
      </div>

      {family.archived.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold text-ink">Removed family members</h2>
          <p className="mt-1 text-sm text-slate-600">
            Their visits and doctors&apos; records are kept. Restore someone to see and manage their record again.
          </p>
          <div className="mt-3 space-y-3">
            {family.archived.map((p) => (
              <MemberCard
                key={p.id}
                member={p}
                actions={
                  <Button variant="secondary" size="sm" disabled={full} onClick={() => setDialog({ type: "restore", member: p })}>
                    Restore
                  </Button>
                }
              />
            ))}
          </div>
        </section>
      )}

      {dialog?.type === "add" && <MemberDialog onClose={close} onSaved={() => done("Family member added.")} />}
      {dialog?.type === "edit" && <MemberDialog member={dialog.member} onClose={close} onSaved={() => done("Details saved.")} />}
      {dialog?.type === "remove" && (
        <ConfirmDialog
          title={`Remove ${dialog.member.full_name} from your family?`}
          confirmLabel="Remove"
          busyLabel="Removing…"
          tone="danger"
          onConfirm={async () => {
            const result = await api<FamilyMemberRemoved>(`/patients/me/family/${dialog.member.id}`, { method: "DELETE" });
            const name = firstName(dialog.member.full_name);
            done(
              result.outcome === "deleted"
                ? `${name} was removed.`
                : `${name} was removed. Their visits and records are kept — you can restore them below.`,
            );
          }}
          onClose={close}
        >
          <p>
            You won&apos;t see {firstName(dialog.member.full_name)}&apos;s health record, appointments or prescriptions any more, and
            you can&apos;t book for them.
          </p>
          <p>
            If they&apos;ve had visits or have records here, those are kept (doctors&apos; records can&apos;t be deleted) and you can
            restore them later. Upcoming appointments must be cancelled first.
          </p>
        </ConfirmDialog>
      )}
      {dialog?.type === "restore" && (
        <ConfirmDialog
          title={`Restore ${dialog.member.full_name}?`}
          confirmLabel="Restore"
          busyLabel="Restoring…"
          onConfirm={async () => {
            await api(`/patients/me/family/${dialog.member.id}/restore`, { method: "POST" });
            done(`${firstName(dialog.member.full_name)} is back in your family, with their records.`);
          }}
          onClose={close}
        >
          <p>Their health record, appointments and prescriptions show in your account again.</p>
        </ConfirmDialog>
      )}
      {family.archived.length === 0 && members.length > 0 && (
        <p className="mt-8 text-sm text-slate-500">
          {members.length} of {family.max_family_members} family members added.
        </p>
      )}
    </Container>
  );
}

export default function Page() {
  return (
    <RequireRole role="patient">
      <FamilyPage />
    </RequireRole>
  );
}
