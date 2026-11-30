"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";

import { api } from "@/lib/api";
import type { Interpretation } from "@/lib/types";

import { Button, cx } from "./ui";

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
  className = "",
}: {
  initialQuery?: string;
  specialty?: string;
  keep?: Record<string, string>;
  size?: "md" | "lg";
  className?: string;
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

  const large = size === "lg";
  return (
    <form
      onSubmit={submit}
      role="search"
      className={cx(
        "flex w-full flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-0 sm:rounded-[calc(var(--radius-card)+2px)] sm:border sm:border-line sm:bg-surface sm:p-1.5 sm:shadow-raised sm:focus-within:border-brand-400 sm:focus-within:ring-4 sm:focus-within:ring-brand-600/15",
        className,
      )}
    >
      <label htmlFor="doctor-search" className="sr-only">
        Search doctors
      </label>
      <div className="relative min-w-0 flex-1">
        <Search className={cx("pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400", large ? "size-5" : "size-4.5")} aria-hidden />
        <input
          id="doctor-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          enterKeyHint="search"
          autoComplete="off"
          placeholder='Try "skin specialist in Lahore", "doctor for fever", "Dr. Ayesha"'
          className={cx(
            "block w-full min-w-0 rounded-field border border-line-strong bg-surface text-ink placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/25",
            "sm:border-0 sm:bg-transparent sm:shadow-none sm:focus:ring-0",
            large ? "min-h-13 pl-11 pr-4 text-base sm:min-h-12" : "min-h-11 pl-10 pr-3 text-base",
          )}
        />
      </div>
      <Button type="submit" size={large ? "lg" : "md"} loading={busy} icon={<Search aria-hidden />} className="sm:shrink-0">
        {busy ? "Searching…" : "Search"}
      </Button>
    </form>
  );
}
