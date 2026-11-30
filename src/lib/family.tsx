"use client";

import { Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui";

import { api, messageOf } from "./api";
import { clinicToday } from "./format";
import type { Family, PatientProfile, PersonRef, Relation } from "./types";

/**
 * Family members: the people one patient account manages. Each has their own health record,
 * appointments, prescriptions and follow-ups; the account holder sees and manages them all.
 * Per-person API calls carry `?person=<their profile id>` (left out for the account holder).
 */

export const RELATION_LABELS: Record<Exclude<Relation, "self">, string> = {
  child: "Child",
  parent: "Parent",
  spouse: "Husband or wife",
  sibling: "Brother or sister",
  other: "Other family",
};

type Person = Pick<PersonRef, "full_name" | "is_account_holder">;

export function firstName(name: string | null | undefined): string {
  return (name ?? "").trim().split(/\s+/)[0] || "Family member";
}

/** "You" for the account holder, otherwise their first name. */
export function personName(p: Person): string {
  return p.is_account_holder ? "You" : firstName(p.full_name);
}

/** "For Ali" on a family member's appointment, follow-up…; null for the account holder's own. */
export function forWhom(p: Person | null | undefined): string | null {
  return p && !p.is_account_holder ? `For ${firstName(p.full_name)}` : null;
}

/** "Ali's" / "your" — for sentences about a person's record. */
export function whose(p: Person | null | undefined, capital = false): string {
  if (!p || p.is_account_holder) return capital ? "Your" : "your";
  return `${firstName(p.full_name)}'s`;
}

export function ageYears(dateOfBirth: string | null): number | null {
  if (!dateOfBirth) return null;
  const [y, m, d] = dateOfBirth.split("-").map(Number);
  const [ty, tm, td] = clinicToday().split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

/** A person-scoped API path: `?person=<id>` (or `&person=`) for a family member. */
export function withPerson(path: string, personId: number | null | undefined): string {
  if (!personId) return path;
  return `${path}${path.includes("?") ? "&" : "?"}person=${personId}`;
}

/** The account's people (holder first); null while loading. */
export function useFamily(enabled = true): { family: Family | null; error: string | null; reload: () => void } {
  const [family, setFamily] = useState<Family | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!enabled) return; // e.g. not signed in as a patient
    let cancelled = false;
    api<Family>("/patients/me/family")
      .then((f) => {
        if (cancelled) return;
        setFamily(f);
        setError(null);
      })
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [version, enabled]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { family, error, reload };
}

/**
 * Whose record a page shows: `?person=<id>` in the URL (so links and reloads keep it), the
 * account holder otherwise. `personId` is null for the holder — pass it to withPerson().
 */
export function usePerson(family: Family | null): {
  person: PatientProfile | null;
  personId: number | null;
  setPerson: (id: number | null) => void;
} {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const wanted = Number(params.get("person")) || null;
  const person = useMemo(() => {
    if (!family) return null;
    return family.people.find((p) => p.id === wanted) ?? family.people[0] ?? null;
  }, [family, wanted]);
  const setPerson = useCallback(
    (id: number | null) => {
      const next = new URLSearchParams(params.toString());
      if (id) next.set("person", String(id));
      else next.delete("person");
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [params, router, pathname],
  );
  return { person, personId: person && !person.is_account_holder ? person.id : null, setPerson };
}

/**
 * Chips for choosing whose record to show ("You", "Ali", "Zainab"), with a link to manage the
 * family. With no family members yet, a quiet invitation to add one.
 */
export function PersonSwitcher({
  family,
  person,
  onChange,
  label = "Whose record",
}: {
  family: Family | null;
  person: PatientProfile | null;
  onChange: (id: number | null) => void;
  label?: string;
}) {
  if (!family || !person) return null;
  if (family.people.length <= 1) {
    return (
      <p className="mt-4 text-sm text-slate-600">
        Looking after a child or parent?{" "}
        <Link href="/patient/family" className="font-semibold text-brand-700 hover:underline">
          Add family members
        </Link>{" "}
        to keep their records here too.
      </p>
    );
  }
  return (
    <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      <span className="mr-1 text-sm font-medium text-slate-600">{label}:</span>
      {family.people.map((p) => {
        const selected = p.id === person.id;
        const age = ageYears(p.date_of_birth);
        return (
          <button
            key={p.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(p.is_account_holder ? null : p.id)}
            className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition ${
              selected
                ? "border-brand-700 bg-brand-700 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:border-brand-600 hover:text-brand-800"
            }`}
          >
            {personName(p)}
            {!p.is_account_holder && age !== null && <span className="font-normal opacity-80"> · {age}y</span>}
          </button>
        );
      })}
      <Link href="/patient/family" className="ml-1 text-sm font-semibold text-brand-700 hover:underline">
        Manage family
      </Link>
    </div>
  );
}

/** "For Ali" next to a family member's appointment or follow-up (nothing for the holder's own). */
export function ForBadge({ person }: { person: Person | null | undefined }) {
  const label = forWhom(person);
  if (!label) return null;
  return (
    <Badge tone="info" icon={<Users aria-hidden />}>
      {label}
    </Badge>
  );
}
