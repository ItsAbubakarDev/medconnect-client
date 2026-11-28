"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { useDiscovery } from "@/lib/discovery";
import type { DiscoveryReference, RouteItem } from "@/lib/types";

import { Container, Input, PageHeader } from "./ui";

type Kind = "specialties" | "conditions" | "symptoms" | "treatments";

const COPY: Record<Kind, { title: string; subtitle: string; placeholder: string }> = {
  specialties: { title: "All specialties", subtitle: "Choose the kind of doctor you need.", placeholder: "Search specialties, e.g. skin, heart, child" },
  conditions: { title: "Find doctors by disease or condition", subtitle: "Choose a condition to see the specialists who treat it.", placeholder: "Search conditions, e.g. diabetes, migraine" },
  symptoms: { title: "Find doctors by symptom", subtitle: "Not sure who to see? Start from what you're experiencing.", placeholder: "Search symptoms, e.g. fever, back pain" },
  treatments: { title: "Find doctors by treatment or procedure", subtitle: "Choose a treatment to see the doctors who provide it.", placeholder: "Search treatments, e.g. root canal" },
};

function items(ref: DiscoveryReference, kind: Kind) {
  if (kind === "specialties")
    return ref.specialties.map((s) => ({
      key: s.slug, name: s.name, sub: s.description ?? "", href: `/doctors?specialty=${encodeURIComponent(s.name)}`,
      count: s.doctor_count, emergency: false,
    }));
  const param = kind === "conditions" ? "condition" : kind === "symptoms" ? "symptom" : "treatment";
  return (ref[kind] as RouteItem[]).map((x) => ({
    key: x.slug, name: x.name, sub: x.specialties.slice(0, 3).join(", "), href: `/doctors?${param}=${x.slug}`, count: null as number | null,
    emergency: x.emergency,
  }));
}

/** Every specialty / condition / symptom / treatment, searchable, each leading to its doctors. */
export function BrowseList({ kind }: { kind: Kind }) {
  const ref = useDiscovery();
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    if (!ref) return [];
    const needle = q.trim().toLowerCase();
    return items(ref, kind)
      .filter((x) => !needle || x.name.toLowerCase().includes(needle) || x.sub.toLowerCase().includes(needle))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [ref, kind, q]);
  const copy = COPY[kind];
  return (
    <Container className="py-10">
      <PageHeader title={copy.title} subtitle={copy.subtitle} />
      {kind !== "specialties" && (
        <p className="mt-3 text-sm text-slate-500">These suggestions help you find a suitable doctor. They aren&apos;t a diagnosis.</p>
      )}
      <div className="mt-6 max-w-lg">
        <label htmlFor="browse-q" className="sr-only">{copy.placeholder}</label>
        <Input id="browse-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={copy.placeholder} />
      </div>
      {!ref && <p className="mt-6 text-slate-500">Loading…</p>}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((x) => (
          <Link key={x.key} href={x.href} className="rounded-xl border border-slate-200 bg-white p-4 hover:border-brand-600 hover:bg-brand-50">
            <span className="flex items-center justify-between gap-2">
              <span className="font-semibold text-ink">{x.name}</span>
              {x.count !== null && <span className="text-xs text-slate-500">{x.count} doctor{x.count === 1 ? "" : "s"}</span>}
              {x.emergency && <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">Can be urgent</span>}
            </span>
            {x.sub && <span className="mt-1 block text-sm text-slate-600">{x.sub}</span>}
          </Link>
        ))}
      </div>
      {ref && list.length === 0 && <p className="mt-6 text-slate-600">Nothing matches. Try the search bar on the home page.</p>}
    </Container>
  );
}
