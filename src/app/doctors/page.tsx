"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

import { DoctorCard } from "@/components/doctor-card";
import { PointsMap } from "@/components/map";
import type { MapPoint } from "@/components/map";
import { SearchBar } from "@/components/search-bar";
import { Alert, Button, ButtonLink, Container, Field, Input, PageLoading, Select } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { CITIES } from "@/lib/cities";
import { useDiscovery } from "@/lib/discovery";
import { clinicToday, doctorName } from "@/lib/format";
import type { DoctorList, FacilitySummary } from "@/lib/types";

const PAGE_SIZE = 10;

// Every filter lives in the URL (refresh, back and shared links keep the results).
const FILTER_KEYS = [
  "name", "specialty", "condition", "symptom", "treatment", "city", "area", "type", "gender", "available", "on",
  "time_of_day", "min_fee", "max_fee", "min_experience", "min_rating", "facility_id", "lat", "lng", "sort",
] as const;

const TYPES = [
  { value: "", label: "Any" },
  { value: "clinic", label: "In-clinic" },
  { value: "video", label: "Video" },
  { value: "audio", label: "Audio" },
] as const;

const AVAILABILITY = [
  { value: "", label: "Any time" },
  { value: "today", label: "Available today" },
  { value: "tomorrow", label: "Available tomorrow" },
  { value: "week", label: "Available this week" },
  { value: "date", label: "On a specific date…" },
] as const;

const SORTS = [
  { value: "", label: "Recommended" },
  { value: "earliest", label: "Earliest available" },
  { value: "rating", label: "Highest rated" },
  { value: "popular", label: "Most booked" },
  { value: "newest", label: "Newly listed" },
  { value: "fee_asc", label: "Fee: low to high" },
  { value: "fee_desc", label: "Fee: high to low" },
  { value: "experience", label: "Most experienced" },
  { value: "distance", label: "Nearest first" },
] as const;

const TYPE_LABELS: Record<string, string> = { clinic: "In-clinic", video: "Video", audio: "Audio", online: "Online" };
const TIME_LABELS: Record<string, string> = { morning: "Morning", afternoon: "Afternoon", evening: "Evening" };

/** Area text: applied on Enter or when the field loses focus (not on every keystroke). */
function AreaInput({ value, disabled, city, onCommit }: { value: string; disabled: boolean; city: string; onCommit: (v: string) => void }) {
  const ref = useDiscovery();
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setDraft(value);
  }
  const commit = () => draft.trim() !== value && onCommit(draft.trim());
  const areas = city ? (ref?.areas[city] ?? []) : [];
  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); commit(); }}>
      <Field label="Area" htmlFor="f-area" hint={disabled ? "Not used for online consultations" : "e.g. DHA, F-10, Gulberg"}>
        <Input id="f-area" list="f-areas" maxLength={120} value={draft} disabled={disabled} placeholder="Any area" enterKeyHint="search"
          onChange={(e) => setDraft(e.target.value)} onBlur={commit} />
        <datalist id="f-areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>
      </Field>
    </form>
  );
}

function DoctorSearch() {
  const router = useRouter();
  const params = useSearchParams();
  const ref = useDiscovery();
  const get = (k: string) => params.get(k) ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const type = get("type");
  const online = type === "video" || type === "audio" || type === "online";
  const requestKey = params.toString();

  const [result, setResult] = useState<{ key: string; data?: DoctorList; error?: string } | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [locating, setLocating] = useState<string | null>(null);
  const [facility, setFacility] = useState<FacilitySummary | null>(null);

  /** The current URL with some params changed (empty = removed); always back to page 1. */
  const hrefWith = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    return `/doctors${next.size ? `?${next}` : ""}`;
  };
  const setFilter = (changes: Record<string, string>) => router.push(hrefWith(changes), { scroll: false });

  // "near me" (from the search bar or the button): ask the browser where the patient is. The
  // position is only sent with this search; MedConnect doesn't keep it.
  const wantsNear = params.get("near") === "1";
  function locate() {
    if (!("geolocation" in navigator)) {
      setLocating("Your browser can't share your location.");
      return;
    }
    setLocating("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(null);
        router.replace(hrefWith({
          near: "", lat: pos.coords.latitude.toFixed(5), lng: pos.coords.longitude.toFixed(5), sort: get("sort") || "distance",
        }), { scroll: false });
      },
      () => {
        setLocating("We couldn't get your location. Choose a city and area instead.");
        router.replace(hrefWith({ near: "" }), { scroll: false });
      },
      { timeout: 10000, maximumAge: 300000 },
    );
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- asks the browser once per "near me"
    if (wantsNear) locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsNear]);

  useEffect(() => {
    if (wantsNear) return;
    let cancelled = false;
    const query = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) });
    for (const k of FILTER_KEYS) {
      const v = params.get(k);
      if (!v) continue;
      if (online && (k === "city" || k === "area")) continue;
      if (k === "on" && params.get("available") !== "date") continue;
      query.set(k, v);
    }
    if (params.get("type") === "") query.delete("type");
    api<DoctorList>(`/doctors?${query}`, { auth: false })
      .then((data) => !cancelled && setResult({ key: requestKey, data }))
      .catch((e) => !cancelled && setResult({ key: requestKey, error: messageOf(e) }));
    return () => {
      cancelled = true;
    };
  }, [params, page, online, requestKey, wantsNear]);

  const facilityId = get("facility_id");
  useEffect(() => {
    if (!facilityId) return;
    let cancelled = false;
    api<FacilitySummary>(`/facilities/${facilityId}`, { auth: false })
      .then((f) => !cancelled && setFacility(f))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [facilityId]);

  const current = result?.key === requestKey ? result : null;
  const context = current?.data?.context ?? null;
  const totalPages = current?.data ? Math.max(1, Math.ceil(current.data.total / PAGE_SIZE)) : 1;

  const label = (key: string, value: string): string => {
    const find = (list: { slug: string; name: string }[] | undefined) => list?.find((x) => x.slug === value)?.name ?? value;
    switch (key) {
      case "name": return `Name: ${value}`;
      case "specialty": return value;
      case "condition": return `Condition: ${find(ref?.conditions)}`;
      case "symptom": return `Symptom: ${find(ref?.symptoms)}`;
      case "treatment": return `Treatment: ${find(ref?.treatments)}`;
      case "type": return TYPE_LABELS[value] ?? value;
      case "gender": return value === "female" ? "Female doctor" : "Male doctor";
      case "available": return AVAILABILITY.find((a) => a.value === value)?.label ?? value;
      case "time_of_day": return TIME_LABELS[value] ?? value;
      case "min_fee": return `From Rs ${Number(value).toLocaleString("en-PK")}`;
      case "max_fee": return `Up to Rs ${Number(value).toLocaleString("en-PK")}`;
      case "min_experience": return `${value}+ years`;
      case "min_rating": return `${value}★ and up`;
      case "facility_id": return facility ? facility.name : "Hospital / clinic";
      case "lat": return "Near me";
      default: return value;
    }
  };
  const chips = FILTER_KEYS.filter((k) => k !== "sort" && k !== "on" && k !== "lng" && params.get(k)).map((k) => ({ key: k, value: get(k) }));
  const clearAll = hrefWith({ q: "", ...Object.fromEntries(FILTER_KEYS.map((k) => [k, ""])) });

  const pageHref = (p: number) => {
    const next = new URLSearchParams(params.toString());
    next.set("page", String(p));
    return `/doctors?${next}`;
  };

  const points = useMemo<MapPoint[]>(
    () =>
      (current?.data?.items ?? []).flatMap((d) => {
        const f = d.matched?.facility ?? d.options?.find((o) => o.facility)?.facility ?? null;
        return f && f.latitude !== null && f.longitude !== null
          ? [{ lat: f.latitude, lng: f.longitude, label: doctorName(d) || "Doctor", sub: f.name, href: `/doctors/${d.id}` }]
          : [];
      }),
    [current],
  );
  const you: [number, number] | null = params.get("lat") && params.get("lng") ? [Number(params.get("lat")), Number(params.get("lng"))] : null;

  const title = context?.name
    ? `Doctors for ${context.name.toLowerCase()}`
    : get("specialty")
      ? ref?.specialties.find((s) => s.name === get("specialty"))?.plural ?? get("specialty")
      : facility && facilityId
        ? `Doctors at ${facility.name}`
        : "Find a doctor";

  return (
    <Container className="py-10">
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">{title}</h1>
      <div className="mt-6 max-w-2xl">
        <SearchBar key={get("q")} initialQuery={get("q")} size="md" />
      </div>

      {context?.emergency_message && (
        <div className="mt-5" role="alert">
          <div className="rounded-xl border-2 border-red-300 bg-red-50 p-4 text-red-900">
            <p className="font-bold">If this could be an emergency, don&apos;t wait for an appointment</p>
            <p className="mt-1">{context.emergency_message}</p>
          </div>
        </div>
      )}
      {context && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          <p>
            Doctors who usually see people for <span className="font-semibold text-ink">{context.name?.toLowerCase()}</span>:{" "}
            {context.specialties.map((s, i) => (
              <span key={s}>
                {i > 0 && ", "}
                <Link href={`/doctors?specialty=${encodeURIComponent(s)}`} className="font-medium text-brand-700 hover:underline">{s}</Link>
              </span>
            ))}
            {context.kind !== "symptom" && " — and doctors who list it on their profile."}
          </p>
          {context.disclaimer && <p className="mt-1 text-slate-500">{context.disclaimer}</p>}
        </div>
      )}

      {chips.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-2" aria-label="Active filters">
          {chips.map((c) => (
            <Link key={c.key} href={hrefWith(c.key === "lat" ? { lat: "", lng: "", sort: get("sort") === "distance" ? "" : get("sort") } : { [c.key]: "", ...(c.key === "available" ? { on: "" } : {}) })}
              scroll={false} className="rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-800 ring-1 ring-brand-200 hover:bg-brand-100"
              aria-label={`Remove filter ${label(c.key, c.value)}`}>
              {label(c.key, c.value)} ×
            </Link>
          ))}
          <Link href={clearAll} scroll={false} className="text-sm font-semibold text-brand-700 hover:underline">Clear all</Link>
        </div>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={locate} disabled={online}>📍 Doctors near me</Button>
        <Button variant="secondary" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen} aria-controls="search-filters" className="md:hidden">
          {filtersOpen ? "Hide filters" : `Filters${chips.length ? ` (${chips.length})` : ""}`}
        </Button>
        <Button variant="secondary" onClick={() => setShowMap((m) => !m)} aria-pressed={showMap}>{showMap ? "Hide map" : "Show on map"}</Button>
        <ButtonLink href="/hospitals" variant="ghost">Browse hospitals &amp; clinics</ButtonLink>
      </div>
      {locating && <p className="mt-2 text-sm text-slate-600" role="status">{locating}</p>}

      <section id="search-filters" aria-label="Filters"
        className={`${filtersOpen ? "grid" : "hidden"} mt-4 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 md:grid lg:grid-cols-4`}>
        <Field label="Specialty" htmlFor="f-specialty">
          <Select id="f-specialty" value={get("specialty")} onChange={(e) => setFilter({ specialty: e.target.value })}>
            <option value="">All specialties</option>
            {(ref?.specialties ?? []).map((s) => <option key={s.slug} value={s.name}>{s.name}</option>)}
          </Select>
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink">Consultation</legend>
          <div className="inline-flex flex-wrap rounded-lg border border-slate-300 p-0.5">
            {TYPES.map((t) => (
              <label key={t.value} className={`cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-700 ${type === t.value || (t.value === "" && !type) ? "bg-brand-700 text-white" : "text-ink hover:bg-slate-50"}`}>
                <input type="radio" name="consultation-type" value={t.value} checked={type === t.value} onChange={() => setFilter({ type: t.value })} className="sr-only" />
                {t.label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="City" htmlFor="f-city" hint={online ? "Not used for online consultations" : undefined}>
          <Select id="f-city" value={get("city")} disabled={online} onChange={(e) => setFilter({ city: e.target.value })}>
            <option value="">All cities</option>
            {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Field>
        <AreaInput value={get("area")} city={get("city")} disabled={online} onCommit={(v) => setFilter({ area: v })} />
        <div className="space-y-2">
          <Field label="Availability" htmlFor="f-available">
            <Select id="f-available" value={get("available")} onChange={(e) => setFilter({ available: e.target.value, on: e.target.value === "date" ? get("on") || clinicToday() : "" })}>
              {AVAILABILITY.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </Select>
          </Field>
          {get("available") === "date" && (
            <Input id="f-on" aria-label="Date" type="date" min={clinicToday()} value={get("on")} onChange={(e) => e.target.value && setFilter({ on: e.target.value })} />
          )}
        </div>
        <Field label="Time of day" htmlFor="f-time">
          <Select id="f-time" value={get("time_of_day")} onChange={(e) => setFilter({ time_of_day: e.target.value })}>
            <option value="">Any time of day</option>
            <option value="morning">Morning (before 12)</option>
            <option value="afternoon">Afternoon (12–5)</option>
            <option value="evening">Evening (after 5)</option>
          </Select>
        </Field>
        <Field label="Doctor" htmlFor="f-gender">
          <Select id="f-gender" value={get("gender")} onChange={(e) => setFilter({ gender: e.target.value })}>
            <option value="">Female or male</option>
            <option value="female">Female doctor</option>
            <option value="male">Male doctor</option>
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Fee from" htmlFor="f-min-fee">
            <Select id="f-min-fee" value={get("min_fee")} onChange={(e) => setFilter({ min_fee: e.target.value })}>
              <option value="">Any</option>
              {[500, 1000, 1500, 2000, 3000].map((f) => <option key={f} value={f}>Rs {f.toLocaleString("en-PK")}</option>)}
            </Select>
          </Field>
          <Field label="Fee up to" htmlFor="f-max-fee">
            <Select id="f-max-fee" value={get("max_fee")} onChange={(e) => setFilter({ max_fee: e.target.value })}>
              <option value="">Any</option>
              {[1000, 1500, 2000, 3000, 5000].map((f) => <option key={f} value={f}>Rs {f.toLocaleString("en-PK")}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Experience" htmlFor="f-exp">
          <Select id="f-exp" value={get("min_experience")} onChange={(e) => setFilter({ min_experience: e.target.value })}>
            <option value="">Any</option>
            {[5, 10, 15, 20].map((y) => <option key={y} value={y}>{y}+ years</option>)}
          </Select>
        </Field>
        <Field label="Patient rating" htmlFor="f-rating">
          <Select id="f-rating" value={get("min_rating")} onChange={(e) => setFilter({ min_rating: e.target.value })}>
            <option value="">Any</option>
            {[3, 4, 4.5].map((r) => <option key={r} value={r}>{r}★ and up</option>)}
          </Select>
        </Field>
        <Field label="Sort by" htmlFor="f-sort">
          <Select id="f-sort" value={get("sort")} onChange={(e) => (e.target.value === "distance" && !you ? locate() : setFilter({ sort: e.target.value }))}>
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </Select>
        </Field>
      </section>
      <p className="mt-2 text-xs text-slate-500">Every doctor listed is PMDC-verified by MedConnect.</p>

      {showMap && (
        <div className="mt-6">
          {points.length > 0 || you ? <PointsMap points={points} you={you} /> : <p className="text-sm text-slate-600">None of these doctors&apos; clinics has a map pin yet.</p>}
        </div>
      )}

      <div className="mt-8">
        {!current && <p className="text-slate-500">Searching…</p>}
        {current?.error && <Alert tone="error">{current.error}</Alert>}
        {current?.data && (
          <>
            <p className="mb-4 text-sm text-slate-600" aria-live="polite">
              {current.data.total} doctor{current.data.total === 1 ? "" : "s"} found
            </p>
            {current.data.items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">
                <p className="text-lg font-semibold text-ink">No doctors match these filters</p>
                <p className="mt-2 text-slate-600">Try widening them: another day, all areas of the city, or an online consultation.</p>
                {chips.length > 0 && <ButtonLink href={clearAll} scroll={false} variant="secondary" className="mt-4">Clear all filters</ButtonLink>}
              </div>
            ) : (
              <div className="grid gap-4">
                {current.data.items.map((d) => <DoctorCard key={d.id} doctor={d} />)}
              </div>
            )}
            {totalPages > 1 && (
              <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Pagination">
                {page > 1 && <ButtonLink href={pageHref(page - 1)} variant="secondary" size="sm">Previous</ButtonLink>}
                <span className="text-sm text-slate-600">Page {page} of {totalPages}</span>
                {page < totalPages && <ButtonLink href={pageHref(page + 1)} variant="secondary" size="sm">Next</ButtonLink>}
              </nav>
            )}
          </>
        )}
      </div>
    </Container>
  );
}

export default function DoctorsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <DoctorSearch />
    </Suspense>
  );
}
