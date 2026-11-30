"use client";

import { useMemo, useState } from "react";

import { Checkbox, Chip, Input } from "./ui";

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
        <div className="flex flex-wrap gap-2">
          {value.map((v) => (
            <Chip key={v} active onRemove={() => toggle(v)}>
              {labels.get(v) ?? v}
            </Chip>
          ))}
        </div>
      )}
      <Input id={id} type="search" value={q} placeholder={placeholder} onChange={(e) => setQ(e.target.value)} />
      <div className="max-h-56 overflow-y-auto rounded-card-sm border border-line bg-surface px-3 py-1">
        {matches.length === 0 && <p className="py-2 text-sm text-slate-500">Nothing matches.</p>}
        <div className="grid sm:grid-cols-2 sm:gap-x-4">
          {matches.map((o) => (
            <Checkbox
              key={o.value}
              label={o.label}
              checked={value.includes(o.value)}
              disabled={!value.includes(o.value) && full}
              onChange={() => toggle(o.value)}
            />
          ))}
        </div>
      </div>
      {max !== undefined && (
        <p className="text-xs text-slate-500">
          {value.length}/{max} chosen
        </p>
      )}
    </div>
  );
}
