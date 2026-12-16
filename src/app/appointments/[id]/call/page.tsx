"use client";

import { Activity, CalendarDays, Camera, FileText, Headphones, LayoutDashboard, MonitorSmartphone, PhoneOff, ShieldCheck, Video } from "lucide-react";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { DoctorPhoto } from "@/components/doctor-card";
import { RequireRole } from "@/components/require-role";
import { TypeBadge } from "@/components/status-badge";
import { Alert, Avatar, Button, ButtonLink, Card, Container, Illustration, PageLoading, Skeleton } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { dashboardPath, useAuth } from "@/lib/auth";
import { useCall, useCallStage } from "@/lib/call";
import { formatDate, formatTime, initials } from "@/lib/format";
import type { DoctorAppointment, DoctorPublic, PatientAppointment, VisitType } from "@/lib/types";

/** Who's on the other side, and when: shown in the lobby so people know they're in the right call. */
interface Summary {
  /** The other person (the doctor for a patient, the patient for a doctor). */
  name: string | null;
  /** The doctor's specialty (patients only). */
  specialty: string | null;
  photo: Pick<DoctorPublic, "full_name" | "profile_image_url"> | null;
  type: VisitType;
  date: string;
  time: string;
}

type SummaryState = { status: "loading" } | { status: "ready"; summary: Summary } | { status: "missing" } | { status: "error"; message: string };

async function loadSummary(id: number, role: "doctor" | "patient"): Promise<Summary | null> {
  if (role === "doctor") {
    const a = (await api<DoctorAppointment[]>("/doctors/me/appointments")).find((x) => x.id === id);
    if (!a) return null;
    const name = a.patient.full_name ? (a.patient.booked_by ? `${a.patient.full_name} (${a.patient.booked_by})` : a.patient.full_name) : null;
    return { name, specialty: null, photo: null, type: a.consultation_type, date: a.slot.date, time: a.slot.start_time };
  }
  const a = (await api<PatientAppointment[]>("/appointments/me")).find((x) => x.id === id);
  if (!a) return null;
  const doctor = await api<DoctorPublic>(`/doctors/${a.doctor_id}`, { auth: false }).catch(() => null);
  return {
    name: doctor?.full_name ?? null,
    specialty: doctor?.specialty ?? null,
    photo: doctor,
    type: a.consultation_type,
    date: a.slot.date,
    time: a.slot.start_time,
  };
}

function AppointmentSummary({ id, role }: { id: number; role: "doctor" | "patient" }) {
  const [state, setState] = useState<SummaryState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    loadSummary(id, role)
      .then((summary) => !cancelled && setState(summary ? { status: "ready", summary } : { status: "missing" }))
      .catch((e) => !cancelled && setState({ status: "error", message: messageOf(e) }));
    return () => {
      cancelled = true;
    };
  }, [id, role, attempt]);

  if (state.status === "missing") return null;
  if (state.status === "error") {
    return (
      <Alert
        tone="warning"
        action={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setState({ status: "loading" });
              setAttempt((a) => a + 1);
            }}
          >
            Try again
          </Button>
        }
      >
        The appointment details couldn&apos;t be loaded: {state.message}
      </Alert>
    );
  }
  if (state.status === "loading") {
    return (
      <div role="status" aria-live="polite" className="flex items-center gap-4 rounded-card-sm border border-line bg-surface-tint p-4">
        <span className="sr-only">Loading the appointment…</span>
        <Skeleton className="size-14 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="h-3.5 w-3/5" />
        </div>
      </div>
    );
  }
  const { summary } = state;
  const fallback = role === "doctor" ? "Your patient" : "Your doctor";
  return (
    <div className="flex items-center gap-4 rounded-card-sm border border-line bg-surface-tint p-4">
      {summary.photo ? <DoctorPhoto doctor={summary.photo} /> : <Avatar text={initials(summary.name)} size="md" tone={role === "doctor" ? "neutral" : "brand"} />}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-ink">{summary.name ?? fallback}</p>
        {summary.specialty && <p className="truncate text-sm font-medium text-brand-700">{summary.specialty}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
          <TypeBadge type={summary.type} />
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-4 shrink-0 text-slate-500" aria-hidden />
            {formatDate(summary.date)} at {formatTime(summary.time)}
          </span>
        </div>
      </div>
    </div>
  );
}

const CHECKS = [
  { Icon: Camera, text: "Allow camera and microphone access when your browser asks." },
  { Icon: Headphones, text: "Use a recent Chrome, Edge, Firefox or Safari, ideally with headphones." },
  { Icon: ShieldCheck, text: "Only you and the other participant of this appointment can join." },
  {
    Icon: MonitorSmartphone,
    text: "Once you're in, you can open other pages of Hamara Doctor — the call keeps going in a small window. Closing or reloading the tab ends it.",
  },
];

function Call() {
  const id = Number(useParams<{ id: string }>().id);
  const { session } = useAuth();
  const { call, notice, join, requestLeave } = useCall();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const home = session ? dashboardPath(session.role) : "/";
  // While this page is open, the call is shown full size below this header.
  useCallStage(id);

  // The token is requested on click (not on page load) so the browser's camera/microphone
  // prompt follows a deliberate action, and a fresh token is used for every join.
  async function start() {
    setJoining(true);
    setError(null);
    try {
      await join(id);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setJoining(false);
    }
  }

  if (call?.appointmentId === id) {
    return (
      <Container className="pb-3 pt-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-h3 flex items-center gap-2">
              <Video className="size-5 shrink-0 text-brand-700" aria-hidden />
              Video consultation
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              {session?.role === "doctor"
                ? "Write the prescription while you talk — the call carries on in a small window."
                : "You can use the menu to open other pages — the call carries on in a small window."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {session?.role === "doctor" && (
              <>
                <ButtonLink href={`/doctor/appointments/${id}?tab=clinical`} size="sm" variant="secondary" icon={<Activity aria-hidden />}>
                  Clinical panel
                </ButtonLink>
                <ButtonLink href={`/doctor/appointments/${id}?tab=prescription`} size="sm" icon={<FileText aria-hidden />}>
                  Write prescription
                </ButtonLink>
              </>
            )}
            <ButtonLink href={home} variant="secondary" size="sm" icon={<LayoutDashboard aria-hidden />}>
              Back to dashboard
            </ButtonLink>
            <Button variant="danger" size="sm" onClick={requestLeave} icon={<PhoneOff aria-hidden />}>
              Leave call
            </Button>
          </div>
        </div>
      </Container>
    );
  }

  if (call) {
    return (
      <Container size="narrow" className="py-8 lg:py-10">
        <Card padding="lg" className="mx-auto max-w-xl">
          <h1 className="text-h2">You&apos;re in another video call</h1>
          <p className="mt-2 text-slate-600">Leave that consultation before joining this one.</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href={`/appointments/${call.appointmentId}/call`} icon={<Video aria-hidden />}>
              Return to that call
            </ButtonLink>
            <Button variant="danger" onClick={requestLeave} icon={<PhoneOff aria-hidden />}>
              Leave that call
            </Button>
          </div>
        </Card>
      </Container>
    );
  }

  const dropped = notice?.appointmentId === id ? notice : null;
  const over = dropped !== null && !dropped.canRejoin; // the consultation itself has ended
  return (
    <Container size="narrow" className="py-8 lg:py-10">
      <Card padding="none" className="mx-auto max-w-xl overflow-hidden">
        <div className="flex items-center justify-center bg-surface-brand px-6 pt-6">
          <Illustration name="video" className="h-32 sm:h-40" />
        </div>
        <div className="flex flex-col gap-5 p-5 sm:p-8">
          <div>
            <p className="text-eyebrow text-brand-700">Video consultation</p>
            <h1 className="text-h2 mt-1">{over ? "This consultation has ended" : dropped ? "Rejoin your consultation" : "Ready to join?"}</h1>
            <p className="mt-2 text-slate-600">
              {session?.role === "doctor"
                ? "Your patient joins the same private room from their dashboard."
                : "Your doctor joins the same private room from their dashboard."}
            </p>
          </div>

          {session && <AppointmentSummary id={id} role={session.role} />}

          <div>
            <h2 className="text-h4">Before you join</h2>
            <ul className="mt-3 space-y-2.5">
              {CHECKS.map(({ Icon, text }) => (
                <li key={text} className="flex items-start gap-3 text-sm text-slate-600">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-card-sm bg-brand-50 text-brand-700">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 pt-1.5">{text}</span>
                </li>
              ))}
            </ul>
          </div>

          {error && (
            <Alert
              tone="error"
              title="Couldn't join the call"
              action={
                <Button size="sm" variant="secondary" onClick={start} loading={joining}>
                  Try again
                </Button>
              }
            >
              {error}
            </Alert>
          )}
          {!error && dropped && <Alert tone={over ? "info" : "warning"}>{dropped.text}</Alert>}

          <div className="flex flex-col gap-3 sm:flex-row">
            {!over && (
              <Button size="lg" variant="accent" onClick={start} loading={joining} icon={<Video aria-hidden />} data-testid="join-call">
                {joining ? "Connecting…" : dropped ? "Rejoin consultation" : "Join consultation"}
              </Button>
            )}
            <ButtonLink href={home} variant={over ? "primary" : "secondary"} size="lg">
              {over ? "Back to dashboard" : "Back"}
            </ButtonLink>
          </div>
        </div>
      </Card>
    </Container>
  );
}

export default function CallPage() {
  return (
    <RequireRole>
      <Suspense fallback={<PageLoading />}>
        <Call />
      </Suspense>
    </RequireRole>
  );
}
