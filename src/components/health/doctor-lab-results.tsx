"use client";

import { FlaskConical, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { api, messageOf } from "@/lib/api";
import { clinicToday } from "@/lib/format";
import { useDiscardConfirm } from "@/lib/leave-guard";
import type { HealthEntry } from "@/lib/types";
import { useFocusTrap } from "@/lib/use-focus-trap";

import { Alert, Button, Card, DialogShell, Field, IconButton, Input, SkeletonText, Textarea, useLockBodyScroll } from "../ui";

import { EntryRow } from "./history-views";
import { LabFields, labBody, labFormOf, type LabForm } from "./lab-fields";

/**
 * The lab results the doctor records for the patient in this appointment (results the patient
 * brought, or tests done at the clinic). They go into the patient's health record as written
 * by this doctor; a prescription doesn't lock them, unlike the consultation record.
 */
export function DoctorLabResults({
  appointmentId,
  visitDate,
  canWrite,
  onChanged,
}: {
  appointmentId: number;
  visitDate: string;
  /** The visit has started and is within the follow-up period. */
  canWrite: boolean;
  /** After an add, edit or delete (the shared history shows them too). */
  onChanged?: () => void;
}) {
  const base = `/doctors/me/appointments/${appointmentId}/lab-results`;
  const [rows, setRows] = useState<HealthEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<{ entry?: HealthEntry } | null>(null);
  const [deleting, setDeleting] = useState<HealthEntry | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<HealthEntry[]>(base)
      .then((list) => {
        if (cancelled) return;
        setRows(list);
        setError(null);
      })
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [base, version]);

  const changed = () => {
    setVersion((v) => v + 1);
    onChanged?.();
  };

  return (
    <Card as="section">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="lab-results-title" className="flex items-center gap-2 text-h4 text-ink">
          <FlaskConical className="size-5 text-brand-700" aria-hidden />
          Lab results
        </h2>
        {canWrite && (
          <Button variant="secondary" size="sm" icon={<Plus aria-hidden />} onClick={() => setEditing({})}>
            Add lab result
          </Button>
        )}
      </div>
      <p className="mt-1 text-sm text-slate-600">
        Results you record here are added to the patient&apos;s health record as recorded by you. Enter the value, range and
        flag exactly as the report gives them.
      </p>
      {error && (
        <Alert tone="error" className="mt-3">
          {error}
        </Alert>
      )}
      {!rows && !error && <SkeletonText className="mt-4" lines={2} />}
      {rows && rows.length === 0 && (
        <p className="mt-3 text-sm text-slate-500">
          {canWrite ? "None recorded in this visit yet." : "None recorded in this visit."}
        </p>
      )}
      {rows && rows.length > 0 && (
        <ul className="mt-2 divide-y divide-line">
          {rows.map((e) => (
            <EntryRow
              key={e.id}
              entry={e}
              actions={
                canWrite ? (
                  <>
                    <Button variant="secondary" size="sm" onClick={() => setEditing({ entry: e })}>
                      Edit
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => setDeleting(e)}>
                      Delete
                    </Button>
                  </>
                ) : undefined
              }
            />
          ))}
        </ul>
      )}

      {editing && (
        <LabResultDialog
          base={base}
          entry={editing.entry}
          visitDate={visitDate}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            changed();
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete this lab result?"
          confirmLabel="Delete"
          busyLabel="Deleting…"
          tone="danger"
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await api(`${base}/${deleting.id}`, { method: "DELETE" });
            setDeleting(null);
            changed();
          }}
        >
          {deleting.title} is removed from the patient&apos;s health record.
        </ConfirmDialog>
      )}
    </Card>
  );
}

type Form = { title: string; entry_date: string; details: string; lab: LabForm };

function LabResultDialog({
  base,
  entry,
  visitDate,
  onClose,
  onSaved,
}: {
  base: string;
  entry?: HealthEntry;
  visitDate: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const trapRef = useRef<HTMLDivElement>(null);
  useFocusTrap(trapRef);
  useLockBodyScroll();
  const first = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<Form>(() => ({
    title: entry?.title ?? "",
    entry_date: entry?.entry_date ?? visitDate,
    details: entry?.details ?? "",
    lab: labFormOf(entry),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = clinicToday();
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const [initialForm] = useState(form);
  const { requestClose, discardDialog, asking } = useDiscardConfirm(JSON.stringify(form) !== JSON.stringify(initialForm), onClose);
  const closeRef = useRef(requestClose);
  const askingRef = useRef(asking);
  useEffect(() => {
    closeRef.current = requestClose;
    askingRef.current = asking;
  });
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !askingRef.current && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = {
      title: form.title.trim(),
      entry_date: form.entry_date || null,
      details: form.details.trim() || null,
      test_code: entry?.test_code ?? null,
      ...labBody(form.lab),
    };
    try {
      if (entry) await api(`${base}/${entry.id}`, { method: "PUT", body });
      else await api(base, { method: "POST", body });
      onSaved();
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  return (
    <>
      <DialogShell panelRef={trapRef} size="lg" labelledBy="lab-dialog-title" padded={false} onBackdrop={() => !saving && requestClose()}>
        <div className="flex items-start gap-3 border-b border-line px-5 py-4 sm:px-6">
          <h2 id="lab-dialog-title" className="min-w-0 flex-1 text-h4 text-ink">
            {entry ? "Edit lab result" : "Add lab result"}
          </h2>
          <IconButton label="Close" size="sm" onClick={requestClose} disabled={saving} className="-mr-2 -mt-1 text-slate-500">
            <X aria-hidden />
          </IconButton>
        </div>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Test" htmlFor="dl-title" required>
                <Input
                  ref={first}
                  id="dl-title"
                  required
                  maxLength={200}
                  value={form.title}
                  placeholder="e.g. Haemoglobin, HbA1c"
                  onChange={(e) => set("title", e.target.value)}
                />
              </Field>
              <Field label="Date of the test" htmlFor="dl-date" required>
                <Input
                  id="dl-date"
                  type="date"
                  required
                  max={today}
                  value={form.entry_date}
                  onChange={(e) => set("entry_date", e.target.value)}
                />
              </Field>
            </div>
            <LabFields form={form.lab} onChange={(lab) => set("lab", lab)} idPrefix="dl" />
            <Field label="Comment" htmlFor="dl-details" optional>
              <Textarea
                id="dl-details"
                rows={2}
                maxLength={5000}
                value={form.details}
                onChange={(e) => set("details", e.target.value)}
              />
            </Field>
            {error && <Alert tone="error">{error}</Alert>}
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-line bg-surface-tint px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <Button variant="secondary" onClick={requestClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={saving}
              disabled={!form.title.trim() || !form.entry_date || !form.lab.result.trim()}
            >
              {saving ? "Saving…" : entry ? "Save changes" : "Add"}
            </Button>
          </div>
        </form>
      </DialogShell>
      {discardDialog}
    </>
  );
}
