"use client";

import { useSearchParams } from "next/navigation";
import { ChevronDown, FileDown, Pill, Stethoscope } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import type { ReactNode } from "react";

import { RxSummary } from "@/components/prescription/issued-view";
import { PdfViewer } from "@/components/prescription/pdf-viewer";
import { RequireRole } from "@/components/require-role";
import {
  Alert,
  Badge,
  BlockLoading,
  Button,
  ButtonLink,
  Card,
  Container,
  EmptyState,
  ErrorState,
  PageHeader,
  PageLoading,
  SkeletonList,
  cx,
} from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useLiveRefresh } from "@/lib/use-live-refresh";
import { PersonSwitcher, firstName, useFamily, usePerson, whose, withPerson } from "@/lib/family";
import type { PatientAppointment, PatientProfile, Prescription, PrescriptionSummary } from "@/lib/types";

function PrescriptionCard({ rx, onView }: { rx: PrescriptionSummary; onView: () => void }) {
  const [details, setDetails] = useState<Prescription | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setError(null);
    try {
      setDetails(await api<Prescription>(`/prescriptions/${rx.id}`));
    } catch (e) {
      setError(messageOf(e));
    }
  }

  async function toggle() {
    setOpen((o) => !o);
    if (!details) await load();
  }

  return (
    <Card as="article">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-card-sm bg-brand-50 text-brand-700" aria-hidden>
            <Pill className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="break-words text-lg font-semibold text-ink">{rx.doctor_name ?? "Your doctor"}</p>
            <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-slate-600">
              {rx.doctor_specialty && (
                <span className="inline-flex items-center gap-1">
                  <Stethoscope className="size-3.5" aria-hidden />
                  {rx.doctor_specialty}
                </span>
              )}
              {rx.doctor_specialty && <span aria-hidden>·</span>}
              <span>Visit {formatDate(rx.visit_date)}</span>
            </p>
            <p className="mt-1 break-words text-sm text-slate-700">
              {rx.diagnoses.join(", ")}
              {rx.diagnoses.length > 0 && " · "}
              {rx.medicine_count} medicine{rx.medicine_count === 1 ? "" : "s"}
              {rx.test_count > 0 && ` · ${rx.test_count} test${rx.test_count === 1 ? "" : "s"}`}
            </p>
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono">{rx.number}</span>
              {rx.is_correction && <Badge tone="info">Corrected version</Badge>}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col">
          <Button onClick={onView} icon={<FileDown aria-hidden />}>
            View / download PDF
          </Button>
          <Button
            variant="secondary"
            onClick={() => void toggle()}
            aria-expanded={open}
            trailingIcon={<ChevronDown className={cx("transition-transform duration-150", open && "rotate-180")} aria-hidden />}
          >
            {open ? "Hide details" : "Details"}
          </Button>
        </div>
      </div>
      {open && (
        <div className="mt-4 border-t border-line pt-4">
          {error ? (
            <Alert
              tone="error"
              action={
                <Button size="sm" variant="secondary" onClick={() => void load()}>
                  Try again
                </Button>
              }
            >
              {error}
            </Alert>
          ) : details ? (
            <RxSummary content={details.content} />
          ) : (
            <BlockLoading label="Loading prescription…" lines={4} />
          )}
        </div>
      )}
    </Card>
  );
}

function Prescriptions() {
  // ?appointment=<id>: opened from a notification or an appointment — show that one's PDF
  // (switching to the family member it's for, when it's someone else's).
  const params = useSearchParams();
  const wanted = Number(params.get("appointment")) || null;
  const { family, error: familyError, reload } = useFamily();
  const { person, personId, setPerson } = usePerson(family);
  const [resolved, setResolved] = useState(!wanted || params.has("person"));
  useEffect(() => {
    if (resolved || !family) return;
    let cancelled = false;
    api<PatientAppointment[]>("/appointments/me")
      .then((all) => {
        if (cancelled) return;
        const owner = all.find((a) => a.id === wanted)?.patient;
        if (owner && !owner.is_account_holder) setPerson(owner.id);
        setResolved(true);
      })
      .catch(() => !cancelled && setResolved(true));
    return () => {
      cancelled = true;
    };
  }, [resolved, family, wanted, setPerson]);
  return familyError && !family ? (
    <Container className="py-16">
      <ErrorState title="Prescriptions couldn't be opened" message={familyError} onRetry={reload} />
    </Container>
  ) : person && resolved ? (
    <PersonPrescriptions
      key={person.id}
      wanted={wanted}
      person={person}
      personId={personId}
      switcher={<PersonSwitcher family={family} person={person} onChange={setPerson} label="Whose prescriptions" />}
    />
  ) : (
    <PageLoading />
  );
}

function PersonPrescriptions({
  wanted,
  person,
  personId,
  switcher,
}: {
  wanted: number | null;
  person: PatientProfile;
  personId: number | null;
  switcher: ReactNode;
}) {
  const [list, setList] = useState<PrescriptionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [viewing, setViewing] = useState<PrescriptionSummary | null>(null);
  const [openedWanted, setOpenedWanted] = useState(false);
  const liveTick = useLiveRefresh(120_000);

  useEffect(() => {
    let cancelled = false;
    api<PrescriptionSummary[]>(withPerson("/prescriptions/mine", personId))
      .then((data) => {
        if (cancelled) return;
        setList(data);
        setError(null);
      })
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [liveTick, personId, version]);

  const target = wanted && list && !openedWanted ? list.find((r) => r.appointment_id === wanted) : undefined;
  useEffect(() => {
    if (target) {
      // Opening the prescription the link pointed to, once.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setViewing(target);
      setOpenedWanted(true);
    }
  }, [target]);

  const retry = () => {
    setError(null);
    setVersion((v) => v + 1);
  };
  const title = person.is_account_holder ? "Prescriptions" : `${firstName(person.full_name)}'s prescriptions`;

  return (
    <Container className="py-8 lg:py-10">
      <PageHeader
        title={title}
        subtitle={`Prescriptions ${person.is_account_holder ? "your" : `${firstName(person.full_name)}'s`} doctors have issued. Show them at a pharmacy or lab — on your phone or printed.`}
      />
      {switcher}
      <div className="mt-6 space-y-4">
        {error && !list && <ErrorState title="Prescriptions couldn't be loaded" message={error} onRetry={retry} />}
        {!list && !error && <SkeletonList count={3} />}
        {list && wanted && list.length > 0 && !list.some((r) => r.appointment_id === wanted) && (
          <Alert tone="info">That appointment has no current prescription (it may have been cancelled).</Alert>
        )}
        {list && list.length === 0 && (
          <EmptyState
            title="No prescriptions yet"
            illustration="prescription"
            action={
              <ButtonLink href={withPerson("/patient/history", personId)} variant="secondary">
                Open {whose(person)} health record
              </ButtonLink>
            }
          >
            When a doctor issues a prescription after {whose(person)} consultation, it appears here and in {whose(person)} health
            record.
          </EmptyState>
        )}
        {list && list.length > 0 && list.map((rx) => <PrescriptionCard key={rx.id} rx={rx} onView={() => setViewing(rx)} />)}
      </div>
      {viewing && (
        <PdfViewer
          prescriptionId={viewing.id}
          number={viewing.number}
          title={`Prescription from ${viewing.doctor_name ?? "your doctor"} · ${formatDate(viewing.visit_date)}`}
          onClose={() => setViewing(null)}
        />
      )}
    </Container>
  );
}

export default function PatientPrescriptionsPage() {
  return (
    <RequireRole role="patient">
      <Suspense fallback={<PageLoading />}>
        <Prescriptions />
      </Suspense>
    </RequireRole>
  );
}
