"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { api, messageOf } from "@/lib/api";
import { formatDate, formatTime } from "@/lib/format";
import type { CancellationReason, DoctorAppointment } from "@/lib/types";
import { useFocusTrap } from "@/lib/use-focus-trap";

import { ARM_DELAY_MS } from "./confirm-dialog";
import { Alert, Button, DialogShell, Field, IconButton, SelectableCard, Textarea, useLockBodyScroll } from "./ui";

const reasons: { value: CancellationReason; title: string; text: string }[] = [
  {
    value: "busy",
    title: "I'm unavailable at this time",
    text: "The time is withdrawn from your schedule, so no one else can book it. You can reopen it later.",
  },
  {
    value: "other",
    title: "Other reason",
    text: "The time reopens for other patients to book. Add a note so the patient knows why.",
  },
];

/** Doctor-side cancellation: the backend requires a reason, and a note when it's "other". */
export function CancelDialog({
  appointment,
  onClose,
  onCancelled,
}: {
  appointment: DoctorAppointment;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const trapRef = useRef<HTMLDivElement>(null);
  useFocusTrap(trapRef);
  useLockBodyScroll();
  const [reason, setReason] = useState<CancellationReason>("busy");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstOption = useRef<HTMLInputElement>(null);
  const openedAt = useRef(0);
  // The parent re-renders on a clock tick with a fresh onClose each time; keeping it in a
  // ref lets the focus/Escape setup below run once, instead of stealing focus mid-typing.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    openedAt.current = Date.now();
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    firstOption.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  const noteRequired = reason === "other";

  async function submit(e: FormEvent) {
    e.preventDefault();
    // A double-tap on the "Cancel" button that opened this mustn't also submit it.
    if (Date.now() - openedAt.current < ARM_DELAY_MS) return;
    setSubmitting(true);
    setError(null);
    try {
      await api(`/appointments/${appointment.id}/cancel`, {
        method: "PATCH",
        body: { reason, note: note.trim() || null },
      });
      onCancelled();
    } catch (err) {
      setError(messageOf(err));
      setSubmitting(false);
    }
  }

  return (
    <DialogShell
      panelRef={trapRef}
      size="lg"
      labelledBy="cancel-title"
      describedBy="cancel-desc"
      padded={false}
      onBackdrop={() => Date.now() - openedAt.current >= ARM_DELAY_MS && onClose()}
    >
      <div className="flex items-start gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div className="min-w-0 flex-1">
          <h2 id="cancel-title" className="text-h4 text-ink">
            Cancel appointment
          </h2>
          <p id="cancel-desc" className="mt-0.5 text-sm text-slate-600">
            {appointment.patient.full_name ?? `Patient #${appointment.patient_id}`} · {formatDate(appointment.slot.date)} at{" "}
            {formatTime(appointment.slot.start_time)}
          </p>
        </div>
        <IconButton label="Close" size="sm" onClick={onClose} disabled={submitting} className="-mr-2 -mt-1 text-slate-500">
          <X aria-hidden />
        </IconButton>
      </div>

      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-semibold text-ink">Why are you cancelling?</legend>
            {reasons.map((r, i) => (
              <SelectableCard
                key={r.value}
                selected={reason === r.value}
                input={
                  <input
                    ref={i === 0 ? firstOption : undefined}
                    type="radio"
                    name="reason"
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                  />
                }
              >
                <span className="block font-semibold text-ink">{r.title}</span>
                <span className="block text-sm text-slate-600">{r.text}</span>
              </SelectableCard>
            ))}
          </fieldset>

          <Field
            label="Note for the patient"
            htmlFor="cancel-note"
            required={noteRequired}
            optional={!noteRequired}
            hint={`${note.length}/500 · Shown to the patient on their appointments page.`}
          >
            <Textarea
              id="cancel-note"
              rows={3}
              maxLength={500}
              required={noteRequired}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={noteRequired ? "e.g. I have to reschedule — please book another time this week." : ""}
            />
          </Field>

          {error && <Alert tone="error">{error}</Alert>}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-line bg-surface-tint px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Keep appointment
          </Button>
          <Button type="submit" variant="danger" loading={submitting} disabled={noteRequired && !note.trim()}>
            {submitting ? "Cancelling…" : "Cancel appointment"}
          </Button>
        </div>
      </form>
    </DialogShell>
  );
}
