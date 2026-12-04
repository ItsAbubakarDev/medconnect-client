"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { api, messageOf } from "@/lib/api";
import { withPerson } from "@/lib/family";
import { clinicToday, formatDate } from "@/lib/format";
import { documentTitle, KIND_LABELS, RELATIVE_LABELS } from "@/lib/health";
import { useDiscardConfirm } from "@/lib/leave-guard";
import type { AllergySeverity, EntryStatus, HealthEntry, HealthEntryKind, MedicalDocument, Relative } from "@/lib/types";
import { useFocusTrap } from "@/lib/use-focus-trap";

import { Alert, Button, Checkbox, DialogShell, Field, IconButton, Input, Select, Textarea, cx, useLockBodyScroll } from "../ui";

import { LabFields, labBody, labFormOf, type LabForm } from "./lab-fields";

const WORDS: Record<HealthEntryKind, { title: string; placeholder: string; date: string; details: string }> = {
  allergy: {
    title: "Allergic to",
    placeholder: "e.g. Penicillin, peanuts, dust",
    date: "First noticed (optional)",
    details: "Notes",
  },
  condition: {
    title: "Condition",
    placeholder: "e.g. Type 2 diabetes, asthma",
    date: "Diagnosed on (optional)",
    details: "Notes",
  },
  medication: { title: "Medicine", placeholder: "e.g. Metformin", date: "Started on (optional)", details: "Notes" },
  diagnosis: { title: "Diagnosis", placeholder: "e.g. Typhoid fever", date: "When (optional)", details: "Notes" },
  surgery: { title: "Operation or procedure", placeholder: "e.g. Appendectomy", date: "When (optional)", details: "Notes" },
  note: { title: "Subject", placeholder: "e.g. Morning headaches", date: "Date (optional)", details: "Describe it" },
  family_history: {
    title: "Condition",
    placeholder: "e.g. Heart attack, type 2 diabetes, breast cancer",
    date: "When diagnosed (optional)",
    details: "Notes (e.g. age when it started)",
  },
  hospitalization: {
    title: "Reason for the stay",
    placeholder: "e.g. Pneumonia, heart attack",
    date: "Admitted on (optional)",
    details: "What happened, treatment given",
  },
  lab_result: {
    title: "Test",
    placeholder: "e.g. Haemoglobin, HbA1c, Potassium",
    date: "Date of the test",
    details: "Notes",
  },
};

type Form = {
  title: string;
  details: string;
  entry_date: string;
  end_date: string;
  status: EntryStatus | "";
  severity: AllergySeverity | "";
  reaction: string;
  dosage: string;
  frequency: string;
  relative: Relative | "";
  lab: LabForm;
  test_code: string;
  document_id: string;
  provider_name: string;
  is_private: boolean;
};

function initial(kind: HealthEntryKind, entry?: HealthEntry): Form {
  return {
    title: entry?.title ?? "",
    details: entry?.details ?? "",
    entry_date: entry?.entry_date ?? "",
    end_date: entry?.end_date ?? "",
    status: entry?.status ?? (kind === "medication" || kind === "condition" ? "active" : ""),
    severity: entry?.severity ?? "",
    reaction: entry?.reaction ?? "",
    dosage: entry?.dosage ?? "",
    frequency: entry?.frequency ?? "",
    relative: entry?.relative ?? "",
    lab: labFormOf(entry),
    test_code: entry?.test_code ?? "",
    document_id: entry?.document_id == null ? "" : String(entry.document_id),
    provider_name: entry?.provider_name ?? "",
    is_private: entry?.is_private ?? false,
  };
}

/** A radio that looks like a chip: the whole label is the tap target. */
const optionClass = (selected: boolean, danger = false) =>
  cx(
    "flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-field border px-3 py-2 text-sm font-medium transition-colors duration-150",
    "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-600",
    selected
      ? danger
        ? "border-danger-600 bg-danger-50 text-danger-800"
        : "border-brand-700 bg-brand-50 text-brand-800"
      : "border-line-strong text-ink hover:border-brand-400 hover:bg-brand-50",
  );

/** Add or edit one structured entry; the fields follow its kind. */
export function EntryDialog({
  kind,
  entry,
  personId = null,
  documents = [],
  onClose,
  onSaved,
}: {
  kind: HealthEntryKind;
  entry?: HealthEntry;
  /** Whose record: a family member's profile id, or null for the account holder. */
  personId?: number | null;
  /** The person's documents, so a lab result can point at the report it comes from. */
  documents?: MedicalDocument[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const trapRef = useRef<HTMLDivElement>(null);
  useFocusTrap(trapRef);
  useLockBodyScroll();
  const [form, setForm] = useState<Form>(() => initial(kind, entry));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);
  const words = WORDS[kind];
  const today = clinicToday();
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  // Closing with anything typed asks "Discard your changes?" first.
  const [initialForm] = useState(form);
  const { requestClose, discardDialog, asking } = useDiscardConfirm(
    JSON.stringify(form) !== JSON.stringify(initialForm),
    onClose,
  );
  const closeRef = useRef(requestClose);
  const askingRef = useRef(asking);
  useEffect(() => {
    closeRef.current = requestClose;
    askingRef.current = asking;
  });
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    first.current?.focus();
    // While "Discard your changes?" is open, Escape belongs to it.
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
    const text = (v: string) => v.trim() || null;
    const body: Record<string, unknown> = {
      title: form.title.trim(),
      details: text(form.details),
      entry_date: form.entry_date || null,
      provider_name: text(form.provider_name),
      is_private: form.is_private,
    };
    if (kind === "allergy") Object.assign(body, { severity: form.severity || null, reaction: text(form.reaction) });
    if (kind === "medication") Object.assign(body, { dosage: text(form.dosage), frequency: text(form.frequency) });
    if (kind === "medication" || kind === "condition") {
      const ended = form.status === "stopped" || form.status === "resolved";
      Object.assign(body, { status: form.status, end_date: ended ? form.end_date || null : null });
    }
    if (kind === "family_history") Object.assign(body, { relative: form.relative || null });
    if (kind === "hospitalization") Object.assign(body, { end_date: form.end_date || null });
    if (kind === "lab_result") {
      Object.assign(body, {
        ...labBody(form.lab),
        test_code: text(form.test_code),
        document_id: form.document_id ? Number(form.document_id) : null,
      });
    }
    try {
      if (entry) await api(withPerson(`/patients/me/health-entries/${entry.id}`, personId), { method: "PATCH", body });
      else await api(withPerson("/patients/me/health-entries", personId), { method: "POST", body: { kind, ...body } });
      onSaved();
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  const ended = form.status === "stopped" || form.status === "resolved";
  return (
    <>
      <DialogShell panelRef={trapRef} size="lg" labelledBy="entry-title" padded={false} onBackdrop={() => !saving && requestClose()}>
        <div className="flex items-start gap-3 border-b border-line px-5 py-4 sm:px-6">
          <h2 id="entry-title" className="min-w-0 flex-1 text-h4 text-ink">
            {entry ? "Edit" : "Add"} {KIND_LABELS[kind].one.toLowerCase()}
          </h2>
          <IconButton label="Close" size="sm" onClick={requestClose} disabled={saving} className="-mr-2 -mt-1 text-slate-500">
            <X aria-hidden />
          </IconButton>
        </div>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
            <Field label={words.title} htmlFor="e-title" required>
              <Input
                ref={first}
                id="e-title"
                required
                maxLength={200}
                value={form.title}
                placeholder={words.placeholder}
                onChange={(e) => set("title", e.target.value)}
              />
            </Field>

            {kind === "allergy" && (
              <>
                <fieldset>
                  <legend className="mb-1.5 text-sm font-semibold text-ink">
                    How severe?{" "}
                    <span className="text-danger-600" aria-hidden>
                      *
                    </span>
                  </legend>
                  <div className="grid grid-cols-3 gap-2">
                    {(["mild", "moderate", "severe"] as const).map((s) => (
                      <label key={s} className={optionClass(form.severity === s, s === "severe")}>
                        <input
                          type="radio"
                          name="severity"
                          value={s}
                          required
                          checked={form.severity === s}
                          onChange={() => set("severity", s)}
                          className="sr-only"
                        />
                        {s[0].toUpperCase() + s.slice(1)}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Field label="Reaction" htmlFor="e-reaction" optional>
                  <Input
                    id="e-reaction"
                    maxLength={255}
                    value={form.reaction}
                    placeholder="e.g. Hives, swelling, breathing difficulty"
                    onChange={(e) => set("reaction", e.target.value)}
                  />
                </Field>
              </>
            )}

            {kind === "medication" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Dosage" htmlFor="e-dosage" optional>
                  <Input
                    id="e-dosage"
                    maxLength={100}
                    value={form.dosage}
                    placeholder="e.g. 500 mg"
                    onChange={(e) => set("dosage", e.target.value)}
                  />
                </Field>
                <Field label="How often" htmlFor="e-frequency" optional>
                  <Input
                    id="e-frequency"
                    maxLength={100}
                    value={form.frequency}
                    placeholder="e.g. Twice daily"
                    onChange={(e) => set("frequency", e.target.value)}
                  />
                </Field>
              </div>
            )}

            {kind === "family_history" && (
              <Field label="Whose condition?" htmlFor="e-relative" required hint="A relative's condition is a risk factor, not your diagnosis.">
                <Select id="e-relative" required value={form.relative} onChange={(e) => set("relative", e.target.value as Relative | "")}>
                  <option value="">Choose…</option>
                  {(Object.keys(RELATIVE_LABELS) as Relative[]).map((r) => (
                    <option key={r} value={r}>
                      {RELATIVE_LABELS[r]}
                    </option>
                  ))}
                </Select>
              </Field>
            )}

            {kind === "lab_result" && (
              <>
                <LabFields form={form.lab} onChange={(lab) => set("lab", lab)} idPrefix="e-lab" />
                <Field label="From report" htmlFor="e-report" optional hint="One of your uploaded lab reports">
                  <Select id="e-report" value={form.document_id} onChange={(e) => set("document_id", e.target.value)}>
                    <option value="">None</option>
                    {documents
                      .filter((d) => d.document_type === "lab_report" || String(d.id) === form.document_id)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {documentTitle(d)} · {formatDate(d.report_date)}
                        </option>
                      ))}
                  </Select>
                </Field>
              </>
            )}

            {(kind === "medication" || kind === "condition") && (
              <fieldset>
                <legend className="mb-1.5 text-sm font-semibold text-ink">Status</legend>
                <div className="grid grid-cols-2 gap-2 sm:max-w-xs">
                  {(kind === "medication" ? (["active", "stopped"] as const) : (["active", "resolved"] as const)).map((s) => (
                    <label key={s} className={optionClass(form.status === s)}>
                      <input
                        type="radio"
                        name="status"
                        value={s}
                        checked={form.status === s}
                        onChange={() => set("status", s)}
                        className="sr-only"
                      />
                      {s === "active"
                        ? kind === "medication"
                          ? "Taking it now"
                          : "Ongoing"
                        : s === "stopped"
                          ? "Stopped"
                          : "Resolved"}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={words.date} htmlFor="e-date" required={kind === "lab_result"}>
                <Input
                  id="e-date"
                  type="date"
                  required={kind === "lab_result"}
                  max={today}
                  value={form.entry_date}
                  onChange={(e) => set("entry_date", e.target.value)}
                />
              </Field>
              {(ended || kind === "hospitalization") && (
                <Field
                  label={kind === "hospitalization" ? "Discharged on (optional)" : form.status === "stopped" ? "Stopped on (optional)" : "Resolved on (optional)"}
                  htmlFor="e-end"
                >
                  <Input
                    id="e-end"
                    type="date"
                    min={form.entry_date || undefined}
                    max={today}
                    value={form.end_date}
                    onChange={(e) => set("end_date", e.target.value)}
                  />
                </Field>
              )}
            </div>

            <Field
              label={kind === "hospitalization" ? "Hospital" : kind === "lab_result" ? "Laboratory" : "Doctor or hospital"}
              htmlFor="e-provider"
              optional
            >
              <Input
                id="e-provider"
                maxLength={255}
                value={form.provider_name}
                placeholder="e.g. Dr Ayesha Khan, Shifa International"
                onChange={(e) => set("provider_name", e.target.value)}
              />
            </Field>
            <Field label={words.details} htmlFor="e-details" optional hint={`${form.details.length}/5000`}>
              <Textarea
                id="e-details"
                rows={kind === "note" ? 5 : 3}
                maxLength={5000}
                value={form.details}
                onChange={(e) => set("details", e.target.value)}
              />
            </Field>
            <Checkbox
              label="Keep private"
              hint="Never shared with a doctor automatically."
              className="rounded-card-sm border border-line px-3"
              checked={form.is_private}
              onChange={(e) => set("is_private", e.target.checked)}
            />

            {error && <Alert tone="error">{error}</Alert>}
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-line bg-surface-tint px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <Button variant="secondary" onClick={requestClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={saving}
              disabled={
                !form.title.trim() ||
                (kind === "allergy" && !form.severity) ||
                (kind === "family_history" && !form.relative) ||
                (kind === "lab_result" && (!form.lab.result.trim() || !form.entry_date))
              }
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
