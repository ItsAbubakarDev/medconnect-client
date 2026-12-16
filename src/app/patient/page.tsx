"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  Hourglass,
  MapPin,
  Mic,
  RefreshCw,
  Sparkles,
  Star,
  Video,
} from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { CancellationInfo } from "@/components/cancellation-info";
import { ClosingNote } from "@/components/closing-note";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DoctorPhoto } from "@/components/doctor-card";
import { FollowUpActions, FollowUpStatusBadge, FollowUpSummary, FollowUpsCard } from "@/components/follow-ups-card";
import { Stars } from "@/components/rating";
import { ReviewDialog, reviewWindowOpen } from "@/components/review-dialog";
import { RequireRole } from "@/components/require-role";
import { RescheduleDialog } from "@/components/reschedule-dialog";
import { PaymentPanel } from "@/components/payment-panel";
import { PaymentBadge, StatusBadge, TypeBadge } from "@/components/status-badge";
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  Container,
  EmptyState,
  ErrorState,
  Field,
  Illustration,
  PageHeader,
  PageLoading,
  SegmentedControl,
  Skeleton,
  SkeletonList,
  StatCard,
  TabPanel,
  Tabs,
  Textarea,
} from "@/components/ui";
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
const EMPTY_TITLES: Record<Tab, string> = {
  upcoming: "No upcoming appointments",
  requests: "Nothing awaiting confirmation",
  completed: "No completed appointments yet",
  cancelled: "No cancelled appointments",
  missed: "No missed appointments",
  rescheduled: "No rescheduled appointments",
};

/** One line of appointment detail with an icon in front. */
function Detail({ icon, children, className = "" }: { icon: ReactNode; children: ReactNode; className?: string }) {
  return (
    <p className={`flex items-start gap-2 text-sm text-slate-700 [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-slate-400 ${className}`}>
      {icon}
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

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
    <p className="mt-3 text-sm text-slate-600">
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
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
        <span>Your review:</span>
        <Stars value={a.review.rating} size={14} />
        {a.review.reply && <span className="font-medium text-brand-800">· The doctor replied</span>}
      </div>
    );
  }
  if (!open || !a.review_open_until) return null;
  return (
    <p className="mt-3 text-sm text-slate-600">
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
  const canJoin = appointment.status === "confirmed" && type !== "clinic";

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
    <Card as="article" className={highlighted ? "ring-2 ring-brand-600 ring-offset-2" : ""}>
      <div id={`appointment-${appointment.id}`} className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-3">
            {doctor === undefined ? (
              <Skeleton className="size-12 shrink-0 rounded-full" />
            ) : (
              <DoctorPhoto doctor={doctor ?? { full_name: null, profile_image_url: null }} />
            )}
            <div className="min-w-0 flex-1">
              {doctor === undefined ? (
                <div role="status" aria-label="Loading doctor">
                  <Skeleton className="h-5 w-40 max-w-full" />
                  <Skeleton className="mt-1.5 h-3.5 w-24" />
                </div>
              ) : (
                <>
                  <Link
                    href={`/doctors/${appointment.doctor_id}`}
                    className="block min-w-0 truncate text-lg font-semibold text-ink hover:text-brand-700"
                  >
                    {doctor?.full_name ?? "Doctor"}
                  </Link>
                  {doctor?.specialty && <p className="truncate text-sm font-medium text-brand-700">{doctor.specialty}</p>}
                </>
              )}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <StatusBadge status={appointment.status} />
            <TypeBadge type={type} />
            {appointment.times_moved > 0 && (
              <Badge tone="neutral" icon={<RefreshCw aria-hidden />}>
                Rescheduled
              </Badge>
            )}
            {appointment.payment && <PaymentBadge payment={appointment.payment} />}
            <ForBadge person={appointment.patient} />
          </div>
          <div className="mt-3 space-y-1">
            <Detail icon={<CalendarDays aria-hidden />} className="font-medium text-ink">
              {formatDate(appointment.slot.date)} · {formatTime(appointment.slot.start_time)} – {formatTime(appointment.slot.end_time)}
            </Detail>
            {appointment.fee && <Detail icon={<Banknote aria-hidden />}>{formatFee(appointment.fee)}</Detail>}
            {type === "clinic" && place && (
              <Detail icon={<MapPin aria-hidden />}>
                {place.name}, {[place.address, place.area, place.city].filter(Boolean).join(", ")}
                {(appointment.practice?.phone || place.phone) && ` · ${appointment.practice?.phone || place.phone}`}
              </Detail>
            )}
            {type !== "clinic" && (appointment.status === "confirmed" || appointment.status === "pending") && (
              <Detail icon={type === "audio" ? <Mic aria-hidden /> : <Video aria-hidden />}>
                {type === "audio" ? "Audio call" : "Video call"} — join from here a few minutes early. Allow your browser to use the microphone
                {type === "video" ? " and camera" : ""}.
              </Detail>
            )}
            {appointment.follow_up && (
              <Detail icon={<Sparkles aria-hidden />} className="[&>svg]:text-violet-500">
                <span className="font-medium text-violet-800">
                  Follow-up of {whose(appointment.patient)} {formatDate(appointment.follow_up.original_visit_date)} visit ·{" "}
                  {TYPE_LABELS[appointment.follow_up.consultation_type]} · {appointment.follow_up.fee_label}
                </span>
              </Detail>
            )}
            {appointment.notes && (
              <Detail icon={<FileText aria-hidden />}>
                <span className="text-slate-600">Your note: {appointment.notes}</span>
              </Detail>
            )}
          </div>
          {appointment.status === "pending" && (
            <p className="mt-2 flex items-start gap-1.5 text-sm text-warning-800">
              <Hourglass className="mt-0.5 size-4 shrink-0" aria-hidden />
              Waiting for the doctor to confirm.
            </p>
          )}
          {offered && (
            <div className="mt-3 rounded-card-sm border border-info-200 bg-info-50 px-4 py-3 text-sm text-info-800" data-testid="move-offered">
              <p>
                {doctorName} asked to move this to <span className="font-semibold">{requestedWhen}</span>. Take the new time or keep
                the current one.
              </p>
              {appointment.reschedule_note && <p className="mt-1 break-words">Note from the doctor: {appointment.reschedule_note}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setConfirming("accept-offer")}>
                  Take the new time
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setConfirming("decline-offer")}>
                  Keep the current time
                </Button>
              </div>
            </div>
          )}
          {requested && !offered && (
            <p className="mt-3 rounded-card-sm border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800" data-testid="move-requested">
              You asked to move this to <span className="font-semibold">{requestedWhen}</span>. Waiting for {doctorName} to
              accept; until then it stays at this time.
            </p>
          )}
          <ClosingNote appointment={appointment} viewer="patient" />
          <CancellationInfo appointment={appointment} viewer="patient" />
          {appointment.status === "cancelled" && appointment.cancelled_by === "doctor" && (
            <div className="mt-3">
              <ButtonLink
                href={`/doctors/${appointment.doctor_id}?practice=${appointment.practice_id ?? ""}&type=${type}#book`}
                variant="outline"
                size="sm"
                trailingIcon={<ArrowRight aria-hidden />}
              >
                Book another time with {doctorName}
              </ButtonLink>
            </div>
          )}
          {appointment.status === "no_show" && (
            <p className="mt-2 text-sm text-slate-600">The doctor marked this appointment as missed. If that&apos;s a mistake, please contact the clinic.</p>
          )}
          <PaymentPanel appointment={appointment} onChanged={onChanged} />
          <SharingLine appointment={appointment} doctorName={doctor?.full_name ?? "your doctor"} />
          <ReviewLine appointment={appointment} onOpen={() => setReviewing(true)} />
          {recommended && (
            <div className="mt-3 rounded-card-sm border border-violet-200 bg-violet-50/50 p-4">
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

        <div className="flex shrink-0 flex-wrap gap-2 sm:w-44 sm:flex-col sm:items-stretch">
          {canJoin && (
            <ButtonLink href={`/appointments/${appointment.id}/call`} icon={type === "audio" ? <Mic aria-hidden /> : <Video aria-hidden />}>
              {type === "audio" ? "Join audio call" : "Join video call"}
            </ButtonLink>
          )}
          {reviewable && (
            <Button
              variant={appointment.review ? "secondary" : "accent"}
              icon={<Star aria-hidden />}
              onClick={() => setReviewing(true)}
            >
              {!appointment.review ? "Rate your visit" : appointment.review.can_edit ? "Edit your review" : "View your review"}
            </Button>
          )}
          {hasPrescription && (
            <ButtonLink href={`/patient/prescriptions?appointment=${appointment.id}`} variant="secondary" icon={<FileText aria-hidden />}>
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
            <p>Hamara Doctor will refund your online payment.</p>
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

/** The soonest confirmed appointment, up top where it's easy to find. */
function NextAppointment({ appointment: a, doctor, onDetails }: { appointment: PatientAppointment; doctor: DoctorPublic | null | undefined; onDetails: () => void }) {
  const type = a.consultation_type;
  const place = a.practice?.facility;
  return (
    <Card as="section" padding="none" className="overflow-hidden border-brand-200 bg-surface-brand">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          {doctor === undefined ? (
            <Skeleton className="size-20 shrink-0 rounded-full" />
          ) : (
            <DoctorPhoto doctor={doctor ?? { full_name: null, profile_image_url: null }} size="lg" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-eyebrow text-brand-700">Next appointment</p>
            {doctor === undefined ? (
              <Skeleton className="mt-1 h-6 w-48 max-w-full" />
            ) : (
              <Link href={`/doctors/${a.doctor_id}`} className="mt-0.5 block truncate text-h3 text-ink hover:text-brand-700">
                {doctor?.full_name ?? "Doctor"}
              </Link>
            )}
            {doctor?.specialty && <p className="truncate text-sm font-medium text-brand-700">{doctor.specialty}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <TypeBadge type={type} />
              <ForBadge person={a.patient} />
            </div>
            <div className="mt-3 space-y-1">
              <Detail icon={<CalendarDays aria-hidden />} className="font-semibold text-ink">
                {formatDate(a.slot.date)}
              </Detail>
              <Detail icon={<Clock aria-hidden />} className="font-medium text-ink">
                {formatTime(a.slot.start_time)} – {formatTime(a.slot.end_time)}
              </Detail>
              {type === "clinic" && place && (
                <Detail icon={<MapPin aria-hidden />}>
                  {place.name}
                  {place.area ? `, ${place.area}` : ""}
                </Detail>
              )}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:w-44 sm:flex-col">
          {type !== "clinic" && (
            <ButtonLink href={`/appointments/${a.id}/call`} icon={type === "audio" ? <Mic aria-hidden /> : <Video aria-hidden />}>
              {type === "audio" ? "Join audio call" : "Join video call"}
            </ButtonLink>
          )}
          <Button variant={type === "clinic" ? "primary" : "secondary"} onClick={onDetails} trailingIcon={<ArrowRight aria-hidden />}>
            Details
          </Button>
        </div>
      </div>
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
  const [followUpsError, setFollowUpsError] = useState<string | null>(null);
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
      .then((data) => {
        if (cancelled) return;
        setFollowUps(data);
        setFollowUpsError(null);
      })
      // Not worth blocking the page for: said in a small note, with a retry.
      .catch((e) => !cancelled && setFollowUpsError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [version, liveTick]);
  const followUpByVisit = useMemo(() => new Map((followUps ?? []).map((f) => [f.appointment_id, f])), [followUps]);

  // Which visits have a prescription (for each card's "Prescription" button).
  const [prescribed, setPrescribed] = useState<Set<number>>(new Set());
  const [prescribedError, setPrescribedError] = useState<string | null>(null);
  useEffect(() => {
    if (!family) return;
    let cancelled = false;
    // Prescriptions are listed per person: one request for each of the family.
    Promise.all(
      family.people.map((p) =>
        api<PrescriptionSummary[]>(withPerson("/prescriptions/mine", p.is_account_holder ? null : p.id)).then(
          (list) => ({ list, error: null as string | null }),
          (e) => ({ list: [] as PrescriptionSummary[], error: messageOf(e) }),
        ),
      ),
    ).then((results) => {
      if (cancelled) return;
      setPrescribed(new Set(results.flatMap((r) => r.list).map((p) => p.appointment_id)));
      setPrescribedError(results.find((r) => r.error)?.error ?? null);
    });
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
  const next = groups.upcoming[0];
  const loading = !appointments;
  const refetch = () => {
    setAppointments(null);
    setVersion((v) => v + 1);
  };
  const sideError = followUpsError || prescribedError;

  return (
    <Container className="py-8 lg:py-10">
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

      <div className="mt-6 space-y-6">
        {bookedId && (
          <Card as="section" padding="sm" className="border-success-200 bg-success-50">
            <div role="status" className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
              <Illustration name="success" className="h-24 shrink-0" />
              <div className="min-w-0">
                <p className="flex items-center justify-center gap-2 text-h4 text-success-800 sm:justify-start">
                  <CheckCircle2 className="size-5 shrink-0 text-success-600" aria-hidden />
                  Appointment booked
                </p>
                <p className="mt-1 text-sm text-success-800">
                  The doctor will confirm it shortly — you&apos;ll see the status change here. If it&apos;s an online consultation, you
                  can pay for it below.
                </p>
              </div>
            </div>
          </Card>
        )}
        {profileLoaded && !displayName && (
          <Alert
            tone="warning"
            action={
              <ButtonLink href="/patient/profile" size="sm" variant="secondary">
                Complete profile
              </ButtonLink>
            }
          >
            Add your full name to your profile — it&apos;s required to book appointments.
          </Alert>
        )}
        {sideError && (
          <Alert
            tone="warning"
            action={
              <Button size="sm" variant="secondary" onClick={() => setVersion((v) => v + 1)}>
                Try again
              </Button>
            }
          >
            {followUpsError ? "Your follow-ups couldn't be loaded" : "Prescription details couldn't be loaded"}: {sideError}
          </Alert>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="Upcoming" value={groups.upcoming.length} icon={<CalendarDays aria-hidden />} loading={loading} hint="Confirmed appointments" />
          <StatCard
            label="Awaiting confirmation"
            value={groups.requests.length}
            icon={<Hourglass aria-hidden />}
            tone="warning"
            loading={loading}
            hint="Requests the doctor hasn't accepted yet"
          />
          <StatCard label="Completed" value={groups.completed.length} icon={<CheckCircle2 aria-hidden />} tone="success" loading={loading} hint="Past visits" />
        </div>

        {next && (
          <NextAppointment
            appointment={next}
            doctor={doctors[next.doctor_id]}
            onDetails={() => {
              setTab("upcoming");
              // Give the tab a tick to render before scrolling to the card.
              setTimeout(() => document.getElementById(`appointment-${next.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 0);
            }}
          />
        )}

        {followUps && followUps.length > 0 && (
          <FollowUpsCard
            followUps={followUps}
            holderPatientId={family?.people[0]?.id}
            onChanged={() => setVersion((v) => v + 1)}
          />
        )}

        {family && family.people.length > 1 && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-slate-600">Show:</span>
            <SegmentedControl
              label="Whose appointments"
              value={only === null ? "all" : String(only)}
              onChange={(v) => setOnly(v === "all" ? null : Number(v))}
              options={[{ value: "all", label: "Everyone" }, ...family.people.map((p) => ({ value: String(p.id), label: personName(p) }))]}
            />
          </div>
        )}

        <div>
          <Tabs
            label="Appointments"
            idBase="appointments"
            value={tab}
            onChange={setTab}
            items={TABS.map(([key, label]) => ({ key, label, count: list ? groups[key].length : null }))}
          />
          <TabPanel idBase="appointments" value={tab} className="mt-6">
            {loading && <SkeletonList count={3} />}
            {appointments?.error && <ErrorState title="Your appointments couldn't be loaded" message={appointments.error} onRetry={refetch} />}
            {list && shown.length === 0 && (
              <EmptyState
                illustration="calendar"
                title={EMPTY_TITLES[tab]}
                action={
                  <ButtonLink href="/doctors" variant="accent">
                    Find a doctor
                  </ButtonLink>
                }
              >
                {tab === "upcoming" || tab === "requests"
                  ? "Book a consultation and it will show up here."
                  : "When an appointment ends up here, you'll see it in this list."}
              </EmptyState>
            )}
            {list && shown.length > 0 && (
              <div className="grid gap-4">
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
            )}
          </TabPanel>
        </div>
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
