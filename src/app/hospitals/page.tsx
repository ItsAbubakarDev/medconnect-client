"use client";

import { Building2, Hospital, Map, MapPin, Search, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { PointsMap } from "@/components/map";
import { Alert, Button, ButtonLink, Container, EmptyState, ErrorState, Field, Input, PageHeader, Select, Card } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { CITIES } from "@/lib/cities";
import type { FacilitySummary } from "@/lib/types";

function FacilitySkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading hospitals and clinics">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-5" aria-hidden>
          <div className="flex gap-3">
            <div className="skeleton size-11 shrink-0 rounded-card-sm" />
            <div className="min-w-0 flex-1 space-y-2 pt-1">
              <div className="skeleton h-4 w-3/4" />
              <div className="skeleton h-3.5 w-1/2" />
            </div>
          </div>
          <div className="skeleton h-3.5 w-1/3" />
          <div className="skeleton h-11 w-full" />
        </div>
      ))}
    </div>
  );
}

/** Start from a hospital or clinic: see the doctors who consult there. */
export default function HospitalsPage() {
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [kind, setKind] = useState("");
  const [items, setItems] = useState<FacilitySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      const params = new URLSearchParams({ page_size: "60" });
      if (q.trim()) params.set("q", q.trim());
      if (city) params.set("city", city);
      if (kind) params.set("kind", kind);
      // A new search starts clean: an earlier failure must not stay on screen once this one works.
      setError(null);
      api<{ items: FacilitySummary[] }>(`/facilities?${params}`, { auth: false })
        .then((r) => !cancelled && setItems(r.items))
        .catch((e) => !cancelled && setError(messageOf(e)));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, city, kind, attempt]);

  function retry() {
    setItems(null);
    setError(null);
    setAttempt((n) => n + 1);
  }

  const points = useMemo(
    () => (items ?? []).filter((f) => f.latitude !== null && f.longitude !== null)
      .map((f) => ({ lat: f.latitude!, lng: f.longitude!, label: f.name, sub: `${f.doctor_count} doctor${f.doctor_count === 1 ? "" : "s"}`, href: `/doctors?facility_id=${f.id}` })),
    [items],
  );
  const filtered = Boolean(q.trim() || city || kind);

  return (
    <Container className="py-8 lg:py-10">
      <PageHeader
        title="Hospitals & clinics"
        subtitle="Choose a hospital or clinic to see its verified doctors, their fees and free times."
        actions={
          <Button variant="secondary" onClick={() => setShowMap((m) => !m)} aria-pressed={showMap} icon={<Map aria-hidden />}>
            {showMap ? "Hide map" : "Show on map"}
          </Button>
        }
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-3" role="search" aria-label="Filter hospitals and clinics">
        <Field label="Name" htmlFor="h-q">
          <div className="relative">
            <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-5 text-slate-400" aria-hidden />
            <Input id="h-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" className="ps-11" />
          </div>
        </Field>
        <Field label="City" htmlFor="h-city">
          <Select id="h-city" value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">All cities</option>
            {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Type" htmlFor="h-kind">
          <Select id="h-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Hospitals and clinics</option>
            <option value="hospital">Hospitals</option>
            <option value="clinic">Clinics</option>
          </Select>
        </Field>
      </div>

      {showMap && (
        <div className="mt-6">
          {points.length > 0 ? (
            <PointsMap points={points} />
          ) : (
            <Alert tone="info">None of these hospitals or clinics has a map pin yet.</Alert>
          )}
        </div>
      )}

      <div className="mt-6">
        {error ? (
          <ErrorState title="Hospitals couldn't be loaded" message={error} onRetry={retry} />
        ) : !items ? (
          <FacilitySkeleton />
        ) : items.length === 0 ? (
          <EmptyState
            title="No hospitals or clinics match"
            illustration="hospital"
            action={
              filtered ? (
                <Button variant="secondary" onClick={() => { setQ(""); setCity(""); setKind(""); }}>Clear filters</Button>
              ) : undefined
            }
          >
            Try another name, city or type.
          </EmptyState>
        ) : (
          <>
            <p className="mb-4 text-sm text-slate-600" aria-live="polite">
              {items.length} {kind === "hospital" ? "hospital" : kind === "clinic" ? "clinic" : "place"}{items.length === 1 ? "" : "s"} found
            </p>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((f) => {
                const Icon = f.kind === "hospital" ? Hospital : Building2;
                return (
                  <Card key={f.id} as="li" interactive padding="sm" className="flex flex-col gap-4 sm:p-5">
                    <div className="flex gap-3">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-card-sm bg-brand-50 text-brand-700" aria-hidden>
                        <Icon className="size-5.5" strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2 className="text-h4 break-words">{f.name}</h2>
                        <p className="text-sm text-slate-500">{f.kind === "hospital" ? "Hospital" : "Clinic"}</p>
                      </div>
                    </div>
                    <div className="grid gap-1.5 text-sm text-slate-600">
                      <span className="flex items-start gap-1.5">
                        <MapPin className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
                        <span className="min-w-0 break-words">{[f.area, f.city].filter(Boolean).join(", ")}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Users className="size-4 shrink-0 text-slate-400" aria-hidden />
                        <span>{f.doctor_count} doctor{f.doctor_count === 1 ? "" : "s"}</span>
                      </span>
                    </div>
                    <ButtonLink href={`/doctors?facility_id=${f.id}`} variant="outline" className="mt-auto w-full">
                      View doctors
                    </ButtonLink>
                  </Card>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </Container>
  );
}
