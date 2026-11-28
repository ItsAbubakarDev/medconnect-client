"use client";

import { useMemo, useState } from "react";

import { Input } from "./ui";

/** Choose several items from a long list: a search box, the matches as checkboxes, the
 * chosen ones as removable chips. */
export function MultiPicker({
  id,
  options,
  value,
  onChange,
  max,
  placeholder = "Search…",
}: {
  id: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (next: string[]) => void;
  max?: number;
  placeholder?: string;
}) {
  const [q, setQ] = useState("");
  const labels = useMemo(() => new Map(options.map((o) => [o.value, o.label])), [options]);
  const matches = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return options.filter((o) => !needle || o.label.toLowerCase().includes(needle)).slice(0, 40);
  }, [options, q]);
  const full = max !== undefined && value.length >= max;

  function toggle(v: string) {
    onChange(value.includes(v) ? value.filter((x) => x !== v) : full ? value : [...value, v]);
  }

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => toggle(v)}
              className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800 ring-1 ring-brand-200 hover:bg-brand-100"
              aria-label={`Remove ${labels.get(v) ?? v}`}
            >
              {labels.get(v) ?? v} ×
            </button>
          ))}
        </div>
      )}
      <Input id={id} value={q} placeholder={placeholder} onChange={(e) => setQ(e.target.value)} />
      <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2">
        {matches.length === 0 && <p className="px-1 text-sm text-slate-500">Nothing matches.</p>}
        <div className="grid gap-1 sm:grid-cols-2">
          {matches.map((o) => (
            <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-slate-50">
              <input
                type="checkbox"
                className="h-4 w-4 accent-brand-700"
                checked={value.includes(o.value)}
                disabled={!value.includes(o.value) && full}
                onChange={() => toggle(o.value)}
              />
              <span className="text-ink">{o.label}</span>
            </label>
          ))}
        </div>
      </div>
      {max !== undefined && <p className="text-xs text-slate-500">{value.length}/{max} chosen</p>}
    </div>
  );
}
