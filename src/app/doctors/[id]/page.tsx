"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Briefcase, Building2, Info, Languages, MapPin, Phone, UserRound } from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { DoctorPhoto, NextAvailableLine, VerifiedBadge } from "@/components/doctor-card";
import { DoctorReviews } from "@/components/doctor-reviews";
import { PointsMap } from "@/components/map";
import { RatingBadge } from "@/components/rating";
import { ShareChooser } from "@/components/health/share-chooser";
import { TypeBadge } from "@/components/status-badge";
import {
  Alert,
  BackLink,
  Badge,
  BlockLoading,
  Button,
  ButtonLink,
  Card,
  Chip,
  Container,
  EmptyState,
  ErrorState,
  Field,
  PageLoading,
  Radio,
  ScrollRow,
  SectionHeading,
  Select,
  SelectableCard,
  Stepper,
  Textarea,
  cx,
  focusRing,
} from "@/components/ui";
import { ApiError, api, messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { METHOD_LABELS, useDiscovery, VISIT_LABELS } from "@/lib/discovery";
import { RELATION_LABELS, useFamily, whose, withPerson } from "@/lib/family";
import { addDays, clinicToday, formatDate, formatDayShort, formatFee, formatTime, doctorName } from "@/lib/format";
import { useLiveRefresh } from "@/lib/use-live-refresh";
import type {
  Appointment,
  DoctorPublic,
  MedicalHistory,
  PaymentMethod,
  PracticeOption,
  Relation,
  ShareItemType,
  Slot,
} from "@/lib/types";

const DAYS_SHOWN = 14;
const STEPS = ["Visit type", "Date & time", "Details", "Confirm"];

function optionKey(o: PracticeOption) {
  return `${o.practice_id}:${o.type}`;
}

function optionLabel(o: PracticeOption) {
  return o.type === "clinic" ? `In-clinic · ${o.facility?.name ?? "Clinic"}` : VISIT_LABELS[o.type];
}

/** A labelled block inside the booking form (replaces the old "2.", "3." prefixes). */
function Step({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm font-semibold text-ink">{title}</p>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-card-sm bg-brand-50 text-brand-700 [&_svg]:size-4.5" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs text-slate-500">{label}</p>
        <p className="break-words text-sm font-semibold text-ink">{value}</p>
      </div>
    </div>
  );
}

function DoctorProfile() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const { status, session, displayName, profileLoaded, needsVerification } = useAuth();
  const ref = useDiscovery();

  const [doctor, setDoctor] = useState<{ id: string; data?: DoctorPublic; error?: string } | null>(null);
  const [doctorAttempt, setDoctorAttempt] = useState(0);
  const [slots, setSlots] = useState<{ id: string; data: Slot[] } | null>(null);
  // A failed fetch is remembered (and shown) instead of being mistaken for "no open times".
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [slotsVersion, setSlotsVersion] = useState(0);
  const [chosenOption, setChosenOption] = useState<string | null>(null);
  const [chosenDate, setChosenDate] = useState<string | null>(null);
  const [chosenSlot, setChosenSlot] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [confirming, setConfirming] = useState(false);
  // The sharing step: the patient's history (loaded when they review the booking) and what
  // they unticked for this doctor.
  const [myHistory, setMyHistory] = useState<MedicalHistory | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [bookError, setBookError] = useState<string | null>(null);
  // Who it's for: the account holder (null) or one of their family members. Any account with
  // the patient role books (a doctor books care for themselves the same way).
  const canBook = Boolean(session?.roles.includes("patient")) && !needsVerification;
  const { family } = useFamily(canBook);
  const [forId, setForId] = useState<number | null>(null);
  const forPerson = family?.people.find((p) => p.id === forId) ?? family?.people[0] ?? null;
  const forPersonId = forPerson && !forPerson.is_account_holder ? forPerson.id : null;
  // Refetch open times every 15s (and on returning to the tab), so times other patients
  // book disappear without a reload.
  const liveTick = useLiveRefresh(15_000);

  useEffect(() => {
    let cancelled = false;
    api<DoctorPublic>(`/doctors/${id}`, { auth: false })
      .then((data) => !cancelled && setDoctor({ id, data }))
      .catch(
        (e) =>
          !cancelled &&
          setDoctor({ id, error: e instanceof ApiError && e.status === 404 ? "This doctor could not be found." : messageOf(e) }),
      );
    return () => {
      cancelled = true;
    };
  }, [id, doctorAttempt]);

  useEffect(() => {
    let cancelled = false;
    const from = clinicToday();
    const to = addDays(from, DAYS_SHOWN - 1);
    api<Slot[]>(`/doctors/${id}/available-slots?from=${from}&to=${to}`, { auth: false })
      .then((data) => {
        if (cancelled) return;
        setSlots({ id, data });
        setSlotsError(null);
      })
      // A failed background refresh keeps the times already on screen; the error is shown
      // alongside them (or instead of the skeleton when nothing has loaded yet).
      .catch((e) => !cancelled && setSlotsError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [id, slotsVersion, liveTick]);

  const currentDoctor = doctor?.id === id ? doctor : null;
  const d = currentDoctor?.data;
  const options = useMemo(() => d?.options ?? [], [d]);
  // The phone booking bar sits at the very bottom, so the floating layers (assistant button,
  // call dock, toast) move up above it while it's shown (same hook as the dashboard tab bar).
  const hasBar = options.length > 0;
  useEffect(() => {
    if (!hasBar) return;
    document.documentElement.classList.add("has-bottom-nav");
    return () => document.documentElement.classList.remove("has-bottom-nav");
  }, [hasBar]);
  const wanted = `${search.get("practice")}:${search.get("type")}`;
  const option = options.find((o) => optionKey(o) === chosenOption) ?? options.find((o) => optionKey(o) === wanted) ?? options[0] ?? null;
  const optionChosen = options.length === 1 || chosenOption !== null || options.some((o) => optionKey(o) === wanted);

  const currentSlots = useMemo(() => {
    const all = slots?.id === id ? slots.data : null;
    return all && option ? all.filter((s) => s.practice_id === option.practice_id) : all;
  }, [slots, id, option]);

  const slotsByDate = useMemo(() => {
    const grouped = new Map<string, Slot[]>();
    for (const slot of currentSlots ?? []) grouped.set(slot.date, [...(grouped.get(slot.date) ?? []), slot]);
    return grouped;
  }, [currentSlots]);

  // The chosen time counts only while it's still open: if a refresh shows someone else
  // booked it, the selection is dropped and the patient is told.
  const selectedSlot = chosenSlot !== null && currentSlots?.some((s) => s.id === chosenSlot) ? chosenSlot : null;
  const selectionTaken = chosenSlot !== null && currentSlots !== null && selectedSlot === null;
  const dates = [...slotsByDate.keys()];
  const activeDate = chosenDate && slotsByDate.has(chosenDate) ? chosenDate : (dates[0] ?? null);
  // Every day of the window, so days without times are shown muted rather than missing.
  const allDays = useMemo(() => {
    const from = clinicToday();
    return Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(from, i));
  }, []);

  const onlineMethods = ref?.payments.online_methods ?? [];
  const online = option && option.type !== "clinic";
  const payWith: PaymentMethod | null = online ? (method && onlineMethods.some((m) => m.method === method) ? method : onlineMethods[0]?.method ?? null) : "cash_at_clinic";

  const clinicPoints = useMemo(
    () =>
      options
        .filter((o) => o.type === "clinic" && o.facility?.latitude != null && o.facility?.longitude != null)
        .map((o) => ({ lat: o.facility!.latitude!, lng: o.facility!.longitude!, label: o.facility!.name, sub: [o.facility!.address, o.facility!.city].filter(Boolean).join(", ") })),
    [options],
  );

  if (!currentDoctor) return <PageLoading />;
  if (currentDoctor.error || !d) {
    return (
      <Container className="py-16">
        <ErrorState
          title="This profile couldn't be opened"
          message={currentDoctor.error}
          onRetry={() => {
            setDoctor(null);
            setDoctorAttempt((n) => n + 1);
          }}
        />
        <div className="mt-6 text-center">
          <ButtonLink href="/doctors" variant="secondary">Back to doctors</ButtonLink>
        </div>
      </Container>
    );
  }

  const name = doctorName(d) || "Doctor (profile incomplete)";
  const fee = option ? formatFee(option.fee) : formatFee(d.consultation_fee);
  const needsName = canBook && session?.role === "patient" && profileLoaded && !displayName;
  const slotToBook = selectedSlot !== null ? currentSlots?.find((s) => s.id === selectedSlot) : undefined;
  const clinics = options.filter((o) => o.type === "clinic");
  const priceList = options.map((o) => ({ key: optionKey(o), label: optionLabel(o), fee: formatFee(o.fee) }));
  const hasExpertise = Boolean(d.expertise?.length || d.conditions_treated?.length || d.treatments_offered?.length);
  const sections = [
    d.bio ? { id: "about", label: "About" } : null,
    hasExpertise ? { id: "expertise", label: "Expertise" } : null,
    clinics.length > 0 ? { id: "clinics", label: "Clinics" } : null,
    { id: "reviews", label: "Reviews" },
  ].filter((s): s is { id: string; label: string } => s !== null);
  const step = confirming ? 3 : selectedSlot !== null ? 2 : optionChosen ? 1 : 0;

  // The button only opens the summary; nothing is booked until it's confirmed there.
  function review(e: FormEvent) {
    e.preventDefault();
    if (selectedSlot === null) return;
    setBookError(null);
    setConfirming(true);
    if (!myHistory) {
      api<MedicalHistory>(withPerson("/patients/me/history", forPersonId))
        .then(setMyHistory)
        .catch((err) => setHistoryError(messageOf(err)));
    }
  }

  async function book() {
    if (!slotToBook || !option) return;
    try {
      const share_exclusions = [...excluded].map((key) => {
        const [type, itemId] = key.split(":");
        return { type: type as ShareItemType, id: Number(itemId) };
      });
      const appt = await api<Appointment>("/appointments", {
        method: "POST",
        body: {
          slot_id: slotToBook.id, patient_id: forPersonId, notes: notes.trim() || null, share_exclusions,
          consultation_type: option.type, payment_method: option.fee && Number(option.fee) > 0 ? payWith : null,
        },
      });
      router.push(`/patient?booked=${appt.id}`);
    } catch (err) {
      setConfirming(false);
      setBookError(messageOf(err));
      setChosenSlot(null);
      setSlotsVersion((v) => v + 1); // the slot may have just been taken — refresh the list
    }
  }

  function retrySlots() {
    setSlotsError(null);
    setSlotsVersion((v) => v + 1);
  }

  const chipBase = cx(
    "inline-flex min-h-11 items-center justify-center rounded-field border text-sm font-medium transition-colors duration-150",
    focusRing,
  );

  return (
    <Container className="py-8 pb-28 lg:py-10">
      <BackLink href="/doctors">All doctors</BackLink>

      {/* grid-cols-1 / min-w-0: on phones the column is the screen's width, so the row of days
          scrolls inside its box instead of widening the page. */}
      <div className="mt-4 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-6">
          {/* Header */}
          <section className="min-w-0" aria-labelledby="doctor-name">
            <Card className="min-w-0">
              <div className="flex flex-col gap-5 sm:flex-row">
                <DoctorPhoto doctor={d} size="xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <h1 id="doctor-name" className="text-h2 min-w-0 break-words">{name}</h1>
                    {d.pmdc_verified && <VerifiedBadge />}
                  </div>
                  {d.specialty && (
                    <p className="text-body-lg mt-1 break-words font-medium text-brand-700">
                      {d.specialty}
                      {d.sub_specialty && <span className="font-normal text-slate-600"> · {d.sub_specialty}</span>}
                    </p>
                  )}
                  {d.qualifications && <p className="mt-1 break-words text-slate-600">{d.qualifications}</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="whitespace-nowrap">
                      <RatingBadge average={d.rating_average} count={d.review_count} />
                    </span>
                    {(d.consultation_types ?? []).map((t) => <TypeBadge key={t} type={t} />)}
                  </div>
                  <NextAvailableLine doctor={d} className="mt-3" />
                </div>
              </div>
              <div className="mt-6 grid gap-4 border-t border-line pt-6 sm:grid-cols-3">
                <Stat icon={<Briefcase aria-hidden />} label="Experience" value={d.experience_years !== null ? `${d.experience_years} years` : "—"} />
                <Stat icon={<Languages aria-hidden />} label="Languages" value={d.languages?.length ? d.languages.join(", ") : "—"} />
                <Stat icon={<UserRound aria-hidden />} label="Gender" value={d.gender ? d.gender.charAt(0).toUpperCase() + d.gender.slice(1) : "—"} />
              </div>
              <div className="mt-5 rounded-card-sm bg-surface-tint p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Consultation fees</p>
                <dl className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {priceList.length === 0 && (
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-sm text-slate-600">Consultation</dt>
                      <dd className="font-semibold text-ink">{formatFee(d.consultation_fee) ?? "—"}</dd>
                    </div>
                  )}
                  {priceList.map((p) => (
                    <div key={p.key} className="flex items-baseline justify-between gap-3">
                      <dt className="min-w-0 break-words text-sm text-slate-600">{p.label}</dt>
                      <dd className="shrink-0 font-semibold text-ink">{p.fee ?? "—"}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </Card>
          </section>

          {/* In-page section nav (desktop) */}
          <nav aria-label="Profile sections" className="sticky top-(--header-h) z-(--z-sticky) hidden lg:block">
            <div className="scroll-row gap-1 rounded-card border border-line bg-surface/95 p-1.5 shadow-card backdrop-blur">
              {sections.map((s) => (
                <a key={s.id} href={`#${s.id}`} className={cx("inline-flex min-h-10 items-center rounded-field px-3.5 text-sm font-semibold text-slate-700 hover:bg-brand-50 hover:text-brand-800", focusRing)}>
                  {s.label}
                </a>
              ))}
            </div>
          </nav>

          {d.bio && (
            <section id="about" className="scroll-mt-24" aria-labelledby="about-title">
              <Card>
                <h2 id="about-title" className="text-h3">About</h2>
                <p className="mt-3 whitespace-pre-line break-words text-slate-600">{d.bio}</p>
              </Card>
            </section>
          )}

          {hasExpertise && (
            <section id="expertise" className="scroll-mt-24" aria-labelledby="expertise-title">
              <Card>
                <h2 id="expertise-title" className="text-h3">Expertise</h2>
                <div className="mt-4 grid gap-5">
                  {d.expertise && d.expertise.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-ink">Areas of expertise</h3>
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {d.expertise.map((x) => (
                          <li key={x}><Badge tone="brand" size="md">{x}</Badge></li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {d.conditions_treated && d.conditions_treated.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-ink">Conditions treated</h3>
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {d.conditions_treated.map((c) => (
                          <li key={c.slug}><Chip href={`/doctors?condition=${c.slug}`}>{c.name}</Chip></li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {d.treatments_offered && d.treatments_offered.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-ink">Treatments &amp; procedures</h3>
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {d.treatments_offered.map((t) => (
                          <li key={t.slug}><Chip href={`/doctors?treatment=${t.slug}`}>{t.name}</Chip></li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </Card>
            </section>
          )}

          {clinics.length > 0 && (
            <section id="clinics" className="scroll-mt-24" aria-labelledby="clinics-title">
              <Card>
                <SectionHeading title={<span id="clinics-title">Clinics &amp; hospitals</span>} />
                <ul className="mt-4 divide-y divide-line">
                  {clinics.map((o) => (
                    <li key={o.practice_id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-card-sm bg-brand-50 text-brand-700" aria-hidden>
                        <Building2 className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                          <p className="min-w-0 break-words font-semibold text-ink">{o.facility?.name}</p>
                          <p className="shrink-0 text-sm font-semibold text-ink">{formatFee(o.fee) ?? <span className="font-normal text-slate-500">Fee not set</span>}</p>
                        </div>
                        <div className="mt-1.5 grid gap-1 text-sm text-slate-600">
                          {(o.facility?.address || o.facility?.area || o.facility?.city) && (
                            <p className="flex items-start gap-1.5">
                              <MapPin className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
                              <span className="min-w-0 break-words">{[o.facility?.address, o.facility?.area, o.facility?.city].filter(Boolean).join(", ")}</span>
                            </p>
                          )}
                          {o.phone && (
                            <p className="flex items-center gap-1.5">
                              <Phone className="size-4 shrink-0 text-slate-400" aria-hidden />
                              <span>{o.phone}</span>
                            </p>
                          )}
                          {o.booking_notes && (
                            <p className="flex items-start gap-1.5">
                              <Info className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
                              <span className="min-w-0 break-words">Before you book: {o.booking_notes}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
                {clinicPoints.length > 0 && <div className="mt-5"><PointsMap points={clinicPoints} height="h-64" /></div>}
              </Card>
            </section>
          )}
        </div>

        {/* Booking spans both rows on wide screens; on a phone it comes before the reviews. */}
        <div className="min-w-0 lg:sticky lg:top-[calc(var(--header-h)+1rem)] lg:row-span-2 lg:max-h-[calc(100dvh-var(--header-h)-2rem)] lg:overflow-y-auto">
          <section id="book" className="min-w-0 scroll-mt-24" aria-labelledby="book-title">
            <Card className="min-w-0">
              <h2 id="book-title" className="text-h3">Book an appointment</h2>
              {options.length === 0 && (
                <EmptyState compact illustration="calendar" title="Not taking bookings right now" className="mt-4">
                  This doctor isn&apos;t taking bookings at the moment. Check back later.
                </EmptyState>
              )}
              {options.length > 0 && (
                <form onSubmit={review} className="mt-4 space-y-6">
                  <Stepper steps={STEPS} current={step} />

                  {canBook && family && (
                    <Field label="Who is this appointment for?" htmlFor="for-whom"
                      hint={<Link href="/patient/family" className="font-semibold text-brand-700 hover:underline">{family.people.length > 1 ? "Manage family members" : "Booking for a child or parent? Add them first"}</Link>}>
                      <Select id="for-whom" value={forPerson?.id ?? ""}
                        onChange={(e) => {
                          setForId(Number(e.target.value));
                          // Each person has their own record: the sharing step starts again for them.
                          setMyHistory(null);
                          setHistoryError(null);
                          setExcluded(new Set());
                        }}>
                        {family.people.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.is_account_holder ? `Me (${p.full_name ?? "account holder"})` : `${p.full_name} — ${RELATION_LABELS[p.relation as Exclude<Relation, "self">].toLowerCase()}`}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}

                  <fieldset className="space-y-2">
                    <legend className="text-sm font-semibold text-ink">How would you like to consult?</legend>
                    <div className="space-y-2">
                      {options.map((o) => {
                        const active = Boolean(option && optionKey(o) === optionKey(option));
                        return (
                          <SelectableCard
                            key={optionKey(o)}
                            selected={active}
                            input={
                              <input type="radio" name="option" checked={active}
                                onChange={() => { setChosenOption(optionKey(o)); setChosenSlot(null); setChosenDate(null); }} />
                            }
                          >
                            <span className="flex items-start justify-between gap-3">
                              <span className="min-w-0">
                                <span className="block break-words text-sm font-semibold text-ink">{optionLabel(o)}</span>
                                {o.facility && <span className="block text-sm text-slate-600">{[o.facility.area, o.facility.city].filter(Boolean).join(", ")}</span>}
                                {o.distance_km != null && <span className="block text-xs text-slate-500">{o.distance_km.toFixed(1)} km away</span>}
                              </span>
                              <span className="shrink-0 text-sm font-semibold text-ink">{formatFee(o.fee) ?? "—"}</span>
                            </span>
                          </SelectableCard>
                        );
                      })}
                    </div>
                    {option?.booking_notes && (
                      <p className="flex items-start gap-1.5 text-sm text-slate-600">
                        <Info className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
                        <span>Before you book: {option.booking_notes}</span>
                      </p>
                    )}
                  </fieldset>

                  {slotsError && (
                    <Alert
                      tone="error"
                      title={currentSlots === null ? "Open times couldn't be loaded" : "Open times couldn't be refreshed"}
                      action={<Button variant="secondary" size="sm" onClick={retrySlots}>Try again</Button>}
                    >
                      {slotsError}
                    </Alert>
                  )}

                  {currentSlots === null && !slotsError && (
                    <div role="status" aria-live="polite" className="space-y-4">
                      <span className="sr-only">Loading available times…</span>
                      <div className="flex gap-2 overflow-hidden" aria-hidden>
                        {Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-14 w-16 shrink-0" />)}
                      </div>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-hidden>
                        {Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton h-11" />)}
                      </div>
                    </div>
                  )}

                  {currentSlots !== null && dates.length === 0 && (
                    <EmptyState compact illustration="calendar" title={`No open times in the next ${DAYS_SHOWN} days`}>
                      Try another way to consult, or check back later.
                    </EmptyState>
                  )}

                  {activeDate && (
                    <>
                      <Step title="Choose a day">
                        <ScrollRow label="Days" gap="gap-2">
                          {allDays.map((date) => {
                            const { weekday, day } = formatDayShort(date);
                            const available = slotsByDate.has(date);
                            const active = date === activeDate;
                            return (
                              <button
                                key={date}
                                type="button"
                                aria-pressed={active}
                                disabled={!available}
                                onClick={() => { setChosenDate(date); setChosenSlot(null); }}
                                className={cx(
                                  chipBase,
                                  "w-16 flex-col px-2 py-1.5 leading-tight",
                                  active
                                    ? "border-brand-700 bg-brand-700 text-white"
                                    : available
                                      ? "border-line-strong bg-surface text-ink hover:border-brand-400 hover:bg-brand-50"
                                      : "cursor-not-allowed border-line bg-surface-tint text-slate-400",
                                )}
                              >
                                <span className="block text-xs font-semibold uppercase">{weekday}</span>
                                <span className="block">{day}</span>
                                {!available && <span className="sr-only"> (no open times)</span>}
                              </button>
                            );
                          })}
                        </ScrollRow>
                      </Step>
                      <fieldset className="space-y-2">
                        <legend className="text-sm font-semibold text-ink">Choose a time</legend>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {(slotsByDate.get(activeDate) ?? []).map((slot) => {
                            const active = slot.id === selectedSlot;
                            return (
                              <button
                                key={slot.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setChosenSlot(slot.id)}
                                className={cx(
                                  chipBase,
                                  "px-2 tabular-nums",
                                  active ? "border-brand-700 bg-brand-700 text-white" : "border-line-strong bg-surface text-ink hover:border-brand-400 hover:bg-brand-50",
                                )}
                              >
                                {formatTime(slot.start_time)}
                              </button>
                            );
                          })}
                        </div>
                      </fieldset>
                    </>
                  )}

                  {canBook && (
                    <Field label="Reason for visit" htmlFor="notes" hint="Optional — shared with the doctor." optional>
                      <Textarea id="notes" rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
                    </Field>
                  )}

                  {canBook && option && option.fee && Number(option.fee) > 0 && (
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-semibold text-ink">Payment</legend>
                      {online ? (
                        onlineMethods.length ? (
                          <div className="space-y-1">
                            <p className="text-sm text-slate-600">Online consultations are paid to Hamara Doctor&apos;s account. After booking you&apos;ll see the account details and add your transaction reference.</p>
                            {onlineMethods.map((m) => (
                              <Radio key={m.method} name="pay" label={m.label} checked={payWith === m.method} onChange={() => setMethod(m.method)} />
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-slate-600">Hamara Doctor will tell you how to pay after booking.</p>
                        )
                      ) : (
                        <p className="text-sm text-slate-600">Pay {fee} at the clinic (cash).</p>
                      )}
                    </fieldset>
                  )}

                  {selectionTaken && !bookError && <Alert tone="warning">The time you picked was just booked by someone else. Please choose another.</Alert>}
                  {bookError && <Alert tone="error">{bookError}</Alert>}

                  {status === "loading" ? null : !session ? (
                    <ButtonLink href={`/login?next=${encodeURIComponent(`/doctors/${id}`)}`} variant="accent" size="lg" className="w-full">Log in to book</ButtonLink>
                  ) : needsVerification ? (
                    <ButtonLink href={`/verify?next=${encodeURIComponent(`/doctors/${id}`)}`} variant="accent" size="lg" className="w-full">Confirm your email to book</ButtonLink>
                  ) : !canBook ? (
                    <Alert tone="info">This account can&apos;t book appointments.</Alert>
                  ) : needsName ? (
                    <Alert tone="warning">
                      Add your full name to your profile before booking.{" "}
                      <Link href="/patient/profile" className="font-semibold underline">Complete profile</Link>
                    </Alert>
                  ) : (
                    <Button type="submit" variant="accent" size="lg" className="w-full" disabled={selectedSlot === null}>
                      {selectedSlot === null ? "Select a time" : "Review booking"}
                    </Button>
                  )}
                </form>
              )}
            </Card>
          </section>
        </div>

        <div id="reviews" className="min-w-0 scroll-mt-24 lg:col-start-1">
          <DoctorReviews doctorId={d.id} doctorName={d.full_name ?? "this doctor"} />
        </div>
      </div>

      {/* Phone: a bar that stays at the bottom with the fee and a shortcut to the booking box. */}
      {options.length > 0 && <div className="h-20 lg:hidden" aria-hidden />}
      {options.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-(--z-fixed) flex items-center gap-3 border-t border-line bg-surface/95 px-4 py-3 pb-[calc(0.75rem+var(--safe-bottom))] shadow-[0_-8px_24px_-12px_rgb(15_23_42/0.2)] backdrop-blur lg:hidden">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-slate-500">{option ? optionLabel(option) : "Consultation"}</p>
            <p className="text-lg font-bold leading-tight text-ink">{fee ?? "Fee not set"}</p>
          </div>
          <ButtonLink href="#book" variant="accent" className="shrink-0">Book appointment</ButtonLink>
        </div>
      )}

      {/* Closes by itself if the time is taken meanwhile (the warning above then shows). */}
      {confirming && slotToBook && option && (
        <ConfirmDialog title="Review and confirm" confirmLabel="Confirm booking" busyLabel="Booking…" tone="accent" onConfirm={book} onClose={() => setConfirming(false)}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-card-sm bg-surface-tint p-4 text-sm">
            <dt className="text-slate-500">Patient</dt>
            <dd className="break-words font-semibold text-ink">{forPerson?.full_name ?? displayName ?? "You"}</dd>
            <dt className="text-slate-500">Doctor</dt>
            <dd className="break-words font-semibold text-ink">{name}</dd>
            <dt className="text-slate-500">Consultation</dt>
            <dd className="font-semibold text-ink">{VISIT_LABELS[option.type]}</dd>
            {option.facility && (
              <>
                <dt className="text-slate-500">Where</dt>
                <dd className="break-words font-semibold text-ink">{[option.facility.name, option.facility.address, option.facility.city].filter(Boolean).join(", ")}</dd>
              </>
            )}
            <dt className="text-slate-500">Date</dt>
            <dd className="font-semibold text-ink">{formatDate(slotToBook.date)}</dd>
            <dt className="text-slate-500">Time</dt>
            <dd className="font-semibold text-ink">{formatTime(slotToBook.start_time)} – {formatTime(slotToBook.end_time)}</dd>
            {fee && (
              <>
                <dt className="text-slate-500">Fee</dt>
                <dd className="font-semibold text-ink">{fee}</dd>
                <dt className="text-slate-500">Payment</dt>
                <dd className="text-ink">{payWith ? METHOD_LABELS[payWith] : "—"}{online ? " (to Hamara Doctor)" : ""}</dd>
              </>
            )}
            {notes.trim() && (
              <>
                <dt className="text-slate-500">Reason</dt>
                <dd className="break-words text-ink">{notes.trim()}</dd>
              </>
            )}
          </dl>
          {historyError ? (
            <Alert tone="warning">Couldn&apos;t load {whose(forPerson)} health record ({historyError}). Everything that isn&apos;t private will be shared.</Alert>
          ) : myHistory ? (
            <ShareChooser history={myHistory} whose={whose(forPerson)} doctorName={d.full_name ?? "the doctor"} excluded={excluded} onChange={setExcluded} />
          ) : (
            <BlockLoading label={`Loading ${whose(forPerson)} health record…`} lines={3} />
          )}
          <p>
            The doctor will confirm your request, and you&apos;ll be notified when they do. Your shared history becomes visible to
            them only once they accept, and you can change or stop sharing any time from My appointments.
          </p>
          {ref?.payments.cancellation_policy && <p className="text-slate-500">{ref.payments.cancellation_policy}</p>}
        </ConfirmDialog>
      )}
    </Container>
  );
}

export default function DoctorProfilePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <DoctorProfile />
    </Suspense>
  );
}
