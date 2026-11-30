"use client";

import { ArrowRight, Building2, MapPinOff, Plus, PowerOff, Video } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { PinPickerMap } from "@/components/map";
import { RequireRole } from "@/components/require-role";
import { TypeBadge } from "@/components/status-badge";
import {
  Alert,
  Badge,
  BlockLoading,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  Container,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
  SkeletonText,
  Textarea,
} from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { CITIES, CITY_CENTRES } from "@/lib/cities";
import { useDiscovery } from "@/lib/discovery";
import type { Facility, FacilityKind, FacilitySummary, Practice, ScheduleChanges } from "@/lib/types";

const DURATIONS = [10, 15, 20, 30, 45, 60];
const money = (v: string | null) => (v === null ? "—" : `Rs ${Number(v).toLocaleString("en-PK")}`);

function changesText(c: ScheduleChanges): string {
  const parts = [];
  if (c.opened) parts.push(`${c.opened} new bookable times`);
  if (c.closed) parts.push(`${c.closed} free times closed`);
  const outside = c.booked_outside_hours.length + c.booked_too_close.length;
  if (outside) parts.push(`${outside} booked appointment${outside === 1 ? "" : "s"} now outside these hours (still booked — check your dashboard)`);
  return parts.join(" · ");
}

interface FacilityForm {
  name: string;
  kind: FacilityKind;
  city: string;
  area: string;
  address: string;
  phone: string;
  latitude: number | null;
  longitude: number | null;
}

const emptyFacility: FacilityForm = { name: "", kind: "clinic", city: "", area: "", address: "", phone: "", latitude: null, longitude: null };

function facilityBody(f: FacilityForm) {
  return {
    name: f.name.trim(),
    kind: f.kind,
    city: f.city,
    area: f.area.trim() || null,
    address: f.address.trim() || null,
    phone: f.phone.trim() || null,
    latitude: f.latitude,
    longitude: f.longitude,
  };
}

/** A hospital or clinic's details and its map pin. */
function FacilityFields({ value, onChange, idPrefix }: { value: FacilityForm; onChange: (f: FacilityForm) => void; idPrefix: string }) {
  const ref = useDiscovery();
  const set = (k: keyof FacilityForm) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  const areas = value.city ? (ref?.areas[value.city] ?? []) : [];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Name" htmlFor={`${idPrefix}-name`} required>
        <Input id={`${idPrefix}-name`} required maxLength={200} value={value.name} onChange={set("name")} placeholder="e.g. City Care Clinic" />
      </Field>
      <Field label="Type" htmlFor={`${idPrefix}-kind`}>
        <Select id={`${idPrefix}-kind`} value={value.kind} onChange={set("kind")}>
          <option value="clinic">Clinic</option>
          <option value="hospital">Hospital</option>
        </Select>
      </Field>
      <Field label="City" htmlFor={`${idPrefix}-city`} required>
        <Select id={`${idPrefix}-city`} required value={value.city} onChange={set("city")}>
          <option value="" disabled>Choose a city</option>
          {CITIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </Select>
      </Field>
      <Field label="Area" htmlFor={`${idPrefix}-area`} hint='e.g. "F-7", "DHA Phase 5"'>
        <Input id={`${idPrefix}-area`} list={`${idPrefix}-areas`} maxLength={120} value={value.area} onChange={set("area")} />
        <datalist id={`${idPrefix}-areas`}>
          {areas.map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
      </Field>
      <Field label="Address" htmlFor={`${idPrefix}-address`}>
        <Input id={`${idPrefix}-address`} maxLength={500} value={value.address} onChange={set("address")} />
      </Field>
      <Field label="Contact number" htmlFor={`${idPrefix}-phone`}>
        <Input id={`${idPrefix}-phone`} type="tel" maxLength={50} value={value.phone} onChange={set("phone")} />
      </Field>
      <div className="sm:col-span-2">
        <p className="mb-1 text-sm font-semibold text-ink">Map location</p>
        <p className="mb-2 text-xs text-slate-500">Click the map to drop the pin, then drag it to the entrance. Patients see it and can sort by distance.</p>
        <PinPickerMap
          lat={value.latitude}
          lng={value.longitude}
          center={value.city ? CITY_CENTRES[value.city] ?? null : null}
          onChange={(lat, lng) => onChange({ ...value, latitude: lat, longitude: lng })}
        />
        {value.latitude !== null && (
          <Button type="button" variant="ghost" size="sm" className="mt-2" icon={<MapPinOff aria-hidden />} onClick={() => onChange({ ...value, latitude: null, longitude: null })}>
            Remove the pin
          </Button>
        )}
      </div>
    </div>
  );
}

function AddOnline({ onAdded }: { onAdded: () => void }) {
  const [video, setVideo] = useState(true);
  const [audio, setAudio] = useState(false);
  const [videoFee, setVideoFee] = useState("");
  const [audioFee, setAudioFee] = useState("");
  const [duration, setDuration] = useState(15);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/doctors/me/practices", {
        method: "POST",
        body: {
          kind: "online", offers_video: video, offers_audio: audio, video_fee: video && videoFee ? videoFee : null,
          audio_fee: audio && audioFee ? audioFee : null, slot_duration_minutes: duration,
        },
      });
      onAdded();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <Checkbox label="Video consultations" checked={video} onChange={(e) => setVideo(e.target.checked)} />
      <Checkbox label="Audio calls" checked={audio} onChange={(e) => setAudio(e.target.checked)} />
      {video && (
        <Field label="Video fee (Rs.)" htmlFor="o-vfee"><Input id="o-vfee" type="number" min={0} step="1" value={videoFee} onChange={(e) => setVideoFee(e.target.value)} /></Field>
      )}
      {audio && (
        <Field label="Audio fee (Rs.)" htmlFor="o-afee"><Input id="o-afee" type="number" min={0} step="1" value={audioFee} onChange={(e) => setAudioFee(e.target.value)} /></Field>
      )}
      <Field label="Appointment length" htmlFor="o-dur">
        <Select id="o-dur" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
          {DURATIONS.map((d) => <option key={d} value={d}>{d} minutes</option>)}
        </Select>
      </Field>
      {error && <div className="sm:col-span-2"><Alert tone="error">{error}</Alert></div>}
      <div className="sm:col-span-2">
        <Button type="submit" loading={busy} disabled={!video && !audio} icon={<Video aria-hidden />}>
          {busy ? "Adding…" : "Add online consultations"}
        </Button>
      </div>
    </form>
  );
}

function AddClinic({ onAdded }: { onAdded: () => void }) {
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  // The search result is keyed by what was searched, so a new query shows as "Searching…" until
  // its own result lands (and an old result is never shown for a new query).
  const searchKey = `${q.trim()}|${city}`;
  const [found, setFound] = useState<{ key: string; items: FacilitySummary[]; error?: string } | null>(null);
  const [picked, setPicked] = useState<Facility | null>(null);
  const [creating, setCreating] = useState(false);
  const [facility, setFacility] = useState<FacilityForm>(emptyFacility);
  const [fee, setFee] = useState("");
  const [duration, setDuration] = useState(20);
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) return;
    let cancelled = false;
    const t = setTimeout(() => {
      const params = new URLSearchParams({ q: q.trim(), with_doctors: "false", page_size: "10" });
      if (city) params.set("city", city);
      api<{ items: FacilitySummary[] }>(`/facilities?${params}`, { auth: false })
        .then((r) => !cancelled && setFound({ key: searchKey, items: r.items }))
        .catch((e) => !cancelled && setFound({ key: searchKey, items: [], error: messageOf(e) }));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, city, searchKey]);
  const searching = q.trim().length >= 2 && found?.key !== searchKey;
  const results = found?.key === searchKey ? found.items : null;
  const searchError = found?.key === searchKey ? (found.error ?? null) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/doctors/me/practices", {
        method: "POST",
        body: {
          kind: "clinic",
          ...(picked ? { facility_id: picked.id } : { new_facility: facilityBody(facility) }),
          fee: fee || null, slot_duration_minutes: duration, phone: phone.trim() || null, booking_notes: notes.trim() || null,
        },
      });
      onAdded();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {!picked && !creating && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Field label="Find the hospital or clinic" htmlFor="f-q" hint="Type at least 2 letters of its name.">
                <Input id="f-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. General Hospital" />
              </Field>
            </div>
            <Field label="City" htmlFor="f-city">
              <Select id="f-city" value={city} onChange={(e) => setCity(e.target.value)}>
                <option value="">Any city</option>
                {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
          </div>
          {q.trim().length >= 2 && searching && (
            <div className="rounded-card-sm border border-line p-4">
              <BlockLoading label="Searching…" lines={2} />
            </div>
          )}
          {searchError && <Alert tone="error">Couldn&apos;t search: {searchError}</Alert>}
          {results && !searching && q.trim().length >= 2 && (
            <ul className="divide-y divide-line rounded-card-sm border border-line" aria-label="Matching hospitals and clinics">
              {results.length === 0 && !searchError && <li className="p-3 text-sm text-slate-500">Not listed yet.</li>}
              {results.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <span className="flex min-w-0 flex-1 items-start gap-2">
                    <Building2 className="mt-0.5 size-4 shrink-0 text-slate-500" aria-hidden />
                    <span className="min-w-0 break-words">
                      <span className="font-medium text-ink">{f.name}</span>{" "}
                      <span className="text-slate-600">· {[f.area, f.city].filter(Boolean).join(", ")} · {f.doctor_count} doctor{f.doctor_count === 1 ? "" : "s"}</span>
                    </span>
                  </span>
                  <Button size="sm" variant="secondary" type="button" onClick={() => setPicked(f)}>Choose</Button>
                </li>
              ))}
            </ul>
          )}
          <Button type="button" variant="ghost" icon={<Plus aria-hidden />} onClick={() => { setCreating(true); setFacility({ ...emptyFacility, name: q.trim(), city }); }}>
            It&apos;s not listed — add a new hospital or clinic
          </Button>
        </div>
      )}
      {picked && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-card-sm border border-brand-200 bg-brand-50 p-3 text-sm">
          <span className="min-w-0 break-words"><span className="font-semibold text-ink">{picked.name}</span> · {[picked.area, picked.city].filter(Boolean).join(", ")}</span>
          <Button size="sm" variant="ghost" type="button" onClick={() => setPicked(null)}>Change</Button>
        </div>
      )}
      {creating && !picked && (
        <div className="rounded-card-sm border border-line p-4">
          <FacilityFields value={facility} onChange={setFacility} idPrefix="nf" />
          <Button size="sm" variant="ghost" type="button" className="mt-3" onClick={() => setCreating(false)}>Back to search</Button>
        </div>
      )}
      {(picked || creating) && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="In-clinic fee (Rs.)" htmlFor="c-fee"><Input id="c-fee" type="number" min={0} step="1" value={fee} onChange={(e) => setFee(e.target.value)} /></Field>
          <Field label="Appointment length" htmlFor="c-dur">
            <Select id="c-dur" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              {DURATIONS.map((d) => <option key={d} value={d}>{d} minutes</option>)}
            </Select>
          </Field>
          <Field label="Your number at this clinic" htmlFor="c-phone" hint="Optional; otherwise the clinic's own."><Input id="c-phone" type="tel" maxLength={50} value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <Field label="What patients should know before booking" htmlFor="c-notes" hint='Optional, e.g. "Bring your previous reports"'>
            <Textarea id="c-notes" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          {error && <div className="sm:col-span-2"><Alert tone="error">{error}</Alert></div>}
          <div className="sm:col-span-2">
            <Button type="submit" loading={busy} icon={<Plus aria-hidden />}>
              {busy ? "Adding…" : "Add this clinic"}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}

function PracticeCard({ practice, onChanged }: { practice: Practice; onChanged: (note?: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [editingPlace, setEditingPlace] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [form, setForm] = useState({
    fee: practice.fee ?? "", video_fee: practice.video_fee ?? "", audio_fee: practice.audio_fee ?? "",
    offers_video: practice.offers_video, offers_audio: practice.offers_audio, slot_duration_minutes: practice.slot_duration_minutes,
    phone: practice.phone ?? "", booking_notes: practice.booking_notes ?? "",
  });
  const f = practice.facility;
  const [place, setPlace] = useState<FacilityForm>(
    f ? { name: f.name, kind: f.kind, city: f.city, area: f.area ?? "", address: f.address ?? "", phone: f.phone ?? "", latitude: f.latitude, longitude: f.longitude } : emptyFacility,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(body: object) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ changes: ScheduleChanges }>(`/doctors/me/practices/${practice.id}`, { method: "PATCH", body });
      setEditing(false);
      onChanged(changesText(r.changes));
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  async function savePlace(e: FormEvent) {
    e.preventDefault();
    if (!f) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/facilities/${f.id}`, { method: "PUT", body: facilityBody(place) });
      setEditingPlace(false);
      onChanged("Clinic details saved.");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  const online = practice.kind === "online";
  return (
    <Card className={practice.is_active ? "" : "opacity-70"}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-h4 text-ink">{online ? "Online consultations" : f?.name}</h3>
          {!online && f && (
            <p className="break-words text-sm text-slate-600">
              {f.kind === "hospital" ? "Hospital" : "Clinic"} · {[f.address, f.area, f.city].filter(Boolean).join(", ")}
              {f.latitude === null && (
                <span className="ms-1 inline-flex items-center gap-1 font-medium text-warning-700">
                  · <MapPinOff className="size-3.5" aria-hidden /> no map pin yet
                </span>
              )}
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {practice.types.map((t) => <TypeBadge key={t} type={t} />)}
            {!practice.is_active && (
              <Badge tone="neutral" icon={<PowerOff aria-hidden />}>
                Switched off
              </Badge>
            )}
          </div>
        </div>
        <div className="shrink-0 text-sm sm:text-end">
          {online ? (
            <>
              {practice.offers_video && <p>Video: <span className="font-semibold">{money(practice.video_fee)}</span></p>}
              {practice.offers_audio && <p>Audio: <span className="font-semibold">{money(practice.audio_fee)}</span></p>}
            </>
          ) : (
            <p>Fee: <span className="font-semibold">{money(practice.fee)}</span></p>
          )}
          <p className="text-slate-600">{practice.slot_duration_minutes}-minute appointments</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {practice.session_count > 0 ? (
          <span className="text-slate-700">{practice.session_count} weekly session{practice.session_count === 1 ? "" : "s"}.</span>
        ) : (
          <span className="font-medium text-warning-700">No hours yet — patients can&apos;t book it.</span>
        )}
        <ButtonLink href={`/doctor/availability?practice=${practice.id}`} variant="ghost" size="sm" className="-ms-3" trailingIcon={<ArrowRight aria-hidden />}>
          Set hours
        </ButtonLink>
      </div>
      {practice.booking_notes && <p className="mt-1 break-words text-sm text-slate-600">Note for patients: {practice.booking_notes}</p>}

      {editing && (
        <form className="mt-4 grid gap-4 rounded-card-sm border border-line p-4 sm:grid-cols-2" onSubmit={(e) => {
          e.preventDefault();
          save(online
            ? { offers_video: form.offers_video, offers_audio: form.offers_audio, video_fee: form.video_fee || null, audio_fee: form.audio_fee || null,
                slot_duration_minutes: form.slot_duration_minutes, booking_notes: form.booking_notes.trim() || null }
            : { fee: form.fee || null, slot_duration_minutes: form.slot_duration_minutes, phone: form.phone.trim() || null,
                booking_notes: form.booking_notes.trim() || null });
        }}>
          {online ? (
            <>
              <Checkbox label="Video" checked={form.offers_video} onChange={(e) => setForm({ ...form, offers_video: e.target.checked })} />
              <Checkbox label="Audio" checked={form.offers_audio} onChange={(e) => setForm({ ...form, offers_audio: e.target.checked })} />
              <Field label="Video fee (Rs.)" htmlFor={`vf-${practice.id}`}><Input id={`vf-${practice.id}`} type="number" min={0} value={form.video_fee} onChange={(e) => setForm({ ...form, video_fee: e.target.value })} /></Field>
              <Field label="Audio fee (Rs.)" htmlFor={`af-${practice.id}`}><Input id={`af-${practice.id}`} type="number" min={0} value={form.audio_fee} onChange={(e) => setForm({ ...form, audio_fee: e.target.value })} /></Field>
            </>
          ) : (
            <>
              <Field label="In-clinic fee (Rs.)" htmlFor={`cf-${practice.id}`}><Input id={`cf-${practice.id}`} type="number" min={0} value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} /></Field>
              <Field label="Your number here" htmlFor={`cp-${practice.id}`}><Input id={`cp-${practice.id}`} type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            </>
          )}
          <Field label="Appointment length" htmlFor={`d-${practice.id}`} hint="Changing it re-lays your free times.">
            <Select id={`d-${practice.id}`} value={form.slot_duration_minutes} onChange={(e) => setForm({ ...form, slot_duration_minutes: Number(e.target.value) })}>
              {[...new Set([...DURATIONS, practice.slot_duration_minutes])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{d} minutes</option>)}
            </Select>
          </Field>
          <Field label="Note for patients" htmlFor={`n-${practice.id}`}><Textarea id={`n-${practice.id}`} rows={2} maxLength={500} value={form.booking_notes} onChange={(e) => setForm({ ...form, booking_notes: e.target.value })} /></Field>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" size="sm" loading={busy}>{busy ? "Saving…" : "Save"}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </form>
      )}
      {editingPlace && f && (
        <form className="mt-4 rounded-card-sm border border-line p-4" onSubmit={savePlace}>
          <FacilityFields value={place} onChange={setPlace} idPrefix={`ef-${practice.id}`} />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="submit" size="sm" loading={busy}>{busy ? "Saving…" : "Save clinic details"}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditingPlace(false)}>Cancel</Button>
          </div>
        </form>
      )}
      {error && <div className="mt-3"><Alert tone="error">{error}</Alert></div>}
      {!editing && !editingPlace && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Edit fees &amp; details</Button>
          {!online && <Button size="sm" variant="ghost" onClick={() => setEditingPlace(true)}>Edit clinic details / map pin</Button>}
          {practice.is_active ? (
            <Button size="sm" variant="ghost" onClick={() => setConfirmOff(true)}>Switch off</Button>
          ) : (
            <Button size="sm" variant="ghost" loading={busy} onClick={() => save({ is_active: true })}>Switch on again</Button>
          )}
        </div>
      )}
      {confirmOff && (
        <ConfirmDialog title={`Switch off ${online ? "online consultations" : f?.name}?`} confirmLabel="Switch off" busyLabel="Switching off…" tone="danger"
          onConfirm={async () => { await save({ is_active: false }); setConfirmOff(false); }} onClose={() => setConfirmOff(false)}>
          <p>Patients can no longer book it and its free times close. Appointments already booked stay booked — cancel them from your dashboard if you need to.</p>
        </ConfirmDialog>
      )}
    </Card>
  );
}

function PracticesPage() {
  const [practices, setPractices] = useState<Practice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [adding, setAdding] = useState<null | "online" | "clinic">(null);

  const load = useCallback(() => {
    api<Practice[]>("/doctors/me/practices").then(setPractices).catch((e) => setError(messageOf(e)));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const hasOnline = practices?.some((p) => p.kind === "online");

  return (
    <Container size="narrow" className="py-8 lg:py-10">
      <PageHeader
        eyebrow="Doctor dashboard"
        title="Clinics & fees"
        subtitle="Where and how you see patients: each clinic or hospital, and online consultations, with its own fee, appointment length and hours."
      />
      {error && practices && (
        <div className="mt-6">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {note && (
        <div className="mt-6">
          <Alert tone="success">{note}</Alert>
        </div>
      )}
      <div className="mt-6 space-y-4">
        {!practices && !error && (
          <div className="space-y-4" role="status" aria-label="Loading clinics">
            {[0, 1].map((i) => (
              <Card key={i}>
                <div className="flex justify-between gap-4">
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-1/2" />
                    <Skeleton className="h-4 w-2/3" />
                    <div className="flex gap-2 pt-1">
                      <Skeleton className="h-6 w-20 rounded-pill" />
                    </div>
                  </div>
                  <div className="w-28 space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-3/4" />
                  </div>
                </div>
                <SkeletonText lines={1} className="mt-4" />
              </Card>
            ))}
          </div>
        )}
        {!practices && error && (
          <ErrorState
            message={error}
            onRetry={() => {
              setError(null);
              load();
            }}
          />
        )}
        {practices?.length === 0 && (
          <EmptyState
            title="You haven't added where you consult yet"
            illustration="hospital"
            action={
              <>
                <Button icon={<Plus aria-hidden />} onClick={() => setAdding("clinic")}>
                  Add a clinic or hospital
                </Button>
                <Button variant="secondary" icon={<Video aria-hidden />} onClick={() => setAdding("online")}>
                  Add online consultations
                </Button>
              </>
            }
          >
            Add a clinic or hospital, online consultations, or both.
          </EmptyState>
        )}
        {practices?.map((p) => (
          <PracticeCard key={`${p.id}-${p.is_active}-${p.slot_duration_minutes}-${p.fee}-${p.video_fee}-${p.audio_fee}`} practice={p} onChanged={(n) => { setNote(n || "Saved."); load(); }} />
        ))}
      </div>
      <Card as="section" className="mt-6">
        <h2 className="text-h3">Add</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            variant={adding === "clinic" ? "primary" : "secondary"}
            icon={<Plus aria-hidden />}
            aria-expanded={adding === "clinic"}
            onClick={() => setAdding(adding === "clinic" ? null : "clinic")}
          >
            A clinic or hospital
          </Button>
          {!hasOnline && (
            <Button
              variant={adding === "online" ? "primary" : "secondary"}
              icon={<Video aria-hidden />}
              aria-expanded={adding === "online"}
              onClick={() => setAdding(adding === "online" ? null : "online")}
            >
              Online consultations
            </Button>
          )}
        </div>
        <div className="mt-4">
          {adding === "clinic" && <AddClinic onAdded={() => { setAdding(null); setNote("Clinic added. Now set its hours."); load(); }} />}
          {adding === "online" && <AddOnline onAdded={() => { setAdding(null); setNote("Online consultations added. Now set their hours."); load(); }} />}
        </div>
      </Card>
    </Container>
  );
}

export default function Page() {
  return (
    <RequireRole role="doctor">
      <PracticesPage />
    </RequireRole>
  );
}
