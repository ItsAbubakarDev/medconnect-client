"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { api } from "@/lib/api";
import { doctorName } from "@/lib/format";
import type { DoctorPublic, HomeSections } from "@/lib/types";

import { DoctorPhoto, VerifiedBadge } from "./doctor-card";
import { RatingBadge } from "./rating";
import { Container } from "./ui";

/** The eight ways into the same search (brief §4.2). */
export const ROUTES = [
  { href: "/specialties", title: "By specialty", text: "Find a specialist" },
  { href: "/symptoms", title: "By symptoms", text: "Search what you are experiencing" },
  { href: "/conditions", title: "By disease", text: "Find doctors for a condition" },
  { href: "/doctors?near=1", title: "By location", text: "Find doctors nearby" },
  { href: "/hospitals", title: "By hospital", text: "Browse hospital doctors" },
  { href: "/treatments", title: "By treatment", text: "Find a relevant provider" },
  { href: "/doctors?available=today&sort=earliest", title: "By availability", text: "Find a convenient time" },
  { href: "/doctors#doctor-search", title: "By doctor name", text: "Find a specific doctor" },
];

export function DiscoveryRoutes() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {ROUTES.map((r) => (
        <Link key={r.title} href={r.href} className="rounded-xl border border-slate-200 bg-white p-4 hover:border-brand-600 hover:bg-brand-50">
          <span className="block font-semibold text-ink">{r.title}</span>
          <span className="mt-0.5 block text-sm text-slate-600">{r.text}</span>
        </Link>
      ))}
    </div>
  );
}

function MiniDoctor({ d }: { d: DoctorPublic }) {
  return (
    <Link href={`/doctors/${d.id}`} className="flex w-64 shrink-0 gap-3 rounded-xl border border-slate-200 bg-white p-4 hover:border-brand-600">
      <DoctorPhoto doctor={d} />
      <span className="min-w-0">
        <span className="block truncate font-semibold text-ink">{doctorName(d)}</span>
        <span className="block truncate text-sm text-brand-700">{d.specialty}</span>
        <span className="mt-1 flex flex-wrap items-center gap-1">
          {d.pmdc_verified && <VerifiedBadge />}
          <RatingBadge average={d.rating_average} count={d.review_count} />
        </span>
      </span>
    </Link>
  );
}

function DoctorRow({ title, doctors, more }: { title: string; doctors: DoctorPublic[]; more: string }) {
  if (doctors.length === 0) return null;
  return (
    <section className="mt-10">
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-xl font-bold text-ink">{title}</h2>
        <Link href={more} className="text-sm font-semibold text-brand-700 hover:underline">See all</Link>
      </div>
      <div className="mt-4 flex gap-3 overflow-x-auto pb-2">{doctors.map((d) => <MiniDoctor key={d.id} d={d} />)}</div>
    </section>
  );
}

export function HomeSectionsView() {
  const [data, setData] = useState<HomeSections | null>(null);
  useEffect(() => {
    let cancelled = false;
    api<HomeSections>("/discovery/home", { auth: false })
      .then((d) => !cancelled && setData(d))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data) return <Container className="py-12"><p className="text-slate-500">Loading…</p></Container>;
  return (
    <Container className="py-12">
      <section>
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-2xl font-bold text-ink">Top specialties</h2>
          <Link href="/specialties" className="text-sm font-semibold text-brand-700 hover:underline">All specialties</Link>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {data.top_specialties.map((s) => (
            <Link key={s.slug} href={`/doctors?specialty=${encodeURIComponent(s.name)}`}
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 hover:border-brand-600 hover:bg-brand-50">
              <span className="block font-medium text-ink">{s.name}</span>
              <span className="block text-xs text-slate-500">{s.description}</span>
            </Link>
          ))}
        </div>
      </section>
      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section>
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-xl font-bold text-ink">Common symptoms</h2>
            <Link href="/symptoms" className="text-sm font-semibold text-brand-700 hover:underline">All symptoms</Link>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {data.common_symptoms.map((s) => (
              <Link key={s.slug} href={`/doctors?symptom=${s.slug}`} className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-ink hover:border-brand-600">{s.name}</Link>
            ))}
          </div>
        </section>
        <section>
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-xl font-bold text-ink">Popular conditions</h2>
            <Link href="/conditions" className="text-sm font-semibold text-brand-700 hover:underline">All conditions</Link>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {data.popular_conditions.map((c) => (
              <Link key={c.slug} href={`/doctors?condition=${c.slug}`} className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-ink hover:border-brand-600">{c.name}</Link>
            ))}
          </div>
        </section>
      </div>
      <DoctorRow title="Highly rated doctors" doctors={data.highly_rated} more="/doctors?sort=rating&min_rating=4" />
      <DoctorRow title="Available today" doctors={data.available_today} more="/doctors?available=today&sort=earliest" />
      <DoctorRow title="Online consultations this week" doctors={data.online_now} more="/doctors?type=video&available=week" />
      <DoctorRow title="Most booked" doctors={data.most_booked} more="/doctors?sort=popular" />
      <DoctorRow title="Newly listed verified doctors" doctors={data.newly_verified} more="/doctors?sort=newest" />
      <section className="mt-10 rounded-xl border border-slate-200 bg-slate-50 p-5">
        <h2 className="font-semibold text-ink">Doctors near you</h2>
        <p className="mt-1 text-sm text-slate-600">Share your location to see doctors whose clinics are closest (used for that search only).</p>
        <Link href="/doctors?near=1" className="mt-3 inline-block font-semibold text-brand-700 hover:underline">Find doctors near me →</Link>
      </section>
    </Container>
  );
}
