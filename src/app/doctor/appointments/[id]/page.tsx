"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { FileText } from "lucide-react";
import { Suspense, useEffect, useState } from "react";

import { DecisionSupportPanel } from "@/components/cds/decision-support-panel";
import { RedFlagStrip } from "@/components/cds/red-flag-strip";
import type { SourceTarget } from "@/components/cds/source-links";
import { ClinicalContextPanel } from "@/components/clinical/clinical-context-panel";
import { ConsultationForm } from "@/components/health/consultation-form";
import { DoctorLabResults } from "@/components/health/doctor-lab-results";
import { ScribeNotesPanel } from "@/components/scribe-notes";
import { PrescriptionEditor } from "@/components/prescription/prescription-editor";
import { FileViewer, callFileUrls, doctorFileUrls, ownPrescriptionUrls } from "@/components/health/file-viewer";
import type { FileUrls } from "@/components/health/file-viewer";
import { ConsultationCard, DocumentGroups, QuickGlance, Timeline } from "@/components/health/history-views";
import { RequireRole } from "@/components/require-role";
import { StatusBadge } from "@/components/status-badge";
import { Alert, Button, Card, Container, EmptyState, ErrorState, PageHeader, PageLoading, SectionHeading, TabPanel, Tabs, cx, focusRing } from "@/components/ui";
import { ApiError, api, messageOf } from "@/lib/api";
import { useDecisionSupport } from "@/lib/decision-support";
import { clinicToday, formatDate, formatTime, hasStarted } from "@/lib/format";
import { documentTitle, formatSize } from "@/lib/health";
import { TYPE_LABELS } from "@/lib/follow-ups";
import { useLiveRefresh } from "@/lib/use-live-refresh";
import type { CallDocument, Consultation, DoctorPatientHistory, MedicalDocument, OwnConsultation } from "@/lib/types";
import { useNow } from "@/lib/use-now";

type Tab = "clinical" | "alerts" | "timeline" | "documents" | "consultation";

function age(dob: string | null, nowMs: number | null): string | null {
  if (!dob || nowMs === null) return null;
  const now = new Date(nowMs);
  const [y, m, d] = dob.split("-").map(Number);
  let years = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) years--;
  return `${years} years`;
}

function PatientView({ appointmentId }: { appointmentId: number }) {
  const now = useNow();
  // ?tab=prescription (from the video call), or ?tab=consultation (a follow-up's "your record
  // from then" link): open on the prescription. ?tab=alerts: the clinical alerts;
  // ?tab=timeline&focus=entry:12: a record in the history.
  const params = useSearchParams();
  const requestedTab = params.get("tab");
  const [tab, setTab] = useState<Tab>(
    requestedTab === "consultation" || requestedTab === "prescription"
      ? "consultation"
      : requestedTab === "timeline" || requestedTab === "documents" || requestedTab === "alerts"
        ? requestedTab
        : "clinical",
  );
  // The record a decision-support alert's "View" points at (the timeline scrolls to it).
  const [focus, setFocus] = useState<string | null>(params.get("focus"));
  const [history, setHistory] = useState<{ data?: DoctorPatientHistory; closed?: string; error?: string } | null>(null);
  const [own, setOwn] = useState<OwnConsultation | null>(null);
  const [past, setPast] = useState<OwnConsultation[] | null>(null);
  const [viewing, setViewing] = useState<{ document: MedicalDocument; urls: FileUrls; fileId?: number } | null>(null);
  const [version, setVersion] = useState(0);
  // Documents shared in this appointment's video call (open for good, whatever the history access).
  const [callDocs, setCallDocs] = useState<CallDocument[]>([]);
  // Side requests (own record, call documents) that failed: shown, not swallowed.
  const [sideError, setSideError] = useState<string | null>(null);
  // The patient updating their history before the visit (a notification) shows up here.
  const liveTick = useLiveRefresh(120_000);
  // Decision support from the whole shared record: the red-flag strip and the Clinical alerts tab.
  const decisionSupport = useDecisionSupport(appointmentId, !!history?.data);

  useEffect(() => {
    let cancelled = false;
    api<DoctorPatientHistory>(`/doctors/me/appointments/${appointmentId}/history`)
      .then((data) => !cancelled && setHistory({ data }))
      .catch((e) => {
        if (cancelled) return;
        // 403: the appointment is theirs, but access isn't open (pending, revoked,
        // cancelled or the follow-up ended) — the server says which.
        setHistory((prev) =>
          prev?.data && !(e instanceof ApiError && e.status === 403)
            ? prev
            : e instanceof ApiError && e.status === 403
              ? { closed: e.message }
              : { error: messageOf(e) },
        );
      });
    return () => {
      cancelled = true;
    };
  }, [appointmentId, version, liveTick]);

  // Their own record for this appointment — and, if access has closed, their earlier ones
  // with this patient (a doctor always keeps their own consultation records).
  useEffect(() => {
    let cancelled = false;
    api<OwnConsultation>(`/doctors/me/appointments/${appointmentId}/consultation`)
      .then((data) => {
        if (cancelled) return;
        setOwn(data);
        return api<OwnConsultation[]>(`/doctors/me/patients/${data.patient.id}/consultations`).then(
          (list) => !cancelled && setPast(list),
        );
      })
      .catch((e) => !cancelled && setSideError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [appointmentId, version]);

  useEffect(() => {
    let cancelled = false;
    api<CallDocument[]>(`/appointments/${appointmentId}/call-documents`)
      .then((list) => !cancelled && setCallDocs(list))
      .catch((e) => !cancelled && setSideError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [appointmentId, liveTick]);

  if (!history || (!own && !history.error && !history.closed && !history.data)) return <PageLoading />;
  if (history.error) {
    return (
      <Container className="py-8 lg:py-10">
        <PageHeader title="Patient history" back={{ href: "/doctor", label: "Dashboard" }} />
        <ErrorState className="mt-6" message={history.error} onRetry={() => setVersion((v) => v + 1)} />
      </Container>
    );
  }

  const data = history.data;
  const appointment = data?.appointment ?? own?.appointment;
  const patientName = data?.patient.full_name ?? own?.patient.full_name ?? "Patient";
  const started =
    appointment && now !== null ? hasStarted({ date: appointment.date, start_time: appointment.start_time }, now) : false;
  const canWrite =
    !!data && !!appointment && (appointment.status === "confirmed" || appointment.status === "completed") && started;
  const openDoc = (document: MedicalDocument, fileId?: number) =>
    setViewing({
      document,
      fileId,
      urls: data ? doctorFileUrls(appointmentId, document.id) : ownPrescriptionUrls(document.consultation_id ?? 0),
    });
  const openSource = (target: SourceTarget) => {
    setFocus(`${target.type}:${target.id}`);
    setTab("timeline");
  };
  const ds = decisionSupport.data;
  const saved = (c: Consultation) => {
    setOwn((o) => o && { ...o, consultation: c });
    setVersion((v) => v + 1);
  };

  return (
    <Container className="py-8 lg:py-10">
      <PageHeader
        back={{ href: "/doctor", label: "Dashboard" }}
        eyebrow="Patient"
        title={patientName}
        subtitle={
          <>
            {[data && age(data.patient.date_of_birth, now), data?.patient.gender].filter(Boolean).join(" · ")}
            {data && (data.patient.date_of_birth || data.patient.gender) ? " · " : ""}
            {appointment && `Appointment ${formatDate(appointment.date)} at ${formatTime(appointment.start_time)}`}
            {(data?.patient.booked_by ?? own?.patient.booked_by) && (
              <span className="mt-1 block text-sm">
                Booked by {data?.patient.booked_by ?? own?.patient.booked_by} — they manage this patient&apos;s account and join
                the call.
              </span>
            )}
          </>
        }
        actions={appointment && <StatusBadge status={appointment.status} size="md" />}
      />

      {sideError && (
        <div className="mt-6">
          <Alert
            tone="error"
            action={
              <Button variant="secondary" size="sm" onClick={() => setVersion((v) => v + 1)}>
                Try again
              </Button>
            }
          >
            Some of this page couldn&apos;t be loaded: {sideError}
          </Alert>
        </div>
      )}

      {own?.follow_up_of && (
        <div className="mt-6">
          <Alert tone="info">
            <span className="font-semibold">Follow-up of the {formatDate(own.follow_up_of.original_visit_date)} visit</span> ·{" "}
            {TYPE_LABELS[own.follow_up_of.consultation_type]} · {own.follow_up_of.fee_label}
            {!own.follow_up_of.in_window && " · booked outside the recommended window"}
            <br />
            Reason: {own.follow_up_of.reason}.{" "}
            <Link
              href={`/doctor/appointments/${own.follow_up_of.original_appointment_id}?tab=consultation`}
              className="font-semibold underline"
            >
              Your consultation record from then
            </Link>
          </Alert>
        </div>
      )}

      {callDocs.length > 0 && (
        <section className="mt-6" aria-labelledby="call-docs-title">
          <h2 id="call-docs-title" className="mb-3 text-h3">
            Shared in the video call ({callDocs.length})
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {callDocs.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setViewing({ document: s.document, urls: callFileUrls(appointmentId, s.id) })}
                  className={cx(
                    "flex min-h-11 w-full items-center gap-3 rounded-card-sm border border-line bg-surface px-4 py-3 text-left shadow-card transition-colors duration-150 hover:border-brand-300 hover:bg-brand-50",
                    focusRing,
                  )}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-card-sm bg-brand-50 text-brand-700" aria-hidden>
                    <FileText className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{documentTitle(s.document)}</span>
                    <span className="block truncate text-sm text-slate-600">
                      {s.shared_by === "doctor" ? "Shared by you" : `Shared by ${s.shared_by_name ?? "the patient"}`} ·{" "}
                      {formatSize(s.document.files.reduce((n, f) => n + f.size_bytes, 0))}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {history.closed && (
        <div className="mt-6 space-y-6">
          <Alert tone="info">{history.closed}</Alert>
          {/* The consultation's own alerts (and the prescription checks) work without the history. */}
          <section aria-labelledby="clinical-title">
            <h2 id="clinical-title" className="mb-3 text-h3">
              Clinical context
            </h2>
            <ClinicalContextPanel appointmentId={appointmentId} />
          </section>
          {/* The prescription doesn't depend on the patient sharing their history. */}
          <section aria-labelledby="rx-title">
            <h2 id="rx-title" className="mb-3 text-h3">
              Prescription
            </h2>
            <PrescriptionEditor appointmentId={appointmentId} legacyFallback={null} />
          </section>
          {past && past.length > 0 && (
            <section>
              <SectionHeading title={`Your consultation records with ${patientName}`} className="mb-3" />
              <div className="grid gap-3">
                {past.map((p) =>
                  p.consultation ? (
                    <ConsultationCard
                      key={p.consultation.id}
                      consultation={p.consultation}
                      onOpenDocument={(d, fileId) =>
                        setViewing({ document: d, fileId, urls: ownPrescriptionUrls(p.consultation!.id) })
                      }
                    />
                  ) : null,
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {data && (
        <div className="mt-6 space-y-6">
          <p className="text-sm text-slate-600">
            Shared by the patient for this appointment, available until {formatDate(data.access_ends_on)}. Items they keep private
            aren&apos;t shown. Your views are recorded for the patient.
          </p>
          <RedFlagStrip ds={ds} onOpen={() => setTab("alerts")} />
          <QuickGlance history={data} />

          <Tabs<Tab>
            label="Patient history"
            idBase="patient-history"
            items={[
              { key: "clinical", label: "Clinical context" },
              { key: "alerts", label: "Clinical alerts", count: ds?.available ? ds.counts.critical + ds.counts.warning : null },
              { key: "timeline", label: "History timeline" },
              { key: "documents", label: "Documents", count: data.documents.length },
              { key: "consultation", label: "Prescription" },
            ]}
            value={tab}
            onChange={(t) => {
              setFocus(null);
              setTab(t);
            }}
          />

          {tab === "clinical" && (
            <TabPanel idBase="patient-history" value="clinical">
              <ClinicalContextPanel appointmentId={appointmentId} />
            </TabPanel>
          )}
          {tab === "alerts" && (
            <TabPanel idBase="patient-history" value="alerts">
              <DecisionSupportPanel
                appointmentId={appointmentId}
                ds={ds}
                error={decisionSupport.error}
                onReload={decisionSupport.reload}
                onOpenSource={openSource}
              />
            </TabPanel>
          )}
          {tab === "timeline" && (
            <TabPanel idBase="patient-history" value="timeline">
              <Timeline history={data} onOpenDocument={(d) => openDoc(d)} focusKey={focus} />
            </TabPanel>
          )}
          {tab === "documents" && (
            <TabPanel idBase="patient-history" value="documents">
              <DocumentGroups
                documents={data.documents}
                onOpen={openDoc}
                empty={
                  <EmptyState title="The patient hasn't shared any documents" illustration="records" compact>
                    Anything they share for this appointment shows up here.
                  </EmptyState>
                }
              />
            </TabPanel>
          )}
          {tab === "consultation" && (
            <TabPanel idBase="patient-history" value="consultation" className="space-y-6">
              {/* Allergy, interaction and duplicate checks on the draft, as it's written. */}
              <ClinicalContextPanel appointmentId={appointmentId} focus="medicines" />
              <ScribeNotesPanel appointmentId={appointmentId} />
              <PrescriptionEditor
              appointmentId={appointmentId}
              legacyFallback={
                // A record written before prescriptions existed keeps its own form.
                canWrite ? (
                  <ConsultationForm
                    appointmentId={appointmentId}
                    visitDate={appointment?.date ?? clinicToday()}
                    existing={own?.consultation ?? null}
                    onSaved={saved}
                  />
                ) : own?.consultation ? (
                  <ConsultationCard consultation={own.consultation} onOpenDocument={openDoc} />
                ) : (
                  <Card>
                    <p className="text-slate-600">You can write the consultation record once the appointment has started.</p>
                  </Card>
                )
              }
              />
              <DoctorLabResults
                appointmentId={appointmentId}
                visitDate={appointment?.date ?? clinicToday()}
                canWrite={canWrite && clinicToday() <= data.access_ends_on}
                onChanged={() => setVersion((v) => v + 1)}
              />
            </TabPanel>
          )}
        </div>
      )}

      {viewing && (
        <FileViewer
          document={viewing.document}
          startFileId={viewing.fileId}
          urls={viewing.urls}
          onClose={() => setViewing(null)}
        />
      )}
    </Container>
  );
}

function ByAppointment() {
  const { id } = useParams<{ id: string }>();
  // Keyed by the appointment, so following a link to another one starts afresh.
  return <PatientView key={id} appointmentId={Number(id)} />;
}

export default function DoctorPatientPage() {
  return (
    <RequireRole role="doctor">
      <Suspense fallback={<PageLoading />}>
        <ByAppointment />
      </Suspense>
    </RequireRole>
  );
}
