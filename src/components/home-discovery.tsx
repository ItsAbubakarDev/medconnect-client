"use client";

import Link from "next/link";
import { Activity, ArrowRight, Building2, CalendarClock, ChevronRight, MapPin, Search, Stethoscope, Syringe, UserRoundSearch } from "lucide-react";
import { useEffect, useState } from "react";

import { api, messageOf } from "@/lib/api";
import { doctorName, formatFee } from "@/lib/format";
import type { DoctorPublic, HomeSections } from "@/lib/types";

import { DoctorPhoto, NextAvailableLine, VerifiedBadge } from "./doctor-card";
import { RatingBadge } from "./rating";
import { SpecialtyIcon } from "./specialty-icons";
import { Badge, Button, Card, Chip, Container, ErrorState, ScrollRow, SectionHeading, Skeleton, cx, focusRing } from "./ui";

/** The eight ways into the same search (brief §4.2). */
export const ROUTES = [
  { href: "/specialties", title: "By specialty", text: "Find a specialist", icon: Stethoscope },
  { href: "/symptoms", title: "By symptoms", text: "Search what you are experiencing", icon: Activity },
  { href: "/conditions", title: "By disease", text: "Find doctors for a condition", icon: Syringe },
  { href: "/doctors?near=1", title: "By location", text: "Find doctors nearby", icon: MapPin },
  { href: "/hospitals", title: "By hospital", text: "Browse hospital doctors", icon: Building2 },
  { href: "/treatments", title: "By treatment", text: "Find a relevant provider", icon: Syringe },
  { href: "/doctors?available=today&sort=earliest", title: "By availability", text: "Find a convenient time", icon: CalendarClock },
  { href: "/doctors#doctor-search", title: "By doctor name", text: "Find a specific doctor", icon: UserRoundSearch },
];

export function DiscoveryRoutes() {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {ROUTES.map((r) => {
        const Icon = r.icon;
        return (
          <li key={r.title}>
            <Link
              href={r.href}
              className={cx(
                "group flex h-full flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-card transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-raised",
                focusRing,
              )}
            >
              <span className="flex size-10 items-center justify-center rounded-card-sm bg-brand-50 text-brand-700 transition-colors duration-200 group-hover:bg-brand-600 group-hover:text-white" aria-hidden>
                <Icon className="size-5" strokeWidth={1.75} />
              </span>
              <span>
                <span className="block font-semibold text-ink">{r.title}</span>
                <span className="mt-0.5 block text-sm text-slate-600">{r.text}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function MiniDoctor({ d }: { d: DoctorPublic }) {
  const fee = formatFee(d.display_fee ?? d.consultation_fee);
  return (
    <Link
      href={`/doctors/${d.id}`}
      className={cx(
        "flex w-72 shrink-0 flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-card transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-raised",
        focusRing,
      )}
    >
      <span className="flex items-start gap-3">
        <DoctorPhoto doctor={d} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-ink">{doctorName(d)}</span>
          <span className="block truncate text-sm text-brand-700">{d.specialty ?? "Doctor"}</span>
          {d.qualifications && <span className="block truncate text-xs text-slate-500">{d.qualifications}</span>}
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {d.pmdc_verified && <VerifiedBadge />}
        <span className="whitespace-nowrap">
          <RatingBadge average={d.rating_average} count={d.review_count} />
        </span>
      </span>
      <span className="mt-auto flex items-end justify-between gap-2 border-t border-line pt-3">
        <span className="min-w-0 text-sm">
          <NextAvailableLine doctor={d} />
        </span>
        {fee && <span className="shrink-0 text-sm font-bold text-ink">{fee}</span>}
      </span>
    </Link>
  );
}

function DoctorRow({ title, subtitle, doctors, more }: { title: string; subtitle?: string; doctors: DoctorPublic[]; more: string }) {
  if (doctors.length === 0) return null;
  return (
    <section className="mt-12">
      <SectionHeading title={title} subtitle={subtitle} more={{ href: more, label: "See all" }} />
      <ScrollRow className="mt-5" label={title}>
        {doctors.map((d) => (
          <MiniDoctor key={d.id} d={d} />
        ))}
      </ScrollRow>
    </section>
  );
}

function HomeSkeleton() {
  return (
    <Container className="section-y" aria-busy>
      <div role="status" className="sr-only">
        Loading doctors…
      </div>
      <Skeleton className="h-8 w-56" />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
      <Skeleton className="mt-12 h-8 w-64" />
      <div className="mt-5 flex gap-3 overflow-hidden">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-44 w-72 shrink-0" />
        ))}
      </div>
    </Container>
  );
}

export function HomeSectionsView() {
  const [data, setData] = useState<HomeSections | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    api<HomeSections>("/discovery/home", { auth: false })
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (error && !data) {
    return (
      <Container className="section-y-sm">
        <ErrorState title="We couldn't load doctors right now" message={error} onRetry={() => { setError(null); setAttempt((a) => a + 1); }} />
      </Container>
    );
  }
  if (!data) return <HomeSkeleton />;

  return (
    <Container className="section-y">
      <section>
        <SectionHeading title="Find doctors by specialty" subtitle="The specialties patients look for most." size="lg" more={{ href: "/specialties", label: "All specialties" }} />
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {data.top_specialties.map((s) => (
            <li key={s.slug}>
              <Link
                href={`/doctors?specialty=${encodeURIComponent(s.name)}`}
                className={cx(
                  "group flex h-full items-center gap-3 rounded-card border border-line bg-surface p-3.5 shadow-card transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-raised",
                  focusRing,
                )}
              >
                <SpecialtyIcon name={s.name} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug text-ink">{s.name}</span>
                  <span className="mt-0.5 line-clamp-1 text-xs text-slate-500">{s.description ?? `${s.doctor_count} doctors`}</span>
                </span>
                <ChevronRight className="hidden size-4 shrink-0 text-slate-300 transition-colors group-hover:text-brand-600 sm:block" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-12 grid gap-8 lg:grid-cols-2">
        <section>
          <SectionHeading title="Common symptoms" subtitle="Not sure who to see? Start here." more={{ href: "/symptoms", label: "All symptoms" }} />
          <div className="mt-4 flex flex-wrap gap-2">
            {data.common_symptoms.map((s) => (
              <Chip key={s.slug} href={`/doctors?symptom=${s.slug}`}>
                {s.name}
              </Chip>
            ))}
          </div>
        </section>
        <section>
          <SectionHeading title="Popular conditions" subtitle="Doctors who treat these every day." more={{ href: "/conditions", label: "All conditions" }} />
          <div className="mt-4 flex flex-wrap gap-2">
            {data.popular_conditions.map((c) => (
              <Chip key={c.slug} href={`/doctors?condition=${c.slug}`}>
                {c.name}
              </Chip>
            ))}
          </div>
        </section>
      </div>

      <DoctorRow title="Highly rated doctors" subtitle="Rated by patients after their visits." doctors={data.highly_rated} more="/doctors?sort=rating&min_rating=4" />
      <DoctorRow title="Available today" subtitle="Doctors with an open slot today." doctors={data.available_today} more="/doctors?available=today&sort=earliest" />
      <DoctorRow title="Online consultations this week" subtitle="Video or audio, from home." doctors={data.online_now} more="/doctors?type=video&available=week" />
      <DoctorRow title="Most booked" doctors={data.most_booked} more="/doctors?sort=popular" />
      <DoctorRow title="Newly listed verified doctors" doctors={data.newly_verified} more="/doctors?sort=newest" />

      <Card className="mt-12 flex flex-col gap-4 bg-surface-tint sm:flex-row sm:items-center sm:justify-between" padding="lg">
        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-card-sm bg-brand-100 text-brand-700" aria-hidden>
            <MapPin className="size-6" />
          </span>
          <div>
            <h2 className="text-h4">Doctors near you</h2>
            <p className="mt-1 text-sm text-slate-600">Share your location to see the clinics closest to you. It&apos;s used for that search only and never stored.</p>
          </div>
        </div>
        <Link href="/doctors?near=1" className="shrink-0">
          <Button variant="secondary" trailingIcon={<ArrowRight aria-hidden />} tabIndex={-1}>
            Find doctors near me
          </Button>
        </Link>
      </Card>

      <p className="mt-6 flex items-center gap-2 text-sm text-slate-500">
        <Badge tone="brand" icon={<Search aria-hidden />}>
          Tip
        </Badge>
        You can also type a symptom in Urdu or Roman Urdu in the search box, like &ldquo;bukhar ka doctor&rdquo;.
      </p>
    </Container>
  );
}
