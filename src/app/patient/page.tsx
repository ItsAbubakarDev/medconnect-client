"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";

import { CancellationInfo } from "@/components/cancellation-info";
import { ClosingNote } from "@/components/closing-note";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FollowUpActions, FollowUpStatusBadge, FollowUpSummary, FollowUpsCard } from "@/components/follow-ups-card";
import { Stars } from "@/components/rating";
import { ReviewDialog, reviewWindowOpen } from "@/components/review-dialog";
import { RequireRole } from "@/components/require-role";
import { RescheduleDialog } from "@/components/reschedule-dialog";
import { PaymentPanel } from "@/components/payment-panel";
import { PaymentBadge, StatusBadge, TypeBadge } from "@/components/status-badge";
import { Alert, Button, ButtonLink, Card, Container, EmptyState, Field, PageHeader, PageLoading, Textarea } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ForBadge, personName, useFamily, whose, withPerson } from "@/lib/family";
import { useLiveRefresh } from "@/lib/use-live-refresh";
import { formatDate, formatFee, formatTime, hasStarted } from "@/lib/format";
import { timeAgo } from "@/lib/notifications";
import { TYPE_LABELS } from "@/lib/follow-ups";
import type { DoctorPublic, FollowUp, PatientAppointment, PrescriptionSummary } from "@/lib/types";
import { useNow } from "@/lib/use-now";

const slotKey = (a: PatientAppointment) => `${a.slot.date}T${a.slot.start_time}`;

type Tab = "upcoming" | "requests" | "completed" | "cancelled" | "missed" | "rescheduled";
const TABS: [Tab, string][] = [
  ["upcoming", "Upcoming"],
  ["requests", "Awaiting confirmation"],
  ["completed", "Completed"],
  ["cancelled", "Cancelled"],
  ["missed", "Missed"],
  ["rescheduled", "Rescheduled"],
];

/** One line on what this appointment's doctor can see of the patient's history. */
function SharingLine({ appointment: a, doctorName }: { appointment: PatientAppointment; doctorName: string }) {
  const now = useNow();
  const s = a.sharing;
  if (!s || a.status === "cancelled" || a.status === "expired" || a.status === "no_show") return null;
  const access = s.access;
  let text: string;
  const your = whose(a.patient);
  const Your = whose(a.patient, true);
  if (s.status === "revoked") text = `You stopped sharing ${your} medical history for this appointment.`;
  else if (access.reason === "pending") text = `${Your} medical history will be shared with ${doctorName} once they accept.`;
  else if (access.reason === "expired") text = `The follow-up period has ended; ${your} history is no longer shared.`;
  else
    text = `${Your} medical history is shared with ${doctorName} until ${formatDate(access.ends_on)}${s.excluded_count ? ` (${s.excluded_count} item${s.excluded_count > 1 ? "s" : ""} left out)` : ""}.`;
  const viewed =
    s.doctor_views > 0 && s.last_viewed_at && now !== null
      ? ` Viewed ${s.doctor_views} time${s.doctor_views > 1 ? "s" : ""}, last ${timeAgo(s.last_viewed_at, now)}.`
      : "";
  return (
    <p className="mt-2 text-sm text-slate-600">
      {text}
      {viewed}{" "}
      <Link href={`/patient/appointments/${a.id}/sharing`} className="font-semibold text-brand-700 hover:underline">
        Manage sharing
      </Link>
    </p>
  );
}

/** For a completed visit: the patient's review, or the invitation to leave one. */
function ReviewLine({ appointment: a, onOpen }: { appointment: PatientAppointment; onOpen: () => void }) {
  const now = useNow();
  if (a.status !== "completed") return null;
  const open = reviewWindowOpen(a, now);
  if (a.review) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
        <span>Your review:</span>
        <Stars value={a.review.rating} size={14} />
        {a.review.reply && <span className="font-medium text-brand-800">· The doctor replied</span>}
      </div>
    );
  }
  if (!open || !a.review_open_until) return null;
  return (
    <p className="mt-2 text-sm text-slate-600">
      How was your visit? You can leave a review until {formatDate(a.review_open_until.slice(0, 10))}.{" "}
      <button type="button" onClick={onOpen} className="font-semibold text-brand-700 hover:underline">
        Rate your visit
      </button>
    </p>
  );
}

function AppointmentItem({
  appointment,
  doctor,
  highlighted,
  openReview,
  recommended,
  hasPrescription,
  onChanged,
}: {
  appointment: PatientAppointment;
  /** The doctor issued a prescription for this visit. */
  hasPrescription: boolean;
  doctor: DoctorPublic | null | undefined;
  /** The follow-up the doctor recommended at this visit, if any. */
  recommended: FollowUp | undefined;
  /** Opened from a notification: outlined so it's easy to spot. */
  highlighted: boolean;
  /** Opened from a "leave a review" / "the doctor replied" notification. */
  openReview: boolean;
  onChanged: () => void;
}) {
  const { displayName } = useAuth();
  const now = useNow();
  const [confirming, setConfirming] = useState<"cancel" | "withdraw" | "accept-offer" | "decline-offer" | null>(null);
  const [cancelNote, setCancelNote] = useState("");
  const [moving, setMoving] = useState(false);
  const [reviewing, setReviewing] = useState(openReview);
  const reviewable = appointment.status === "completed" && (appointment.review !== null || reviewWindowOpen(appointment, now));
  const canCancel = appointment.status === "pending" || appointment.status === "confirmed";
  const requested = appointment.requested_slot;
  const canMove = canCancel && !requested && now !== null && !hasStarted(appointment.slot, now);
  const offered = requested && appointment.reschedule_requested_by === "doctor";
  const type = appointment.consultation_type;
  const place = appointment.practice?.facility;
  const doctorName = doctor?.full_name ?? "your doctor";
  const when = `${formatDate(appointment.slot.date)} at ${formatTime(appointment.slot.start_time)}`;
  const requestedWhen = requested ? `${formatDate(requested.date)} at ${formatTime(requested.start_time)}` : "";

  async function cancel() {
    await api(`/appointments/${appointment.id}/cancel`, { method: "PATCH", body: { note: cancelNote.trim() || null } });
    setConfirming(null);
    onChanged();
  }

  async function answerOffer(accept: boolean) {
    await api(`/appointments/${appointment.id}/reschedule/respond`, { method: "POST", body: { accept } });
    setConfirming(null);
    onChanged();
  }

  async function withdraw() {
    await api(`/appointments/${appointment.id}/reschedule`, { method: "DELETE" });
    setConfirming(null);
    onChanged();
  }

  return (
    <Card className={highlighted ? "ring-2 ring-brand-600" : ""}>
      <div id={`appointment-${appointment.id}`} className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/doctors/${appointment.doctor_id}`}
              className="truncate text-lg font-semibold text-ink hover:text-brand-700"
            >
              {doctor === undefined ? "Loading doctor…" : (doctor?.full_name ?? "Doctor")}
            </Link>
            <StatusBadge status={appointment.status} />
            <TypeBadge type={type} />
            {appointment.times_moved > 0 && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">Rescheduled</span>
            )}
            {appointment.payment && <PaymentBadge payment={appointment.payment} />}
            <ForBadge person={appointment.patient} />
          </div>
          {doctor?.specialty && <p className="text-sm font-medium text-brand-700">{doctor.specialty}</p>}
          <p className="mt-2 text-slate-700">
            {formatDate(appointment.slot.date)} · {formatTime(appointment.slot.start_time)} –{" "}
            {formatTime(appointment.slot.end_time)}
            {appointment.fee && <span className="text-slate-500"> · {formatFee(appointment.fee)}</span>}
          </p>
          {type === "clinic" && place && (
            <p className="text-sm text-slate-600">
              At {place.name}, {[place.address, place.area, place.city].filter(Boolean).join(", ")}
              {(appointment.practice?.phone || place.phone) && ` · ${appointment.practice?.phone || place.phone}`}
            </p>
          )}
          {type !== "clinic" && (appointment.status === "confirmed" || appointment.status === "pending") && (
            <p className="text-sm text-slate-600">
              {type === "audio" ? "Audio call" : "Video call"} — join from here a few minutes early. Allow your browser to use the microphone{type === "video" ? " and camera" : ""}.
            </p>
          )}
          {appointment.follow_up && (
            <p className="mt-1 text-sm font-medium text-violet-800">
              Follow-up of {whose(appointment.patient)} {formatDate(appointment.follow_up.original_visit_date)} visit ·{" "}
              {TYPE_LABELS[appointment.follow_up.consultation_type]} · {appointment.follow_up.fee_label}
            </p>
          )}
          {appointment.notes && <p className="mt-1 break-words text-sm text-slate-600">Your note: {appointment.notes}</p>}
          {appointment.status === "pending" && <p className="mt-1 text-sm text-amber-800">Waiting for the doctor to confirm.</p>}
          {offered && (
            <div className="mt-2 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900" data-testid="move-offered">
              <p>
                {doctorName} asked to move this to <span className="font-semibold">{requestedWhen}</span>. Take the new time or keep
                the current one.
              </p>
              {appointment.reschedule_note && <p className="mt-1 break-words">Note from the doctor: {appointment.reschedule_note}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setConfirming("accept-offer")}>Take the new time</Button>
                <Button size="sm" variant="secondary" onClick={() => setConfirming("decline-offer")}>Keep the current time</Button>
              </div>
            </div>
          )}
          {requested && !offered && (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="move-requested">
              You asked to move this to <span className="font-semibold">{requestedWhen}</span>. Waiting for {doctorName} to
              accept; until then it stays at this time.
            </p>
          )}
          <ClosingNote appointment={appointment} viewer="patient" />
          <CancellationInfo appointment={appointment} viewer="patient" />
          {appointment.status === "cancelled" && appointment.cancelled_by === "doctor" && (
            <p className="mt-2 text-sm">
              <Link href={`/doctors/${appointment.doctor_id}?practice=${appointment.practice_id ?? ""}&type=${type}#book`} className="font-semibold text-brand-700 hover:underline">
                Book another time with {doctorName} →
              </Link>
            </p>
          )}
          {appointment.status === "no_show" && (
            <p className="mt-2 text-sm text-slate-600">The doctor marked this appointment as missed. If that&apos;s a mistake, please contact the clinic.</p>
          )}
          <PaymentPanel appointment={appointment} onChanged={onChanged} />
          <SharingLine appointment={appointment} doctorName={doctor?.full_name ?? "your doctor"} />
          <ReviewLine appointment={appointment} onOpen={() => setReviewing(true)} />
          {recommended && (
            <div className="mt-3 rounded-lg border border-violet-200 bg-violet-50/50 p-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                    Follow-up recommended <FollowUpStatusBadge status={recommended.status} />
                  </p>
                  <FollowUpSummary f={recommended} />
                </div>
                <FollowUpActions f={recommended} />
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-stretch">
          {appointment.status === "confirmed" && type !== "clinic" && (
            <ButtonLink href={`/appointments/${appointment.id}/call`}>{type === "audio" ? "Join audio call" : "Join video call"}</ButtonLink>
          )}
          {hasPrescription && (
            <ButtonLink href={`/patient/prescriptions?appointment=${appointment.id}`} variant="secondary">
              Prescription
            </ButtonLink>
          )}
          {canMove && (
            <Button variant="secondary" onClick={() => setMoving(true)}>
              Change time
            </Button>
          )}
          {requested && !offered && (
            <Button variant="secondary" onClick={() => setConfirming("withdraw")}>
              Withdraw request
            </Button>
          )}
          {canCancel && (
            <Button variant="danger" onClick={() => setConfirming("cancel")}>
              Cancel appointment
            </Button>
          )}
          {reviewable && (
            <Button variant={appointment.review ? "secondary" : "accent"} onClick={() => setReviewing(true)}>
              {!appointment.review ? "Rate your visit" : appointment.review.can_edit ? "Edit your review" : "View your review"}
            </Button>
          )}
        </div>
      </div>

      {reviewing && reviewable && (
        <ReviewDialog
          appointment={appointment}
          doctorName={doctor?.full_name ?? "your doctor"}
          patientName={displayName}
          onClose={() => setReviewing(false)}
          onChanged={onChanged}
        />
      )}

      {moving && (
        <RescheduleDialog
          appointment={appointment}
          doctorName={doctorName}
          onClose={() => setMoving(false)}
          onDone={() => {
            setMoving(false);
            onChanged();
          }}
        />
      )}

      {confirming === "withdraw" && (
        <ConfirmDialog
          title="Withdraw your request to move?"
          confirmLabel="Withdraw request"
          busyLabel="Withdrawing…"
          cancelLabel="Keep request"
          onConfirm={withdraw}
          onClose={() => setConfirming(null)}
        >
          <p>
            {whose(appointment.patient, true)} appointment with <span className="font-semibold text-ink">{doctorName}</span> stays on{" "}
            <span className="font-semibold text-ink">{when}</span>, and {requestedWhen} is released for others to book.
          </p>
        </ConfirmDialog>
      )}

      {confirming === "cancel" && (
        <ConfirmDialog
          title="Cancel this appointment?"
          confirmLabel="Yes, cancel appointment"
          busyLabel="Cancelling…"
          cancelLabel="Keep appointment"
          tone="danger"
          onConfirm={cancel}
          onClose={() => setConfirming(null)}
        >
          <p>
            {whose(appointment.patient, true)} appointment with <span className="font-semibold text-ink">{doctorName}</span> on{" "}
            <span className="font-semibold text-ink">{when}</span> will be cancelled and the doctor will be told.
          </p>
          <p>This can&apos;t be undone — to see them, you&apos;d need to book again (the time may be taken by then).</p>
          {requested && <p>Your request to move it to {requestedWhen} is withdrawn with it.</p>}
          {appointment.payment?.status === "paid" && appointment.payment.collector === "medconnect" && (
            <p>MedConnect will refund your online payment.</p>
          )}
          <Field label="Reason (optional, for the doctor)" htmlFor={`cancel-note-${appointment.id}`}>
            <Textarea id={`cancel-note-${appointment.id}`} rows={2} maxLength={500} value={cancelNote} onChange={(e) => setCancelNote(e.target.value)} />
          </Field>
        </ConfirmDialog>
      )}
      {confirming === "accept-offer" && (
        <ConfirmDialog title="Take the new time?" confirmLabel="Take the new time" busyLabel="Saving…" cancelLabel="Go back"
          onConfirm={() => answerOffer(true)} onClose={() => setConfirming(null)}>
          <p>{whose(appointment.patient, true)} appointment with <span className="font-semibold text-ink">{doctorName}</span> moves from {when} to <span className="font-semibold text-ink">{requestedWhen}</span>.</p>
        </ConfirmDialog>
      )}
      {confirming === "decline-offer" && (
        <ConfirmDialog title="Keep the current time?" confirmLabel="Keep the current time" busyLabel="Saving…" cancelLabel="Go back"
          onConfirm={() => answerOffer(false)} onClose={() => setConfirming(null)}>
          <p>The appointment stays on <span className="font-semibold text-ink">{when}</span> and the doctor is told. If you can&apos;t make that time either, you can cancel it.</p>
        </ConfirmDialog>
      )}
    </Card>
  );
}

function PatientDashboard() {
  const { displayName, profileLoaded } = useAuth();
  const searchParams = useSearchParams();
  const bookedId = searchParams.get("booked");
  // ?appointment=ID: opened from a notification — show that appointment's tab and point at it.
  const focusId = Number(searchParams.get("appointment")) || null;
  const reviewFocus = searchParams.get("review") === "1";
  const [focused, setFocused] = useState<number | null>(null);
  const [version, setVersion] = useState(0);
  const [appointments, setAppointments] = useState<{ version: number; data?: PatientAppointment[]; error?: string } | null>(null);
  const [doctors, setDoctors] = useState<Record<number, DoctorPublic | null>>({});
  const [followUps, setFollowUps] = useState<FollowUp[] | null>(null);
  const [tab, setTab] = useState<Tab>("upcoming");
  const { family } = useFamily();
  // Whose appointments to show: everyone's (the default) or one person's.
  const [only, setOnly] = useState<number | null>(null);
  // Refetch every 10s (and on returning to the tab), so a doctor accepting, cancelling or
  // completing shows up without a reload.
  const liveTick = useLiveRefresh(10_000);

  useEffect(() => {
    let cancelled = false;
    api<PatientAppointment[]>("/appointments/me")
      .then((data) => !cancelled && setAppointments({ version, data }))
      // A failed background refresh keeps the list already on screen.
      .catch((e) => !cancelled && setAppointments((prev) => (prev?.data ? prev : { version, error: messageOf(e) })));
    return () => {
      cancelled = true;
    };
  }, [version, liveTick]);

  useEffect(() => {
    let cancelled = false;
    api<FollowUp[]>("/follow-ups/me")
      .then((data) => !cancelled && setFollowUps(data))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [version, liveTick]);
  const followUpByVisit = useMemo(() => new Map((followUps ?? []).map((f) => [f.appointment_id, f])), [followUps]);

  // Which visits have a prescription (for each card's "Prescription" button).
  const [prescribed, setPrescribed] = useState<Set<number>>(new Set());
  useEffect(() => {
    if (!family) return;
    let cancelled = false;
    // Prescriptions are listed per person: one request for each of the family.
    Promise.all(
      family.people.map((p) =>
        api<PrescriptionSummary[]>(withPerson("/prescriptions/mine", p.is_account_holder ? null : p.id)).catch(
          () => [] as PrescriptionSummary[],
        ),
      ),
    ).then((lists) => !cancelled && setPrescribed(new Set(lists.flat().map((p) => p.appointment_id))));
    return () => {
      cancelled = true;
    };
  }, [version, liveTick, family]);

  const everyone = appointments?.data;
  const list = useMemo(
    () => (everyone && only !== null ? everyone.filter((a) => a.patient_id === only) : everyone),
    [everyone, only],
  );

  // The patient's appointment list only carries doctor_id; look each doctor up once.
  useEffect(() => {
    if (!list) return;
    const missing = [...new Set(list.map((a) => a.doctor_id))].filter((id) => !(id in doctors));
    if (missing.length === 0) return;
    let cancelled = false;
    Promise.all(
      missing.map((id) =>
        api<DoctorPublic>(`/doctors/${id}`, { auth: false })
          .then((d) => [id, d] as const)
          .catch(() => [id, null] as const),
      ),
    ).then((entries) => !cancelled && setDoctors((prev) => ({ ...prev, ...Object.fromEntries(entries) })));
    return () => {
      cancelled = true;
    };
  }, [list, doctors]);

  const groups = useMemo(() => {
    const all = list ?? [];
    const ahead = (a: PatientAppointment, b: PatientAppointment) => slotKey(a).localeCompare(slotKey(b));
    const behind = (a: PatientAppointment, b: PatientAppointment) => slotKey(b).localeCompare(slotKey(a));
    return {
      upcoming: all.filter((a) => a.status === "confirmed").sort(ahead),
      requests: all.filter((a) => a.status === "pending").sort(ahead),
      completed: all.filter((a) => a.status === "completed").sort(behind),
      cancelled: all.filter((a) => a.status === "cancelled" || a.status === "expired").sort(behind),
      missed: all.filter((a) => a.status === "no_show").sort(behind),
      rescheduled: all.filter((a) => a.times_moved > 0 || a.requested_slot).sort(behind),
    };
  }, [list]);

  if (focusId !== null && focusId !== focused && list) {
    const target = list.find((a) => a.id === focusId);
    if (target) {
      setFocused(focusId);
      setTab(
        target.status === "confirmed" ? "upcoming" : target.status === "pending" ? "requests" : target.status === "completed"
          ? "completed" : target.status === "no_show" ? "missed" : "cancelled",
      );
    }
  }
  useEffect(() => {
    if (focused !== null) document.getElementById(`appointment-${focused}`)?.scrollIntoView({ block: "center" });
  }, [focused, tab]);

  const shown = groups[tab];

  return (
    <Container className="py-10">
      <PageHeader
        title="My appointments"
        subtitle={displayName ? `Signed in as ${displayName}` : undefined}
        actions={
          <>
            <ButtonLink href="/patient/history" variant="secondary">
              My health record
            </ButtonLink>
            <ButtonLink href="/doctors" variant="accent">
              Book a new appointment
            </ButtonLink>
          </>
        }
      />

      <div className="mt-6 space-y-4">
        {bookedId && (
          <Alert tone="success">
            Appointment booked. The doctor will confirm it shortly — you&apos;ll see the status change here. If it&apos;s an online
            consultation, you can pay for it below.
          </Alert>
        )}
        {profileLoaded && !displayName && (
          <Alert tone="warning">
            Add your full name to your profile — it&apos;s required to book appointments.{" "}
            <Link href="/patient/profile" className="font-semibold underline">
              Complete profile
            </Link>
          </Alert>
        )}
      </div>

      {followUps && followUps.length > 0 && (
        <div className="mt-6">
          <FollowUpsCard
            followUps={followUps}
            holderPatientId={family?.people[0]?.id}
            onChanged={() => setVersion((v) => v + 1)}
          />
        </div>
      )}

      {family && family.people.length > 1 && (
        <div className="mt-6 flex flex-wrap items-center gap-2" role="group" aria-label="Whose appointments">
          <span className="mr-1 text-sm font-medium text-slate-600">Show:</span>
          {[{ id: null as number | null, label: "Everyone" }, ...family.people.map((p) => ({ id: p.id as number | null, label: personName(p) }))].map(
            (o) => (
              <button
                key={o.id ?? "all"}
                type="button"
                aria-pressed={only === o.id}
                onClick={() => setOnly(o.id)}
                className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition ${
                  only === o.id
                    ? "border-brand-700 bg-brand-700 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:border-brand-600 hover:text-brand-800"
                }`}
              >
                {o.label}
              </button>
            ),
          )}
        </div>
      )}

      <div className="mt-6 flex gap-1 overflow-x-auto border-b border-slate-200" role="tablist">
        {TABS.map(([t, label]) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-semibold ${tab === t ? "border-brand-700 text-brand-800" : "border-transparent text-slate-600 hover:text-ink"}`}
          >
            {label} ({groups[t].length})
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-4">
        {!appointments && <p className="text-slate-500">Loading appointments…</p>}
        {appointments?.error && <Alert tone="error">{appointments.error}</Alert>}
        {list && shown.length === 0 && (
          <EmptyState title={`No ${TABS.find(([t]) => t === tab)?.[1].toLowerCase()} appointments`}>
            {(tab === "upcoming" || tab === "requests") && (
              <Link href="/doctors" className="font-semibold text-brand-700 hover:underline">
                Find a doctor and book a consultation
              </Link>
            )}
          </EmptyState>
        )}
        {shown.map((a) => (
          <AppointmentItem
            key={a.id}
            appointment={a}
            doctor={doctors[a.doctor_id]}
            highlighted={a.id === focusId}
            openReview={reviewFocus && a.id === focusId}
            recommended={followUpByVisit.get(a.id)}
            hasPrescription={prescribed.has(a.id)}
            onChanged={() => setVersion((v) => v + 1)}
          />
        ))}
      </div>
    </Container>
  );
}

export default function PatientPage() {
  return (
    <RequireRole role="patient">
      <Suspense fallback={<PageLoading />}>
        <PatientDashboard />
      </Suspense>
    </RequireRole>
  );
}
