"use client";

import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Alert, Button, DialogShell, EmptyState, Field, IconButton, Skeleton, Textarea, cx, focusRing, useLockBodyScroll } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { addDays, clinicToday, formatDate, formatDayShort, formatTime } from "@/lib/format";
import type { Appointment, Slot } from "@/lib/types";
import { useFocusTrap } from "@/lib/use-focus-trap";

const DAYS_SHOWN = 14;

/**
 * Pick another of the same doctor's free times for an appointment. A request the doctor
 * hasn't accepted yet moves at once; a confirmed appointment becomes a request the doctor
 * accepts or declines (it stays at its current time until then). Confirmed before sending.
 */
export function RescheduleDialog({
  appointment,
  doctorName,
  onClose,
  onDone,
  mode = "patient",
  patientName,
}: {
  appointment: Appointment;
  doctorName: string;
  onClose: () => void;
  onDone: () => void;
  /** "doctor": the doctor (or their assistant) offers the patient another time. */
  mode?: "patient" | "doctor";
  patientName?: string;
}) {
  const byDoctor = mode === "doctor";
  const trapRef = useRef<HTMLDivElement>(null);
  useFocusTrap(trapRef);
  useLockBodyScroll();
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [chosenDate, setChosenDate] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Slot | null>(null);
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const confirmed = appointment.status === "confirmed";

  useEffect(() => {
    let cancelled = false;
    const from = clinicToday();
    // Moves stay at the same place (the same clinic, or online).
    const practice = appointment.practice_id ? `&practice_id=${appointment.practice_id}` : "";
    api<Slot[]>(`/doctors/${appointment.doctor_id}/available-slots?from=${from}&to=${addDays(from, DAYS_SHOWN - 1)}${practice}`, {
      auth: false,
    })
      .then((data) => !cancelled && setSlots(data))
      .catch((e) => !cancelled && setLoadError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [appointment.doctor_id, appointment.practice_id, retry]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !confirming && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirming, onClose]);

  // Focus moves into the panel when it opens and back to the opener when it closes.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    trapRef.current?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  const byDate = useMemo(() => {
    const grouped = new Map<string, Slot[]>();
    for (const slot of slots ?? []) grouped.set(slot.date, [...(grouped.get(slot.date) ?? []), slot]);
    return grouped;
  }, [slots]);
  const dates = [...byDate.keys()];
  const activeDate = chosenDate && byDate.has(chosenDate) ? chosenDate : (dates[0] ?? null);
  const current = `${formatDate(appointment.slot.date)} at ${formatTime(appointment.slot.start_time)}`;

  async function send() {
    if (!chosen) return;
    await api(`/appointments/${appointment.id}/reschedule${byDoctor ? "/propose" : ""}`, {
      method: "POST",
      body: { slot_id: chosen.id, note: note.trim() || null },
    });
    setConfirming(false);
    onDone();
  }

  return (
    <>
      <DialogShell panelRef={trapRef} size="lg" labelledBy="reschedule-title" describedBy="reschedule-desc" padded={false} onBackdrop={onClose}>
        <div className="flex items-start gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <h2 id="reschedule-title" className="text-h4 text-ink">
              {byDoctor ? "Offer another time" : "Change the time"}
            </h2>
            <p id="reschedule-desc" className="mt-0.5 text-sm text-slate-600">
              {byDoctor ? (
                <>
                  <span className="font-semibold text-ink">{patientName ?? "The patient"}</span>, now on{" "}
                  <span className="font-semibold text-ink">{current}</span>. The patient chooses: take the new time, or keep the
                  current one (or cancel). The new time is held for them meanwhile.
                  {!confirmed && " Offering a time also accepts the request."}
                </>
              ) : (
                <>
                  With <span className="font-semibold text-ink">{doctorName}</span>, now on{" "}
                  <span className="font-semibold text-ink">{current}</span>.{" "}
                  {confirmed
                    ? "The doctor is asked to accept the new time; until they do, your appointment stays where it is."
                    : "Your request moves to the new time straight away (it still waits for the doctor to confirm)."}
                </>
              )}
            </p>
          </div>
          <IconButton label="Close" size="sm" onClick={onClose} className="-mr-2 -mt-1 text-slate-500">
            <X aria-hidden />
          </IconButton>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {loadError && (
            <Alert
              tone="error"
              action={
                <Button size="sm" variant="secondary" onClick={() => {
                    setLoadError(null);
                    setRetry((n) => n + 1);
                  }}>
                  Try again
                </Button>
              }
            >
              {loadError}
            </Alert>
          )}
          {slots === null && !loadError && (
            <div role="status" aria-live="polite" className="space-y-4">
              <span className="sr-only">Loading free times…</span>
              <div className="flex gap-2">
                {Array.from({ length: 5 }, (_, i) => (
                  <Skeleton key={i} className="h-14 w-16 shrink-0" />
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {Array.from({ length: 8 }, (_, i) => (
                  <Skeleton key={i} className="h-11" />
                ))}
              </div>
            </div>
          )}
          {slots !== null && dates.length === 0 && (
            <EmptyState compact illustration="calendar" title={`No other free times in the next ${DAYS_SHOWN} days`} />
          )}

          {activeDate && (
            <div className="space-y-4">
              <div className="scroll-row -mx-5 gap-2 px-5 pb-1 sm:-mx-6 sm:px-6" role="group" aria-label="Choose a day">
                {dates.map((date) => {
                  const { weekday, day } = formatDayShort(date);
                  const active = date === activeDate;
                  return (
                    <button
                      key={date}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setChosenDate(date);
                        setChosen(null);
                      }}
                      className={cx(
                        "min-h-11 min-w-16 rounded-field border px-3 py-1.5 text-center text-sm transition-colors duration-150",
                        focusRing,
                        active ? "border-brand-700 bg-brand-700 text-white" : "border-line-strong bg-surface text-ink hover:border-brand-400 hover:bg-brand-50",
                      )}
                    >
                      <span className="block font-semibold">{weekday}</span>
                      <span className="block text-xs">{day}</span>
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="group" aria-label="Free times">
                {(byDate.get(activeDate) ?? []).map((slot) => {
                  const active = slot.id === chosen?.id;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setChosen(slot)}
                      className={cx(
                        "min-h-11 rounded-field border px-2 py-2 text-sm font-medium transition-colors duration-150",
                        focusRing,
                        active ? "border-brand-700 bg-brand-50 text-brand-800 ring-1 ring-brand-700" : "border-line-strong text-ink hover:border-brand-400 hover:bg-brand-50",
                      )}
                    >
                      {formatTime(slot.start_time)}
                    </button>
                  );
                })}
              </div>
              <Field label={byDoctor ? "Note for the patient" : "Note for the doctor"} htmlFor="reschedule-note" optional hint="Why you'd like to move it.">
                <Textarea id="reschedule-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-line bg-surface-tint px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <Button variant="secondary" onClick={onClose}>
            Keep current time
          </Button>
          <Button onClick={() => setConfirming(true)} disabled={!chosen}>
            {byDoctor ? "Offer this time" : confirmed ? "Request this time" : "Move to this time"}
          </Button>
        </div>
      </DialogShell>

      {confirming && chosen && (
        <ConfirmDialog
          title={byDoctor ? "Offer the patient this time?" : confirmed ? "Ask to move this appointment?" : "Move your request to this time?"}
          confirmLabel={byDoctor ? "Offer this time" : confirmed ? "Send request" : "Move request"}
          busyLabel="Sending…"
          cancelLabel="Go back"
          onConfirm={send}
          onClose={() => setConfirming(false)}
        >
          <p>
            <span className="font-semibold text-ink">{doctorName}</span>: from{" "}
            <span className="font-semibold text-ink">{current}</span> to{" "}
            <span className="font-semibold text-ink">
              {formatDate(chosen.date)} at {formatTime(chosen.start_time)}
            </span>
            .
          </p>
          <p>
            {byDoctor
              ? "The patient is notified and asked to accept it or keep the current time."
              : confirmed
                ? "The doctor will be asked to accept the new time. Until they do, your appointment stays at its current time, and you can withdraw the request."
                : "The doctor will see your request at the new time instead."}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
