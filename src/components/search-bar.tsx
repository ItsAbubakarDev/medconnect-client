"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";

import { api } from "@/lib/api";
import type { Interpretation } from "@/lib/types";

import { Button } from "./ui";

/** Filters the search bar understood, as /doctors URL parameters. */
export function filtersToParams(filters: Record<string, string>, keep?: Record<string, string>): URLSearchParams {
  const params = new URLSearchParams(keep);
  for (const [key, value] of Object.entries(filters)) {
    if (key === "near") params.set("near", "1");
    else params.set(key, value);
  }
  return params;
}

/**
 * One box for any search: a doctor's name, a specialty, a condition, a symptom, a treatment,
 * a city or area, "video", "female", "tomorrow" … in English, Roman Urdu or Urdu
 * ("bukhar ka doctor kal"). What it understood becomes the search page's filters.
 */
export function SearchBar({
  initialQuery = "",
  keep,
  size = "lg",
}: {
  initialQuery?: string;
  specialty?: string;
  keep?: Record<string, string>;
  size?: "md" | "lg";
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = query.trim();
    if (!text) {
      router.push(`/doctors${keep && Object.keys(keep).length ? `?${new URLSearchParams(keep)}` : ""}`);
      return;
    }
    setBusy(true);
    try {
      const understood = await api<Interpretation>(`/discovery/interpret?q=${encodeURIComponent(text)}`, { auth: false });
      const filters = Object.keys(understood.filters).length ? understood.filters : { name: text };
      const params = filtersToParams(filters, keep);
      params.set("q", text);
      router.push(`/doctors?${params}`);
    } catch {
      router.push(`/doctors?${new URLSearchParams({ ...keep, name: text, q: text })}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} role="search" className="flex w-full gap-2">
      <label htmlFor="doctor-search" className="sr-only">
        Search doctors
      </label>
      <input
        id="doctor-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder='Try "skin specialist in Lahore", "doctor for fever", "Dr. Ayesha"'
        className={`min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-4 ${size === "lg" ? "py-3" : "py-2.5"} text-ink placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700`}
      />
      <Button type="submit" size={size === "lg" ? "lg" : "md"} disabled={busy}>
        {busy ? "Searching…" : "Search"}
      </Button>
    </form>
  );
}
