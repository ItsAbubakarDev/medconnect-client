"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";

import { CancelDialog } from "@/components/cancel-dialog";
import { VerificationBanner } from "@/components/doctor-verification";
import { DoctorFollowUps } from "@/components/doctor-follow-ups";
import { CancellationInfo } from "@/components/cancellation-info";
import { ClosingNote } from "@/components/closing-note";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { RequireRole } from "@/components/require-role";
import { RescheduleDialog } from "@/components/reschedule-dialog";
import { PaymentBadge, StatusBadge, TypeBadge } from "@/components/status-badge";
import {
  Alert,
  Button,
  ButtonLink,
  Card,
  Container,
  EmptyState,
  Field,
  Input,
  PageHeader,
  PageLoading,
  Select,
  Textarea,
} from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLiveRefresh } from "@/lib/use-live-refresh";
import { clinicNow, formatDate, formatTime, hasStarted } from "@/lib/format";
import { TYPE_LABELS } from "@/lib/follow-ups";
import type { AppointmentStatus, DoctorAppointment, DoctorProfile, DoctorReviewPage } from "@/lib/types";
import { useNow } from "@/lib/use-now";

const STATUS_FILTERS: { value: "" | AppointmentStatus; label: string }[] = [
  { value: "", label: "All statuses" },
  { value: "pending", label: "Awaiting confirmation" },
  { value: "confirmed", label: "Confirmed" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "expired", label: "Expired" },
  { value: "no_show", label: "Missed (no-show)" },
];

const money = (v: string | null | undefined) => (v ? `Rs ${Number(v).toLocaleString("en-PK")}` : null);

function AppointmentRow({
  appointment,
  now,
  highlighted,
  onChanged,
  onCancel,
  assistant,
  canPayments,
}: {
  appointment: DoctorAppointment;
  now: number | null;
  /** Opened from a notification: outlined so it's easy to spot. */
  highlighted: boolean;
  onChanged: () => void;
  onCancel: (a: DoctorAppointment) => void;
  /** Working as the doctor's assistant: no medical details, no video call. */
  assistant: boolean;
  canPayments: boolean;
}) {
  // Accept and complete can't be taken back (and tell the patient), and reopening a time lets
  // patients book it, so they're confirmed first.
  const [confirming, setConfirming] = useState<
    "accept" | "complete" | "reopen" | "move" | "decline-move" | "no-show" | "paid" | "withdraw-offer" | null
  >(null);
  const [proposing, setProposing] = useState(false);
  const [declineNote, setDeclineNote] = useState("");
  const { status, slot } = appointment;
  const requested = appointment.requested_slot;
  const requestedWhen = requested ? `${formatDate(requested.date)} at ${formatTime(requested.start_time)}` : "";
  const started = now !== null && hasStarted(slot, now);
  const patientName = appointment.patient.full_name ?? `Patient #${appointment.patient_id}`;
  const when = `${formatDate(slot.date)} at ${formatTime(slot.start_time)}`;

  async function confirmAction() {
    await api(`/appointments/${appointment.id}/${confirming}`, { method: "PATCH" });
    setConfirming(null);
    onChanged();
  }

  async function answerMove() {
    const accept = confirming === "move";
    await api(`/appointments/${appointment.id}/reschedule/${accept ? "accept" : "decline"}`, {
      method: "PATCH",
      body: accept ? undefined : { note: declineNote.trim() || null },
    });
    setConfirming(null);
    setDeclineNote("");
    onChanged();
  }

  async function reopen() {
    await api(`/doctors/me/slots/${slot.id}/reopen`, { method: "PATCH" });
    setConfirming(null);
    onChanged();
  }

  async function markNoShow() {
    await api(`/appointments/${appointment.id}/no-show`, { method: "PATCH" });
    setConfirming(null);
    onChanged();
  }

  async function markPaid() {
    await api(`/doctors/me/appointments/${appointment.id}/payment`, { method: "PATCH", body: { status: "paid" } });
    setConfirming(null);
    onChanged();
  }

  async function withdrawOffer() {
    await api(`/appointments/${appointment.id}/reschedule/propose`, { method: "DELETE" });
    setConfirming(null);
    onChanged();
  }

  const offeredByMe = requested && appointment.reschedule_requested_by === "doctor";
  const askedByPatient = requested && appointment.reschedule_requested_by !== "doctor";
  const payment = appointment.payment;
  const place =
    appointment.consultation_type === "clinic"
      ? appointment.practice?.facility?.name
      : appointment.consultation_type === "audio"
        ? "Audio call"
        : "Video call";

  return (
    <Card className={highlighted ? "ring-2 ring-brand-600" : ""}>
      <div id={`appointment-${appointment.id}`} className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-lg font-semibold text-ink">
              {appointment.patient.full_name ?? `Patient #${appointment.patient_id}`}
            </p>
            <StatusBadge status={status} />
            <TypeBadge type={appointment.consultation_type} />
            {payment && <PaymentBadge payment={payment} />}
          </div>
          {appointment.patient.booked_by && (
            <p className="text-sm text-slate-600">Booked by {appointment.patient.booked_by}</p>
          )}
          <p className="mt-1 text-slate-700">
            {formatDate(slot.date)} · {formatTime(slot.start_time)} – {formatTime(slot.end_time)}
            {place && <span className="text-slate-500"> · {place}</span>}
            {money(appointment.fee) && <span className="text-slate-500"> · {money(appointment.fee)}</span>}
          </p>
          {payment && payment.collector === "medconnect" && payment.status === "paid" && (
            <p className="mt-1 text-sm text-emerald-700">Paid online to MedConnect{payment.settled_at ? " · settled with you" : " · held for you until settlement"}.</p>
          )}
          {appointment.follow_up && (
            <p className="mt-1 text-sm font-medium text-violet-800">
              Follow-up of the {formatDate(appointment.follow_up.original_visit_date)} visit ·{" "}
              {TYPE_LABELS[appointment.follow_up.consultation_type]} · {appointment.follow_up.fee_label}
              {!appointment.follow_up.in_window && " · outside the window you recommended"}
            </p>
          )}
          {appointment.notes && (
            <p className="mt-1 break-words text-sm text-slate-600">
              <span className="font-medium">Reason for visit:</span> {appointment.notes}
            </p>
          )}
          {askedByPatient && (
            <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="move-request">
              <p>
                The patient asked to move this to <span className="font-semibold">{requestedWhen}</span>. It stays at the current
                time until you answer.
              </p>
              {appointment.reschedule_note && <p className="mt-1 break-words">Their note: {appointment.reschedule_note}</p>}
            </div>
          )}
          {offeredByMe && (
            <div className="mt-2 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900" data-testid="move-offer">
              You offered <span className="font-semibold">{requestedWhen}</span>. Waiting for the patient to accept it or keep the current time.
            </div>
          )}
          <ClosingNote appointment={appointment} viewer="doctor" />
          <CancellationInfo appointment={appointment} viewer="doctor" />
          {appointment.history_access?.reason === "pending" && (
            <p className="mt-2 text-sm text-slate-600">The patient&apos;s medical history opens once you accept.</p>
          )}
          {appointment.history_access?.reason === "revoked" && status !== "cancelled" && status !== "expired" && (
            <p className="mt-2 text-sm text-slate-600">
              The patient isn&apos;t sharing their medical history for this appointment.
            </p>
          )}
          {status === "cancelled" && slot.is_blocked && (
            <p className="mt-2 text-sm text-slate-600">This time is withdrawn from your schedule.</p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          {!assistant && (appointment.history_access?.open || appointment.has_consultation) && (
            <ButtonLink href={`/doctor/appointments/${appointment.id}`} variant="secondary">
              {appointment.history_access?.open ? "Patient history" : "Your consultation record"}
            </ButtonLink>
          )}
          {status === "pending" && <Button onClick={() => setConfirming("accept")}>Accept</Button>}
          {offeredByMe && (
            <Button variant="secondary" onClick={() => setConfirming("withdraw-offer")}>Withdraw the offer</Button>
          )}
          {(status === "pending" || status === "confirmed") && !requested && !started && (
            <Button variant="secondary" onClick={() => setProposing(true)}>Offer another time</Button>
          )}
          {payment && payment.collector === "doctor" && payment.status === "pending" && status !== "cancelled" && (!assistant || canPayments) && (
            <Button variant="secondary" onClick={() => setConfirming("paid")}>Mark fee paid</Button>
          )}
          {askedByPatient && (
            <>
              <Button onClick={() => setConfirming("move")}>Accept new time</Button>
              <Button variant="secondary" onClick={() => setConfirming("decline-move")}>
                Decline new time
              </Button>
            </>
          )}
          {status === "confirmed" && (
            <>
              {appointment.consultation_type !== "clinic" && !assistant && (
                <ButtonLink href={`/appointments/${appointment.id}/call`}>
                  {appointment.consultation_type === "audio" ? "Join audio call" : "Join video call"}
                </ButtonLink>
              )}
              {started && (
                <Button variant="secondary" onClick={() => setConfirming("no-show")}>Patient didn&apos;t come</Button>
              )}
              <Button
                variant="secondary"
                onClick={() => setConfirming("complete")}
                disabled={!started}
                title={started ? undefined : "Available once the appointment's start time has passed"}
              >
                Mark completed
              </Button>
            </>
          )}
          {(status === "pending" || status === "confirmed") && (
            <Button variant="danger" onClick={() => onCancel(appointment)}>
              Cancel
            </Button>
          )}
          {status === "cancelled" && slot.is_blocked && (
            <Button variant="secondary" onClick={() => setConfirming("reopen")} disabled={started}>
              Reopen this time
            </Button>
          )}
        </div>
      </div>

      {confirming === "accept" && (
        <ConfirmDialog
          title="Accept this appointment?"
          confirmLabel="Accept appointment"
          busyLabel="Accepting…"
          onConfirm={confirmAction}
          onClose={() => setConfirming(null)}
        >
          <p>
            <span className="font-semibold text-ink">{patientName}</span> · <span className="font-semibold text-ink">{when}</span>
          </p>
          <p>
            The patient will be notified that it&apos;s confirmed
            {appointment.consultation_type === "clinic" ? "." : ", and you'll both be able to join the call."}
          </p>
        </ConfirmDialog>
      )}
      {confirming === "complete" && (
        <ConfirmDialog
          title="Mark this consultation as completed?"
          confirmLabel="Mark completed"
          busyLabel="Saving…"
          onConfirm={confirmAction}
          onClose={() => setConfirming(null)}
        >
          <p>
            <span className="font-semibold text-ink">{patientName}</span> · <span className="font-semibold text-ink">{when}</span>
          </p>
          <p>
            It moves to completed and the patient is notified. Its video call closes, so if you&apos;re still in it, the call
            ends. This can&apos;t be undone.
          </p>
        </ConfirmDialog>
      )}
      {confirming === "move" && (
        <ConfirmDialog
          title="Move this appointment?"
          confirmLabel="Move appointment"
          busyLabel="Moving…"
          onConfirm={answerMove}
          onClose={() => setConfirming(null)}
        >
          <p>
            <span className="font-semibold text-ink">{patientName}</span>: from{" "}
            <span className="font-semibold text-ink">{when}</span> to{" "}
            <span className="font-semibold text-ink">{requestedWhen}</span>.
          </p>
          <p>The patient is told, and {when} becomes free for other patients to book.</p>
        </ConfirmDialog>
      )}
      {confirming === "decline-move" && (
        <ConfirmDialog
          title="Decline the new time?"
          confirmLabel="Decline new time"
          busyLabel="Declining…"
          cancelLabel="Go back"
          onConfirm={answerMove}
          onClose={() => setConfirming(null)}
        >
          <p>
            The appointment with <span className="font-semibold text-ink">{patientName}</span> stays on{" "}
            <span className="font-semibold text-ink">{when}</span>, and {requestedWhen} is released. The patient is told.
          </p>
          <Field label="Note for the patient" htmlFor={`decline-note-${appointment.id}`} hint="Optional">
            <Textarea
              id={`decline-note-${appointment.id}`}
              rows={2}
              maxLength={500}
              value={declineNote}
              onChange={(e) => setDeclineNote(e.target.value)}
            />
          </Field>
        </ConfirmDialog>
      )}
      {proposing && (
        <RescheduleDialog
          appointment={appointment}
          doctorName=""
          mode="doctor"
          patientName={patientName}
          onClose={() => setProposing(false)}
          onDone={() => {
            setProposing(false);
            onChanged();
          }}
        />
      )}
      {confirming === "no-show" && (
        <ConfirmDialog title="Mark as missed (no-show)?" confirmLabel="Mark as missed" busyLabel="Saving…" tone="danger"
          onConfirm={markNoShow} onClose={() => setConfirming(null)}>
          <p><span className="font-semibold text-ink">{patientName}</span> · <span className="font-semibold text-ink">{when}</span></p>
          <p>The patient is told the appointment was missed. This can&apos;t be undone.</p>
        </ConfirmDialog>
      )}
      {confirming === "paid" && payment && (
        <ConfirmDialog title="Mark the fee as paid?" confirmLabel="Mark paid" busyLabel="Saving…"
          onConfirm={markPaid} onClose={() => setConfirming(null)}>
          <p>{money(payment.amount)} received in cash at the clinic from <span className="font-semibold text-ink">{patientName}</span>.</p>
          <p>The patient gets a payment confirmation.</p>
        </ConfirmDialog>
      )}
      {confirming === "withdraw-offer" && (
        <ConfirmDialog title="Withdraw the time you offered?" confirmLabel="Withdraw offer" busyLabel="Withdrawing…" cancelLabel="Go back"
          onConfirm={withdrawOffer} onClose={() => setConfirming(null)}>
          <p>The appointment stays on <span className="font-semibold text-ink">{when}</span> and {requestedWhen} is released.</p>
        </ConfirmDialog>
      )}
      {confirming === "reopen" && (
        <ConfirmDialog
          title="Reopen this time for booking?"
          confirmLabel="Reopen this time"
          busyLabel="Reopening…"
          onConfirm={reopen}
          onClose={() => setConfirming(null)}
        >
          <p>
            <span className="font-semibold text-ink">{when}</span>
          </p>
          <p>Any patient can book it straight away. The cancelled appointment stays cancelled.</p>
        </ConfirmDialog>
      )}
    </Card>
  );
}

function DoctorDashboard() {
  const { displayName, profileLoaded, session } = useAuth();
  const assistant = session?.view === "assistant";
  const canPayments = !assistant || Boolean(session?.assistantFor?.can_manage_payments);
  const [moveRequestsOnly, setMoveRequestsOnly] = useState(false);
  const now = useNow();
  const today = now !== null ? clinicNow(now).date : null;

  const [statusFilter, setStatusFilter] = useState<"" | AppointmentStatus>("");
  const [dateFilter, setDateFilter] = useState("");
  const [version, setVersion] = useState(0);
  const [cancelling, setCancelling] = useState<DoctorAppointment | null>(null);
  // Refetch every 10s (and on returning to the tab), so new bookings and patient
  // cancellations show up without a reload.
  const liveTick = useLiveRefresh(10_000);

  // ?appointment=ID&date=YYYY-MM-DD: opened from a notification — show that day (past days
  // aren't in the default list) and point at the appointment. Applied once per link, so
  // changing the filters afterwards isn't overridden.
  const searchParams = useSearchParams();
  const focusId = Number(searchParams.get("appointment")) || null;
  // ?view=follow-ups: the Follow-ups tab (patients the doctor asked to come back).
  const [view, setView] = useState<"appointments" | "follow-ups">(
    searchParams.get("view") === "follow-ups" ? "follow-ups" : "appointments",
  );
  const focusDate = searchParams.get("date");
  const focusKey = focusId !== null ? `${focusId}|${focusDate ?? ""}` : null;
  const [appliedFocus, setAppliedFocus] = useState<string | null>(null);
  if (focusKey !== null && focusKey !== appliedFocus) {
    setAppliedFocus(focusKey);
    setStatusFilter("");
    setDateFilter(focusDate && /^\d{4}-\d{2}-\d{2}$/.test(focusDate) ? focusDate : "");
  }

  const listKey = `${statusFilter}|${dateFilter}|${moveRequestsOnly}|${version}|${liveTick}`;
  const [list, setList] = useState<{ key: string; data?: DoctorAppointment[]; error?: string } | null>(null);
  const [overview, setOverview] = useState<DoctorAppointment[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (dateFilter) params.set("date", dateFilter);
    if (moveRequestsOnly) params.set("reschedule", "true");
    api<DoctorAppointment[]>(`/doctors/me/appointments${params.size ? `?${params}` : ""}`)
      .then((data) => !cancelled && setList({ key: listKey, data }))
      // A failed background refresh keeps the list already on screen (same filters only).
      .catch(
        (e) =>
          !cancelled &&
          setList((prev) =>
            prev?.data && prev.key.split("|").slice(0, 2).join("|") === `${statusFilter}|${dateFilter}`
              ? prev
              : { key: listKey, error: messageOf(e) },
          ),
      );
    return () => {
      cancelled = true;
    };
  }, [statusFilter, dateFilter, moveRequestsOnly, listKey]);

  // The doctor's own profile (is the location set?) and rating, for the banner and tile.
  const [me, setMe] = useState<DoctorProfile | null>(null);
  const [reviews, setReviews] = useState<DoctorReviewPage | null>(null);
  useEffect(() => {
    if (assistant) return; // the doctor's own profile and reviews aren't an assistant's
    let cancelled = false;
    api<DoctorProfile>("/doctors/me")
      .then((p) => !cancelled && setMe(p))
      .catch(() => {});
    api<DoctorReviewPage>("/doctors/me/reviews?page_size=1")
      .then((r) => !cancelled && setReviews(r))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [liveTick, assistant]);

  // Unfiltered "today and upcoming" view, for the summary tiles.
  useEffect(() => {
    let cancelled = false;
    api<DoctorAppointment[]>("/doctors/me/appointments")
      .then((data) => !cancelled && setOverview(data))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [version, liveTick]);

  const stats = useMemo(() => {
    const all = overview ?? [];
    return {
      today: today ? all.filter((a) => a.slot.date === today && (a.status === "pending" || a.status === "confirmed")).length : 0,
      pending: all.filter((a) => a.status === "pending").length,
      confirmed: all.filter((a) => a.status === "confirmed").length,
    };
  }, [overview, today]);

  const current = list; // the previous result stays visible while a refresh is in flight
  const focusLoaded = focusId !== null && current?.data?.some((a) => a.id === focusId);
  useEffect(() => {
    if (focusLoaded) document.getElementById(`appointment-${focusId}`)?.scrollIntoView({ block: "center" });
  }, [focusLoaded, focusId]);
  const refresh = () => setVersion((v) => v + 1);
  const filtered = statusFilter !== "" || dateFilter !== "";

  return (
    <Container className="py-10">
      <PageHeader
        title={assistant ? `Appointments · ${session?.assistantFor?.doctor_name ?? "Doctor"}` : displayName ? `Welcome, ${displayName}` : "Doctor dashboard"}
        subtitle={
          assistant
            ? "You're working as this doctor's assistant. Patients' reasons for visiting and their records stay with the doctor."
            : "Manage your appointment requests and consultations."
        }
        actions={
          !assistant || session?.assistantFor?.can_manage_schedule ? (
            <ButtonLink href="/doctor/availability" variant="secondary">
              Manage availability
            </ButtonLink>
          ) : undefined
        }
      />

      {!assistant && profileLoaded && !displayName && !me && (
        <div className="mt-6">
          <Alert tone="warning">
            Complete your profile so patients can find you.{" "}
            <Link href="/doctor/profile" className="font-semibold underline">
              Edit profile
            </Link>
          </Alert>
        </div>
      )}

      {me && <VerificationBanner profile={me} onChange={setMe} />}

      {me && me.missing_fields.includes("practice") && (
        <div className="mt-6">
          <Alert tone="warning">
            Add where you see patients — a clinic, a hospital or online consultations — with your fees.{" "}
            <Link href="/doctor/practices" className="font-semibold underline">
              Clinics &amp; fees
            </Link>
          </Alert>
        </div>
      )}
      {me?.specialty_needs_update && (
        <div className="mt-6">
          <Alert tone="warning">
            Please choose your specialty from MedConnect&apos;s list, so patients searching by specialty find you.{" "}
            <Link href="/doctor/profile" className="font-semibold underline">Edit profile</Link>
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Today's appointments", value: stats.today },
          { label: "Awaiting your confirmation", value: stats.pending },
          { label: "Confirmed upcoming", value: stats.confirmed },
        ].map((s) => (
          <Card key={s.label}>
            <p className="text-sm text-slate-600">{s.label}</p>
            <p className="mt-1 text-3xl font-bold text-ink">{overview ? s.value : "–"}</p>
          </Card>
        ))}
        {!assistant && <Link href="/doctor/reviews" className="block rounded-xl focus-visible:outline-2 focus-visible:outline-brand-700">
          <Card className="h-full hover:border-brand-600">
            <p className="text-sm text-slate-600">Your rating</p>
            <p className="mt-1 text-3xl font-bold text-ink">
              {!reviews ? "–" : reviews.summary.average !== null ? `★ ${reviews.summary.average.toFixed(1)}` : "New"}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {reviews && reviews.summary.count > 0
                ? `${reviews.summary.count} review${reviews.summary.count === 1 ? "" : "s"}${reviews.unreplied ? ` · ${reviews.unreplied} to reply to` : ""}`
                : "No reviews yet"}
            </p>
          </Card>
        </Link>}
      </div>

      <div className="mt-8 flex gap-2 border-b border-slate-200" role="tablist">
        {(assistant ? (["appointments"] as const) : (["appointments", "follow-ups"] as const)).map((v) => (
          <button
            key={v}
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${view === v ? "border-brand-700 text-brand-800" : "border-transparent text-slate-600 hover:text-ink"}`}
          >
            {v === "appointments" ? "Appointments" : "Follow-ups"}
          </button>
        ))}
      </div>

      {view === "follow-ups" && (
        <div className="mt-6">
          <DoctorFollowUps liveTick={liveTick} />
        </div>
      )}

      {view === "appointments" && (
        <>
          <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="sm:w-60">
              <Field label="Status" htmlFor="status-filter">
                <Select
                  id="status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "" | AppointmentStatus)}
                >
                  {STATUS_FILTERS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="sm:w-52">
              <Field label="Date" htmlFor="date-filter" hint="Empty = today and upcoming">
                <Input id="date-filter" type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm text-ink sm:mt-8">
              <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={moveRequestsOnly} onChange={(e) => setMoveRequestsOnly(e.target.checked)} />
              Requests to change the time only
            </label>
            {filtered && (
              <Button
                variant="ghost"
                onClick={() => {
                  setStatusFilter("");
                  setDateFilter("");
                }}
                className="sm:mt-7"
              >
                Clear filters
              </Button>
            )}
          </div>

          <div className="mt-6 grid gap-4">
            {!current && <p className="text-slate-500">Loading appointments…</p>}
            {current?.error && <Alert tone="error">{current.error}</Alert>}
            {current?.data?.length === 0 && (
              <EmptyState title={filtered ? "No appointments match these filters" : "No upcoming appointments"}>
                {!filtered && (
                  <>
                    Patients can book any time within your weekly hours.{" "}
                    <Link href="/doctor/availability" className="font-semibold text-brand-700 hover:underline">
                      Set your availability
                    </Link>
                  </>
                )}
              </EmptyState>
            )}
            {current?.data?.map((a) => (
              <AppointmentRow
                key={a.id}
                appointment={a}
                now={now}
                highlighted={a.id === focusId}
                onChanged={refresh}
                onCancel={setCancelling}
                assistant={assistant}
                canPayments={canPayments}
              />
            ))}
          </div>
        </>
      )}

      {cancelling && (
        <CancelDialog
          appointment={cancelling}
          onClose={() => setCancelling(null)}
          onCancelled={() => {
            setCancelling(null);
            refresh();
          }}
        />
      )}
    </Container>
  );
}

export default function DoctorPage() {
  return (
    <RequireRole role="doctor" allowAssistant>
      <Suspense fallback={<PageLoading />}>
        <DoctorDashboard />
      </Suspense>
    </RequireRole>
  );
}
