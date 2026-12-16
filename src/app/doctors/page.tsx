"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, LocateFixed, Map, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

import { DoctorCard } from "@/components/doctor-card";
import { PointsMap } from "@/components/map";
import type { MapPoint } from "@/components/map";
import { SearchBar } from "@/components/search-bar";
import {
  Alert,
  Button,
  ButtonLink,
  Chip,
  Container,
  Drawer,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  PageLoading,
  Pagination,
  SegmentedControl,
  Select,
  SkeletonList,
  cx,
} from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { CITIES } from "@/lib/cities";
import { useDiscovery } from "@/lib/discovery";
import { clinicToday, doctorName } from "@/lib/format";
import type { DiscoveryReference, DoctorList, FacilitySummary } from "@/lib/types";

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
function AreaInput({ id, value, disabled, city, onCommit }: { id: string; value: string; disabled: boolean; city: string; onCommit: (v: string) => void }) {
  const discovery = useDiscovery();
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setDraft(value);
  }
  const commit = () => draft.trim() !== value && onCommit(draft.trim());
  const areas = city ? (discovery?.areas[city] ?? []) : [];
  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); commit(); }}>
      <Field label="Area" htmlFor={id} hint={disabled ? "Not used for online consultations" : "e.g. DHA, F-10, Gulberg"}>
        <Input id={id} list={`${id}-list`} maxLength={120} value={draft} disabled={disabled} placeholder="Any area" enterKeyHint="search"
          onChange={(e) => setDraft(e.target.value)} onBlur={commit} />
        <datalist id={`${id}-list`}>{areas.map((a) => <option key={a} value={a} />)}</datalist>
      </Field>
    </form>
  );
}

/**
 * The filter fields. Rendered twice (desktop sidebar and the phone drawer), so every id is
 * prefixed to stay unique when both are in the DOM.
 */
function FilterFields({
  idBase,
  get,
  type,
  online,
  discovery,
  setFilter,
}: {
  idBase: string;
  get: (k: string) => string;
  type: string;
  online: boolean;
  discovery: DiscoveryReference | null;
  setFilter: (changes: Record<string, string>) => void;
}) {
  const id = (k: string) => `${idBase}-${k}`;
  return (
    <div className="grid gap-4">
      <Field label="Specialty" htmlFor={id("specialty")}>
        <Select id={id("specialty")} value={get("specialty")} onChange={(e) => setFilter({ specialty: e.target.value })}>
          <option value="">All specialties</option>
          {(discovery?.specialties ?? []).map((s) => <option key={s.slug} value={s.name}>{s.name}</option>)}
        </Select>
      </Field>
      <div className="space-y-1.5">
        <p className="text-sm font-semibold text-ink">Consultation</p>
        <SegmentedControl<string>
          label="Consultation type"
          options={TYPES.map((t) => ({ value: t.value, label: t.label }))}
          value={TYPES.some((t) => t.value === type) ? type : ""}
          onChange={(v) => setFilter({ type: v })}
        />
      </div>
      <Field label="City" htmlFor={id("city")} hint={online ? "Not used for online consultations" : undefined}>
        <Select id={id("city")} value={get("city")} disabled={online} onChange={(e) => setFilter({ city: e.target.value })}>
          <option value="">All cities</option>
          {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
      </Field>
      <AreaInput id={id("area")} value={get("area")} city={get("city")} disabled={online} onCommit={(v) => setFilter({ area: v })} />
      <div className="space-y-2">
        <Field label="Availability" htmlFor={id("available")}>
          <Select id={id("available")} value={get("available")} onChange={(e) => setFilter({ available: e.target.value, on: e.target.value === "date" ? get("on") || clinicToday() : "" })}>
            {AVAILABILITY.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </Select>
        </Field>
        {get("available") === "date" && (
          <Input id={id("on")} aria-label="Date" type="date" min={clinicToday()} value={get("on")} onChange={(e) => e.target.value && setFilter({ on: e.target.value })} />
        )}
      </div>
      <Field label="Time of day" htmlFor={id("time")}>
        <Select id={id("time")} value={get("time_of_day")} onChange={(e) => setFilter({ time_of_day: e.target.value })}>
          <option value="">Any time of day</option>
          <option value="morning">Morning (before 12)</option>
          <option value="afternoon">Afternoon (12–5)</option>
          <option value="evening">Evening (after 5)</option>
        </Select>
      </Field>
      <Field label="Doctor" htmlFor={id("gender")}>
        <Select id={id("gender")} value={get("gender")} onChange={(e) => setFilter({ gender: e.target.value })}>
          <option value="">Female or male</option>
          <option value="female">Female doctor</option>
          <option value="male">Male doctor</option>
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Fee from" htmlFor={id("min-fee")}>
          <Select id={id("min-fee")} value={get("min_fee")} onChange={(e) => setFilter({ min_fee: e.target.value })}>
            <option value="">Any</option>
            {[500, 1000, 1500, 2000, 3000].map((f) => <option key={f} value={f}>Rs {f.toLocaleString("en-PK")}</option>)}
          </Select>
        </Field>
        <Field label="Fee up to" htmlFor={id("max-fee")}>
          <Select id={id("max-fee")} value={get("max_fee")} onChange={(e) => setFilter({ max_fee: e.target.value })}>
            <option value="">Any</option>
            {[1000, 1500, 2000, 3000, 5000].map((f) => <option key={f} value={f}>Rs {f.toLocaleString("en-PK")}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Experience" htmlFor={id("exp")}>
        <Select id={id("exp")} value={get("min_experience")} onChange={(e) => setFilter({ min_experience: e.target.value })}>
          <option value="">Any</option>
          {[5, 10, 15, 20].map((y) => <option key={y} value={y}>{y}+ years</option>)}
        </Select>
      </Field>
      <Field label="Patient rating" htmlFor={id("rating")}>
        <Select id={id("rating")} value={get("min_rating")} onChange={(e) => setFilter({ min_rating: e.target.value })}>
          <option value="">Any</option>
          {[3, 4, 4.5].map((r) => <option key={r} value={r}>{r}★ and up</option>)}
        </Select>
      </Field>
    </div>
  );
}

function DoctorSearch() {
  const router = useRouter();
  const params = useSearchParams();
  const discovery = useDiscovery();
  const get = (k: string) => params.get(k) ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const type = get("type");
  const online = type === "video" || type === "audio" || type === "online";
  const requestKey = params.toString();

  const [result, setResult] = useState<{ key: string; data?: DoctorList; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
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
  // position is only sent with this search; Hamara Doctor doesn't keep it.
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
  }, [params, page, online, requestKey, wantsNear, attempt]);

  /** Runs the same search again after a failure (the skeleton shows meanwhile). */
  function retry() {
    setResult(null);
    setAttempt((n) => n + 1);
  }

  const facilityId = get("facility_id");
  useEffect(() => {
    if (!facilityId) return;
    let cancelled = false;
    api<FacilitySummary>(`/facilities/${facilityId}`, { auth: false })
      .then((f) => !cancelled && setFacility(f))
      .catch(() => {}); // only used for the title and chip label; the search itself still runs
    return () => {
      cancelled = true;
    };
  }, [facilityId]);

  const current = result?.key === requestKey ? result : null;
  const context = current?.data?.context ?? null;
  const total = current?.data?.total ?? 0;
  const totalPages = current?.data ? Math.max(1, Math.ceil(current.data.total / PAGE_SIZE)) : 1;

  const label = (key: string, value: string): string => {
    const find = (list: { slug: string; name: string }[] | undefined) => list?.find((x) => x.slug === value)?.name ?? value;
    switch (key) {
      case "name": return `Name: ${value}`;
      case "specialty": return value;
      case "condition": return `Condition: ${find(discovery?.conditions)}`;
      case "symptom": return `Symptom: ${find(discovery?.symptoms)}`;
      case "treatment": return `Treatment: ${find(discovery?.treatments)}`;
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
  const removeChipHref = (key: string) =>
    hrefWith(key === "lat" ? { lat: "", lng: "", sort: get("sort") === "distance" ? "" : get("sort") } : { [key]: "", ...(key === "available" ? { on: "" } : {}) });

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
      ? discovery?.specialties.find((s) => s.name === get("specialty"))?.plural ?? get("specialty")
      : facility && facilityId
        ? `Doctors at ${facility.name}`
        : "Find a doctor";
  const countText = current?.data ? `${total} doctor${total === 1 ? "" : "s"} found` : null;
  const rangeText = current?.data && total > 0 ? `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, total)} of ${total}` : null;

  const filterFields = (idBase: string) => <FilterFields idBase={idBase} get={get} type={type} online={online} discovery={discovery} setFilter={setFilter} />;

  const sortSelect = (
    <Select
      id="results-sort"
      aria-label="Sort results"
      value={get("sort")}
      className="min-w-44"
      onChange={(e) => (e.target.value === "distance" && !you ? locate() : setFilter({ sort: e.target.value }))}
    >
      {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
    </Select>
  );

  return (
    <Container className="py-8 lg:py-10">
      <PageHeader title={title} subtitle={countText ?? "Compare PMDC-verified doctors by specialty, fee and free times."} />

      <div className="mt-6 flex flex-col gap-3">
        <div className="max-w-2xl">
          <SearchBar key={get("q")} initialQuery={get("q")} size="md" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={locate} disabled={online} icon={<LocateFixed aria-hidden />}>
            Doctors near me
          </Button>
          <ButtonLink href="/hospitals" variant="ghost" size="sm" icon={<Building2 aria-hidden />}>
            Browse hospitals &amp; clinics
          </ButtonLink>
        </div>
        {locating && <p className="text-sm text-slate-600" role="status">{locating}</p>}
      </div>

      {context?.emergency_message && (
        <Alert tone="error" className="mt-5" title="If this could be an emergency, don't wait for an appointment">
          {context.emergency_message}
        </Alert>
      )}
      {context && (
        <div className="mt-4 rounded-card-sm border border-line bg-surface-tint px-4 py-3 text-sm text-slate-700">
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

      <div className="mt-6 lg:grid lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start lg:gap-8">
        {/* Desktop filters */}
        <aside className="hidden lg:block" aria-label="Filters">
          <div className="sticky top-[calc(var(--header-h)+1rem)] max-h-[calc(100dvh-var(--header-h)-2rem)] overflow-y-auto rounded-card border border-line bg-surface p-5 shadow-card">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-h4 flex items-center gap-2">
                <SlidersHorizontal className="size-5 text-brand-700" aria-hidden />
                Filters
              </h2>
              {chips.length > 0 && (
                <Link href={clearAll} scroll={false} className="text-sm font-semibold text-brand-700 hover:underline">Clear all</Link>
              )}
            </div>
            {filterFields("f")}
          </div>
        </aside>

        {/* Results */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600" aria-live="polite">
              {rangeText ?? countText ?? "Searching…"}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                className="lg:hidden"
                onClick={() => setFiltersOpen(true)}
                aria-expanded={filtersOpen}
                icon={<SlidersHorizontal aria-hidden />}
              >
                Filters
                {chips.length > 0 && (
                  <span className="rounded-pill bg-brand-700 px-1.5 py-0.5 text-xs text-white tabular-nums" aria-label={`${chips.length} active`}>{chips.length}</span>
                )}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setShowMap((m) => !m)} aria-pressed={showMap} icon={<Map aria-hidden />}>
                {showMap ? "Hide map" : "Show on map"}
              </Button>
              <div className="flex items-center gap-2">
                <label htmlFor="results-sort" className="hidden text-sm text-slate-600 sm:block">Sort</label>
                {sortSelect}
              </div>
            </div>
          </div>

          {chips.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Active filters">
              {chips.map((c) => (
                <Chip key={c.key} active removeLabel="Remove filter" onRemove={() => router.push(removeChipHref(c.key), { scroll: false })}>
                  {label(c.key, c.value)}
                </Chip>
              ))}
              <Link href={clearAll} scroll={false} className="text-sm font-semibold text-brand-700 hover:underline">Clear all</Link>
            </div>
          )}

          <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="size-4 shrink-0 text-success-600" aria-hidden />
            Every doctor listed is PMDC-verified by Hamara Doctor.
          </p>

          {showMap && (
            <div className="mt-4">
              {points.length > 0 || you ? (
                <PointsMap points={points} you={you} />
              ) : (
                <Alert tone="info">None of these doctors&apos; clinics has a map pin yet.</Alert>
              )}
            </div>
          )}

          <div className={cx("mt-5", !current && "min-h-80")}>
            {!current && <SkeletonList count={5} />}
            {current?.error && <ErrorState title="The search didn't go through" message={current.error} onRetry={retry} />}
            {current?.data && (
              <>
                {current.data.items.length === 0 ? (
                  <EmptyState
                    title="No doctors match these filters"
                    illustration="search"
                    action={chips.length > 0 ? <ButtonLink href={clearAll} scroll={false} variant="secondary">Clear filters</ButtonLink> : undefined}
                  >
                    Try widening them: another day, all areas of the city, or an online consultation.
                  </EmptyState>
                ) : (
                  <div className="grid gap-4">
                    {current.data.items.map((d) => <DoctorCard key={d.id} doctor={d} />)}
                  </div>
                )}
                <Pagination page={page} totalPages={totalPages} hrefFor={pageHref} className="mt-8" />
              </>
            )}
          </div>
        </div>
      </div>

      {filtersOpen && (
        <Drawer
          title="Filters"
          side="bottom"
          onClose={() => setFiltersOpen(false)}
          footer={
            <>
              {chips.length > 0 && (
                <ButtonLink href={clearAll} scroll={false} variant="secondary" className="flex-1" onClick={() => setFiltersOpen(false)}>
                  Clear all
                </ButtonLink>
              )}
              <Button variant="primary" className="flex-1" onClick={() => setFiltersOpen(false)}>
                Show results{countText ? ` (${total})` : ""}
              </Button>
            </>
          }
        >
          {filterFields("fm")}
        </Drawer>
      )}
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
