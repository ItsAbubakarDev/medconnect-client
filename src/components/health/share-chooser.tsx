"use client";

import { ChevronDown, ShieldCheck } from "lucide-react";
import { useState } from "react";

import { refKey, shareableItems } from "@/lib/health";
import type { ShareableItem } from "@/lib/health";
import type { MedicalHistory } from "@/lib/types";

import { Button, Checkbox, cx } from "../ui";

/**
 * What one doctor will see of the patient's history: every item not marked private, all
 * ticked; unticking leaves an item out for this appointment only. `excluded` holds the
 * unticked items' keys ("entry:12").
 */
export function ShareChooser({
  history,
  doctorName,
  excluded,
  onChange,
  startOpen = false,
  disabled = false,
  whose = "your",
}: {
  history: MedicalHistory;
  doctorName: string;
  /** "your", or a family member's "Ali's": whose record is being shared. */
  whose?: string;
  excluded: Set<string>;
  onChange: (next: Set<string>) => void;
  startOpen?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const { items, privateCount } = shareableItems(history);
  const shared = items.filter((i) => !excluded.has(refKey(i.ref))).length;
  const sections = new Map<string, ShareableItem[]>();
  for (const item of items) sections.set(item.section, [...(sections.get(item.section) ?? []), item]);

  const toggle = (keys: string[], include: boolean) => {
    const next = new Set(excluded);
    for (const k of keys) {
      if (include) next.delete(k);
      else next.add(k);
    }
    onChange(next);
  };

  if (items.length === 0) {
    return (
      <div className="flex gap-3 rounded-card-sm border border-line bg-surface-tint px-4 py-3 text-sm text-slate-600">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />
        <p>
          {privateCount > 0
            ? `Everything in ${whose} health record is private, so nothing will be shared with ${doctorName}.`
            : `${whose.charAt(0).toUpperCase()}${whose.slice(1)} health record is empty. Anything you add before the visit will be shared with ${doctorName} automatically.`}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-card-sm border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
        <p className="flex min-w-0 items-start gap-2 py-2 text-sm text-ink">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />
          <span>
            <span className="font-semibold">Medical history:</span> {shared} of {items.length} item{items.length > 1 ? "s" : ""}{" "}
            shared with {doctorName}
            {privateCount > 0 && <span className="text-slate-600"> · {privateCount} private, never shared</span>}
          </span>
        </p>
        <Button
          variant="ghost"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          trailingIcon={<ChevronDown className={cx("transition-transform duration-150", open && "rotate-180")} aria-hidden />}
        >
          {open ? "Hide" : "Choose what to share"}
        </Button>
      </div>
      {open && (
        // Opened on a page of its own (startOpen) it just flows; folded into a form it scrolls inside.
        <div className={cx("space-y-4 border-t border-line px-4 py-3", !startOpen && "max-h-80 overflow-y-auto")}>
          {[...sections.entries()].map(([section, list]) => {
            const keys = list.map((i) => refKey(i.ref));
            const allOn = keys.every((k) => !excluded.has(k));
            return (
              <fieldset key={section}>
                <legend className="flex w-full items-center justify-between gap-2">
                  <span className="text-eyebrow text-slate-500">{section}</span>
                  {list.length > 1 && (
                    <Button variant="ghost" disabled={disabled} onClick={() => toggle(keys, !allOn)} className="-me-4">
                      {allOn ? "Untick all" : "Tick all"}
                    </Button>
                  )}
                </legend>
                <ul>
                  {list.map((item) => {
                    const key = refKey(item.ref);
                    return (
                      <li key={key}>
                        <Checkbox
                          label={<span className="break-words font-normal">{item.title}</span>}
                          hint={item.detail ? <span className="break-words">{item.detail}</span> : undefined}
                          checked={!excluded.has(key)}
                          disabled={disabled}
                          onChange={(e) => toggle([key], e.target.checked)}
                        />
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            );
          })}
          <p className="text-xs text-slate-500">
            Unticking only affects this appointment. Anything you add before the visit is shared too, unless you keep it private.
          </p>
        </div>
      )}
    </div>
  );
}
