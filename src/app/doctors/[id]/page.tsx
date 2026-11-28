"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { DoctorPhoto, NextAvailableLine, VerifiedBadge } from "@/components/doctor-card";
import { DoctorReviews } from "@/components/doctor-reviews";
import { PointsMap } from "@/components/map";
import { RatingBadge } from "@/components/rating";
import { ShareChooser } from "@/components/health/share-chooser";
import { TypeBadge } from "@/components/status-badge";
import { Alert, Button, ButtonLink, Card, Container, Field, PageLoading, Select, Textarea } from "@/components/ui";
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

function optionKey(o: PracticeOption) {
  return `${o.practice_id}:${o.type}`;
}

function optionLabel(o: PracticeOption) {
  return o.type === "clinic" ? `In-clinic · ${o.facility?.name ?? "Clinic"}` : VISIT_LABELS[o.type];
}

function DoctorProfile() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const { status, session, displayName, profileLoaded } = useAuth();
  const ref = useDiscovery();

  const [doctor, setDoctor] = useState<{ id: string; data?: DoctorPublic; error?: string } | null>(null);
  const [slots, setSlots] = useState<{ id: string; data: Slot[] } | null>(null);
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
  const canBook = Boolean(session?.roles.includes("patient"));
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
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    const from = clinicToday();
    const to = addDays(from, DAYS_SHOWN - 1);
    api<Slot[]>(`/doctors/${id}/available-slots?from=${from}&to=${to}`, { auth: false })
      .then((data) => !cancelled && setSlots({ id, data }))
      // A failed background refresh keeps the times already on screen.
      .catch(() => !cancelled && setSlots((prev) => (prev?.id === id ? prev : { id, data: [] })));
    return () => {
      cancelled = true;
    };
  }, [id, slotsVersion, liveTick]);

  const currentDoctor = doctor?.id === id ? doctor : null;
  const d = currentDoctor?.data;
  const options = useMemo(() => d?.options ?? [], [d]);
  const wanted = `${search.get("practice")}:${search.get("type")}`;
  const option = options.find((o) => optionKey(o) === chosenOption) ?? options.find((o) => optionKey(o) === wanted) ?? options[0] ?? null;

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
        <Alert tone="error">{currentDoctor.error}</Alert>
        <ButtonLink href="/doctors" variant="secondary" className="mt-6">Back to doctors</ButtonLink>
      </Container>
    );
  }

  const name = doctorName(d) || "Doctor (profile incomplete)";
  const fee = option ? formatFee(option.fee) : formatFee(d.consultation_fee);
  const needsName = canBook && session?.role === "patient" && profileLoaded && !displayName;
  const slotToBook = selectedSlot !== null ? currentSlots?.find((s) => s.id === selectedSlot) : undefined;
  const clinics = options.filter((o) => o.type === "clinic");
  const priceList = options.map((o) => ({ key: optionKey(o), label: optionLabel(o), fee: formatFee(o.fee) }));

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

  return (
    <Container className="py-10">
      <Link href="/doctors" className="text-sm font-medium text-brand-700 hover:underline">← All doctors</Link>

      {/* grid-cols-1 / min-w-0: on phones the column is the screen's width, so the row of days
          scrolls inside its box instead of widening the page. */}
      <div className="mt-4 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-6">
          <Card className="h-fit min-w-0">
            <div className="flex flex-col gap-5 sm:flex-row">
              <DoctorPhoto doctor={d} size="lg" />
              <div className="min-w-0">
                <h1 className="break-words text-2xl font-bold text-ink">{name}</h1>
                {d.specialty && (
                  <p className="text-lg font-medium text-brand-700">
                    {d.specialty}
                    {d.sub_specialty && <span className="font-normal text-slate-600"> · {d.sub_specialty}</span>}
                  </p>
                )}
                {d.qualifications && <p className="text-slate-600">{d.qualifications}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {d.pmdc_verified && <VerifiedBadge />}
                  <RatingBadge average={d.rating_average} count={d.review_count} />
                  {(d.consultation_types ?? []).map((t) => <TypeBadge key={t} type={t} />)}
                </div>
                <div className="mt-1"><NextAvailableLine doctor={d} /></div>
              </div>
            </div>
            <dl className="mt-6 grid gap-4 border-t border-slate-200 pt-6 sm:grid-cols-3">
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Experience</dt>
                <dd className="mt-1 font-semibold text-ink">{d.experience_years !== null ? `${d.experience_years} years` : "—"}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Languages</dt>
                <dd className="mt-1 font-semibold text-ink">{d.languages?.length ? d.languages.join(", ") : "—"}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">Gender</dt>
                <dd className="mt-1 font-semibold capitalize text-ink">{d.gender ?? "—"}</dd>
              </div>
              <div className="sm:col-span-3">
                <dt className="text-xs uppercase tracking-wide text-slate-500">Consultation fees</dt>
                <dd className="mt-1 space-y-0.5">
                  {priceList.length === 0 && <span className="font-semibold text-ink">{formatFee(d.consultation_fee) ?? "—"}</span>}
                  {priceList.map((p) => (
                    <p key={p.key} className="text-ink"><span className="font-semibold">{p.fee ?? "—"}</span> <span className="text-slate-600">· {p.label}</span></p>
                  ))}
                </dd>
              </div>
            </dl>
            {d.bio && (
              <div className="mt-6 border-t border-slate-200 pt-6">
                <h2 className="font-semibold text-ink">About</h2>
                <p className="mt-2 whitespace-pre-line break-words text-slate-600">{d.bio}</p>
              </div>
            )}
            {(d.expertise?.length || d.conditions_treated?.length || d.treatments_offered?.length) ? (
              <div className="mt-6 grid gap-5 border-t border-slate-200 pt-6 sm:grid-cols-3">
                {d.expertise && d.expertise.length > 0 && (
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Areas of expertise</h2>
                    <ul className="mt-2 space-y-1 text-sm text-slate-600">{d.expertise.map((x) => <li key={x}>{x}</li>)}</ul>
                  </div>
                )}
                {d.conditions_treated && d.conditions_treated.length > 0 && (
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Conditions treated</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {d.conditions_treated.map((c) => (
                        <Link key={c.slug} href={`/doctors?condition=${c.slug}`} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 hover:bg-brand-50">{c.name}</Link>
                      ))}
                    </div>
                  </div>
                )}
                {d.treatments_offered && d.treatments_offered.length > 0 && (
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Treatments &amp; procedures</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {d.treatments_offered.map((t) => (
                        <Link key={t.slug} href={`/doctors?treatment=${t.slug}`} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 hover:bg-brand-50">{t.name}</Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </Card>

          {clinics.length > 0 && (
            <Card>
              <h2 className="text-lg font-semibold text-ink">Clinics &amp; hospitals</h2>
              <ul className="mt-3 space-y-3">
                {clinics.map((o) => (
                  <li key={o.practice_id} className="text-sm">
                    <p className="font-semibold text-ink">{o.facility?.name} <span className="font-normal text-slate-600">· {formatFee(o.fee) ?? "fee not set"}</span></p>
                    <p className="text-slate-600">{[o.facility?.address, o.facility?.area, o.facility?.city].filter(Boolean).join(", ")}</p>
                    {o.phone && <p className="text-slate-600">Phone: {o.phone}</p>}
                    {o.booking_notes && <p className="text-slate-600">Before you book: {o.booking_notes}</p>}
                  </li>
                ))}
              </ul>
              {clinicPoints.length > 0 && <div className="mt-4"><PointsMap points={clinicPoints} height="h-64" /></div>}
            </Card>
          )}
        </div>

        {/* Booking spans both rows on wide screens; on a phone it comes before the reviews. */}
        <Card className="h-fit min-w-0 lg:row-span-2">
          <h2 id="book" className="text-lg font-semibold text-ink">Book an appointment</h2>
          {options.length === 0 && <p className="mt-4 text-slate-600">This doctor isn&apos;t taking bookings right now.</p>}
          {options.length > 0 && (
            <form onSubmit={review} className="mt-4 space-y-5">
              {canBook && family && (
                <Field label="1. Who is this appointment for?" htmlFor="for-whom"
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

              <fieldset>
                <legend className="mb-2 text-sm font-medium text-ink">2. How would you like to consult?</legend>
                <div className="space-y-2">
                  {options.map((o) => {
                    const active = option && optionKey(o) === optionKey(option);
                    return (
                      <label key={optionKey(o)} className={`flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3 text-sm ${active ? "border-brand-700 bg-brand-50 ring-1 ring-brand-700" : "border-slate-300 hover:bg-slate-50"}`}>
                        <span className="flex items-start gap-2">
                          <input type="radio" name="option" className="mt-0.5 accent-brand-700" checked={Boolean(active)}
                            onChange={() => { setChosenOption(optionKey(o)); setChosenSlot(null); setChosenDate(null); }} />
                          <span>
                            <span className="block font-semibold text-ink">{optionLabel(o)}</span>
                            {o.facility && <span className="block text-slate-600">{[o.facility.area, o.facility.city].filter(Boolean).join(", ")}</span>}
                            {o.distance_km != null && <span className="block text-slate-500">{o.distance_km.toFixed(1)} km away</span>}
                          </span>
                        </span>
                        <span className="shrink-0 font-semibold text-ink">{formatFee(o.fee) ?? "—"}</span>
                      </label>
                    );
                  })}
                </div>
                {option?.booking_notes && <p className="mt-2 text-sm text-slate-600">Before you book: {option.booking_notes}</p>}
              </fieldset>

              {currentSlots === null && <p className="text-slate-500">Loading available times…</p>}
              {currentSlots !== null && dates.length === 0 && (
                <p className="text-slate-600">No open times for this in the next {DAYS_SHOWN} days. Try another way to consult, or check back later.</p>
              )}
              {activeDate && (
                <>
                  <div>
                    <p className="mb-2 text-sm font-medium text-ink">3. Choose a day</p>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {dates.map((date) => {
                        const { weekday, day } = formatDayShort(date);
                        const active = date === activeDate;
                        return (
                          <button key={date} type="button" onClick={() => { setChosenDate(date); setChosenSlot(null); }}
                            className={`shrink-0 rounded-lg border px-3 py-2 text-center text-sm ${active ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white text-ink hover:bg-slate-50"}`}>
                            <span className="block font-semibold">{weekday}</span>
                            <span className="block">{day}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <fieldset>
                    <legend className="mb-2 text-sm font-medium text-ink">Choose a time</legend>
                    <div className="grid grid-cols-3 gap-2">
                      {(slotsByDate.get(activeDate) ?? []).map((slot) => {
                        const active = slot.id === selectedSlot;
                        return (
                          <button key={slot.id} type="button" aria-pressed={active} onClick={() => setChosenSlot(slot.id)}
                            className={`rounded-lg border px-2 py-2 text-sm font-medium ${active ? "border-brand-700 bg-brand-50 text-brand-800 ring-1 ring-brand-700" : "border-slate-300 text-ink hover:bg-slate-50"}`}>
                            {formatTime(slot.start_time)}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                </>
              )}

              {canBook && (
                <Field label="4. Reason for visit" htmlFor="notes" hint="Optional — shared with the doctor.">
                  <Textarea id="notes" rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </Field>
              )}

              {canBook && option && option.fee && Number(option.fee) > 0 && (
                <fieldset>
                  <legend className="mb-2 text-sm font-medium text-ink">5. Payment</legend>
                  {online ? (
                    onlineMethods.length ? (
                      <div className="space-y-2">
                        <p className="text-sm text-slate-600">Online consultations are paid to MedConnect&apos;s account. After booking you&apos;ll see the account details and add your transaction reference.</p>
                        {onlineMethods.map((m) => (
                          <label key={m.method} className="flex cursor-pointer items-center gap-2 text-sm">
                            <input type="radio" name="pay" className="accent-brand-700" checked={payWith === m.method} onChange={() => setMethod(m.method)} />
                            {m.label}
                          </label>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-600">MedConnect will tell you how to pay after booking.</p>
                    )
                  ) : (
                    <p className="text-sm text-slate-600">Pay {fee} at the clinic (cash).</p>
                  )}
                </fieldset>
              )}

              {selectionTaken && !bookError && <Alert tone="warning">The time you picked was just booked by someone else. Please choose another.</Alert>}
              {bookError && <Alert tone="error">{bookError}</Alert>}

              {status === "loading" ? null : !session ? (
                <ButtonLink href={`/login?next=${encodeURIComponent(`/doctors/${id}`)}`} variant="accent" className="w-full">Log in to book</ButtonLink>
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
        <div className="min-w-0 lg:col-start-1">
          <DoctorReviews doctorId={d.id} doctorName={d.full_name ?? "this doctor"} />
        </div>
      </div>

      {/* Closes by itself if the time is taken meanwhile (the warning above then shows). */}
      {confirming && slotToBook && option && (
        <ConfirmDialog title="Review and confirm" confirmLabel="Confirm booking" busyLabel="Booking…" tone="accent" onConfirm={book} onClose={() => setConfirming(false)}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg bg-slate-50 p-3">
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
                <dd className="text-ink">{payWith ? METHOD_LABELS[payWith] : "—"}{online ? " (to MedConnect)" : ""}</dd>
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
            <p className="text-slate-500">Loading {whose(forPerson)} health record…</p>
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
