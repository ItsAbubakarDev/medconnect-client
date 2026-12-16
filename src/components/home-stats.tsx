"use client";

import { Building2, MapPin, Stethoscope, Users } from "lucide-react";
import { useEffect, useState } from "react";

import { api } from "@/lib/api";
import { CITIES } from "@/lib/cities";
import { useDiscovery } from "@/lib/discovery";
import type { DoctorList } from "@/lib/types";

import { Skeleton } from "./ui";

/*
 * Live numbers from the API (no made-up marketing figures): verified doctors listed,
 * specialties, hospitals and clinics, and the cities Hamara Doctor covers.
 */
export function HomeStats() {
  const ref = useDiscovery();
  const [doctors, setDoctors] = useState<number | null>(null);
  const [facilities, setFacilities] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<DoctorList>("/doctors?page=1&page_size=1", { auth: false })
      .then((d) => !cancelled && setDoctors(d.total))
      .catch(() => !cancelled && setDoctors(0));
    api<{ total: number }>("/facilities?page=1&page_size=1", { auth: false })
      .then((f) => !cancelled && setFacilities(f.total))
      .catch(() => !cancelled && setFacilities(0));
    return () => {
      cancelled = true;
    };
  }, []);

  const n = (v: number | null) => (v === null ? null : v.toLocaleString("en-PK"));
  const stats = [
    { label: "Verified doctors", value: n(doctors), icon: Stethoscope },
    { label: "Specialties", value: ref ? n(ref.specialties.length) : null, icon: Users },
    { label: "Hospitals & clinics", value: n(facilities), icon: Building2 },
    { label: "Cities", value: n(CITIES.length), icon: MapPin },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {stats.map(({ label, value, icon: Icon }) => (
        <div key={label} className="flex items-center gap-3 rounded-card border border-white/30 bg-white/10 p-4 backdrop-blur-sm">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-card-sm bg-white/15 text-white" aria-hidden>
            <Icon className="size-5" />
          </span>
          <div className="min-w-0">
            <dt className="text-xs font-semibold uppercase tracking-wide text-brand-100">{label}</dt>
            <dd className="text-2xl font-extrabold leading-tight text-white">{value === null || value === "0" ? <Skeleton className="h-7 w-14 bg-white/20" /> : value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
