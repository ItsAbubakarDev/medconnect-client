"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { PointsMap } from "@/components/map";
import { Alert, Button, Container, Field, Input, PageHeader, Select } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { CITIES } from "@/lib/cities";
import type { FacilitySummary } from "@/lib/types";

/** Start from a hospital or clinic: see the doctors who consult there. */
export default function HospitalsPage() {
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [kind, setKind] = useState("");
  const [items, setItems] = useState<FacilitySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      const params = new URLSearchParams({ page_size: "60" });
      if (q.trim()) params.set("q", q.trim());
      if (city) params.set("city", city);
      if (kind) params.set("kind", kind);
      api<{ items: FacilitySummary[] }>(`/facilities?${params}`, { auth: false })
        .then((r) => !cancelled && setItems(r.items))
        .catch((e) => !cancelled && setError(messageOf(e)));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, city, kind]);

  const points = useMemo(
    () => (items ?? []).filter((f) => f.latitude !== null && f.longitude !== null)
      .map((f) => ({ lat: f.latitude!, lng: f.longitude!, label: f.name, sub: `${f.doctor_count} doctor${f.doctor_count === 1 ? "" : "s"}`, href: `/doctors?facility_id=${f.id}` })),
    [items],
  );

  return (
    <Container className="py-10">
      <PageHeader title="Hospitals & clinics" subtitle="Choose a hospital or clinic to see its verified doctors, their fees and free times." />
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Field label="Name" htmlFor="h-q"><Input id="h-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" /></Field>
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
      <div className="mt-4">
        <Button variant="secondary" onClick={() => setShowMap((m) => !m)} aria-pressed={showMap}>{showMap ? "Hide map" : "Show on map"}</Button>
      </div>
      {showMap && <div className="mt-4"><PointsMap points={points} /></div>}
      {error && <div className="mt-4"><Alert tone="error">{error}</Alert></div>}
      {!items && !error && <p className="mt-6 text-slate-500">Loading…</p>}
      {items && items.length === 0 && <p className="mt-6 text-slate-600">No hospitals or clinics match.</p>}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items?.map((f) => (
          <Link key={f.id} href={`/doctors?facility_id=${f.id}`} className="rounded-xl border border-slate-200 bg-white p-4 hover:border-brand-600 hover:bg-brand-50">
            <span className="block font-semibold text-ink">{f.name}</span>
            <span className="mt-0.5 block text-sm text-slate-600">{f.kind === "hospital" ? "Hospital" : "Clinic"} · {[f.area, f.city].filter(Boolean).join(", ")}</span>
            <span className="mt-2 block text-sm font-medium text-brand-700">{f.doctor_count} doctor{f.doctor_count === 1 ? "" : "s"} →</span>
          </Link>
        ))}
      </div>
    </Container>
  );
}
