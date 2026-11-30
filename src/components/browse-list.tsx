"use client";

import Link from "next/link";
import { ChevronRight, ClipboardList, Search, Siren, Stethoscope, Thermometer } from "lucide-react";
import { useMemo, useState } from "react";

import { useDiscovery } from "@/lib/discovery";
import type { DiscoveryReference, RouteItem } from "@/lib/types";

import { SpecialtyIcon } from "./specialty-icons";
import { Badge, Button, Container, EmptyState, Input, PageHeader, cx, focusRing } from "./ui";

type Kind = "specialties" | "conditions" | "symptoms" | "treatments";

const COPY: Record<Kind, { title: string; subtitle: string; placeholder: string }> = {
  specialties: { title: "All specialties", subtitle: "Choose the kind of doctor you need.", placeholder: "Search specialties, e.g. skin, heart, child" },
  conditions: { title: "Find doctors by disease or condition", subtitle: "Choose a condition to see the specialists who treat it.", placeholder: "Search conditions, e.g. diabetes, migraine" },
  symptoms: { title: "Find doctors by symptom", subtitle: "Not sure who to see? Start from what you're experiencing.", placeholder: "Search symptoms, e.g. fever, back pain" },
  treatments: { title: "Find doctors by treatment or procedure", subtitle: "Choose a treatment to see the doctors who provide it.", placeholder: "Search treatments, e.g. root canal" },
};

const GENERIC_ICON = { conditions: ClipboardList, symptoms: Thermometer, treatments: Stethoscope } as const;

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

function ListSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading">
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="flex gap-3 rounded-card border border-line bg-surface p-4" aria-hidden>
          <div className="skeleton size-11 shrink-0 rounded-card-sm" />
          <div className="min-w-0 flex-1 space-y-2 pt-1">
            <div className="skeleton h-4 w-3/5" />
            <div className="skeleton h-3.5 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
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
  const GenericIcon = kind === "specialties" ? null : GENERIC_ICON[kind];
  return (
    <Container className="py-8 lg:py-10">
      <PageHeader
        title={copy.title}
        subtitle={
          <>
            {copy.subtitle}
            {kind !== "specialties" && <span className="block text-sm text-slate-500">These suggestions help you find a suitable doctor. They aren&apos;t a diagnosis.</span>}
          </>
        }
      />
      <div className="relative mt-6 max-w-lg">
        <label htmlFor="browse-q" className="sr-only">{copy.placeholder}</label>
        <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-5 text-slate-400" aria-hidden />
        <Input id="browse-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={copy.placeholder} className="ps-11" />
      </div>

      <div className="mt-6">
        {!ref ? (
          <ListSkeleton />
        ) : list.length === 0 ? (
          <EmptyState
            title="Nothing matches"
            illustration="search"
            action={
              q ? (
                <Button variant="secondary" onClick={() => setQ("")}>Clear search</Button>
              ) : undefined
            }
          >
            Try another spelling, or use the search bar on the home page.
          </EmptyState>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label={copy.title}>
            {list.map((x) => (
              <li key={x.key} className="min-w-0">
                <Link
                  href={x.href}
                  className={cx(
                    "group flex h-full min-h-11 gap-3 rounded-card border border-line bg-surface p-4 shadow-card transition-[box-shadow,border-color] duration-150 hover:border-brand-300 hover:shadow-raised",
                    focusRing,
                  )}
                >
                  {GenericIcon ? (
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-card-sm bg-brand-50 text-brand-700" aria-hidden>
                      <GenericIcon className="size-5.5" strokeWidth={1.75} />
                    </span>
                  ) : (
                    <SpecialtyIcon name={x.name} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="break-words font-semibold text-ink group-hover:text-brand-700">{x.name}</span>
                      {x.count !== null && (
                        <Badge tone="neutral">{x.count} doctor{x.count === 1 ? "" : "s"}</Badge>
                      )}
                      {x.emergency && (
                        <Badge tone="danger" icon={<Siren aria-hidden />}>Can be urgent</Badge>
                      )}
                    </span>
                    {x.sub && <span className="mt-1 block break-words text-sm text-slate-600">{x.sub}</span>}
                  </span>
                  <ChevronRight className="mt-0.5 size-5 shrink-0 self-center text-slate-300 transition-colors duration-150 group-hover:text-brand-600" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Container>
  );
}
