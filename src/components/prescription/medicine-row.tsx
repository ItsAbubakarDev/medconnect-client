"use client";

import { AlertTriangle, Info, X } from "lucide-react";

import type { DurationUnit, RxMedicine, RxPresets } from "@/lib/types";

import { IconButton, cx, focusRing } from "../ui";
import { TIMING_LABELS, allergyMatches, doseWords, medicineTitle, norm } from "./rx-format";

const QUICK_DOSES = ["1+0+1", "1+1+1", "1+0+0", "0+0+1", "SOS"];
const QUICK_TIMINGS = ["before_meal", "after_meal", "with_meal", "empty_stomach", "bedtime"];

function Chip({ on, onClick, children, label }: { on: boolean; onClick: () => void; children: string; label?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      className={cx(
        "inline-flex min-h-9 items-center rounded-pill border px-3 text-xs font-semibold transition-colors duration-150",
        on ? "border-brand-700 bg-brand-700 text-white" : "border-line-strong bg-surface text-ink hover:border-brand-400 hover:bg-brand-50",
        focusRing,
      )}
    >
      {children}
    </button>
  );
}

// Compact inputs for the dose/timing/duration rows: the kit field's look, but 36px tall like the chips.
const small = cx(
  "inline-block min-h-9 rounded-field border border-line-strong bg-surface px-2.5 py-1 text-sm text-ink",
  "placeholder:text-slate-400 transition-colors duration-150 hover:border-slate-400",
  "focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/25",
  "disabled:cursor-not-allowed disabled:bg-surface-tint disabled:text-slate-500",
);

/** One medicine line: tap a dose, a timing and a duration (or type your own). */
export function MedicineRow({
  index,
  medicine: m,
  presets,
  allergies,
  duplicate,
  onChange,
  onRemove,
}: {
  index: number;
  medicine: RxMedicine;
  presets: RxPresets;
  allergies: string[];
  duplicate: boolean;
  onChange: (m: RxMedicine) => void;
  onRemove: () => void;
}) {
  const set = (patch: Partial<RxMedicine>) => onChange({ ...m, ...patch });
  const allergic = allergyMatches(m, allergies);
  const guide = presets.guides?.[norm(`${m.name} ${m.strength ?? ""}`)];
  const otherDoses = presets.dose_codes.filter((d) => !QUICK_DOSES.includes(d));
  const customDose = !!m.dose && !presets.dose_codes.includes(m.dose);
  const customTiming = !!m.timing && !(m.timing in TIMING_LABELS);
  const id = `med-${index}`;

  return (
    <li className={cx("rounded-card-sm border bg-surface p-3 sm:p-4", allergic.length ? "border-danger-500 ring-1 ring-danger-500/30" : "border-line")}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-800" aria-hidden>
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <p className="break-words font-semibold text-ink">
            <span className="sr-only">Medicine {index + 1}: </span>
            {medicineTitle(m)}
          </p>
          {m.generic && m.generic.toLowerCase() !== m.name.toLowerCase() && (
            <p className="truncate text-xs text-slate-500">{m.generic}</p>
          )}
          {allergic.length > 0 && (
            <p role="alert" className="mt-1.5 flex items-start gap-1.5 text-xs font-semibold text-danger-700">
              <AlertTriangle className="mt-px size-4 shrink-0" aria-hidden />
              <span>
                <span className="sr-only">Warning: </span>
                The patient is allergic to {allergic.join(", ")}. Check before prescribing.
              </span>
            </p>
          )}
          {duplicate && (
            <p className="mt-1 flex items-start gap-1.5 text-xs font-semibold text-warning-700">
              <AlertTriangle className="mt-px size-4 shrink-0" aria-hidden />
              This medicine is already on the prescription.
            </p>
          )}
          {guide && (
            <p className="mt-1.5 flex items-start gap-1.5 rounded-card-sm bg-info-50 px-2.5 py-1.5 text-xs text-info-800 ring-1 ring-inset ring-info-200">
              <Info className="mt-px size-4 shrink-0 text-info-600" aria-hidden />
              <span className="min-w-0 break-words">
                <span className="font-semibold">Dosing guide · only you see this:</span> {guide}
              </span>
            </p>
          )}
          {!m.dose?.trim() && !m.instructions?.trim() && (
            <p className="mt-1 text-xs font-semibold text-warning-700">Add the dose (or instructions) — needed before issuing.</p>
          )}
        </div>
        <IconButton label={`Remove ${m.name}`} size="sm" onClick={onRemove} className="-me-2 -mt-1 text-slate-500 hover:bg-danger-50 hover:text-danger-700">
          <X aria-hidden />
        </IconButton>
      </div>

      <div className="mt-3 grid gap-3 sm:ps-9 lg:grid-cols-2">
        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold text-slate-600">Dose (morning + afternoon + night)</legend>
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_DOSES.map((d) => (
              <Chip key={d} on={m.dose === d} onClick={() => set({ dose: m.dose === d ? null : d })}>
                {d}
              </Chip>
            ))}
            <select
              aria-label="More doses"
              value={otherDoses.includes(m.dose ?? "") ? (m.dose ?? "") : ""}
              onChange={(e) => e.target.value && set({ dose: e.target.value })}
              className={small}
            >
              <option value="">More…</option>
              {otherDoses.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <input
              aria-label="Your own dose"
              placeholder="Own dose"
              value={customDose ? (m.dose ?? "") : ""}
              onChange={(e) => set({ dose: e.target.value || null })}
              maxLength={40}
              className={cx(small, "w-28")}
            />
            <select
              aria-label="Unit"
              value={m.unit ?? ""}
              onChange={(e) => set({ unit: e.target.value || null })}
              className={small}
            >
              <option value="">unit</option>
              {presets.units.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          {m.dose && <p className="mt-1 text-xs text-slate-500">{doseWords(m.dose, m.unit)}</p>}
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold text-slate-600">When</legend>
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_TIMINGS.map((t) => (
              <Chip key={t} on={m.timing === t} onClick={() => set({ timing: m.timing === t ? null : t })}>
                {TIMING_LABELS[t]}
              </Chip>
            ))}
            <input
              aria-label="Your own timing"
              placeholder="Own timing"
              value={customTiming ? (m.timing ?? "") : ""}
              onChange={(e) => set({ timing: e.target.value || null })}
              maxLength={60}
              className={cx(small, "w-28")}
            />
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold text-slate-600">For how long</legend>
          <div className="flex flex-wrap items-center gap-1.5">
            {presets.durations.map((days) => (
              <Chip
                key={days}
                on={m.duration_unit === "days" && m.duration_value === days}
                onClick={() => set({ duration_value: days, duration_unit: "days" })}
              >
                {days === 30 ? "1 month" : `${days} days`}
              </Chip>
            ))}
            <Chip on={m.duration_unit === "continue"} onClick={() => set({ duration_value: null, duration_unit: "continue" })}>
              Continue
            </Chip>
            <input
              aria-label="Duration"
              type="number"
              min={1}
              max={365}
              placeholder="#"
              value={m.duration_unit !== "continue" ? (m.duration_value ?? "") : ""}
              onChange={(e) => {
                const value = e.target.value ? Math.max(1, Math.min(365, Number(e.target.value))) : null;
                set({ duration_value: value, duration_unit: value ? (m.duration_unit === "continue" || !m.duration_unit ? "days" : m.duration_unit) : null });
              }}
              className={cx(small, "w-16")}
            />
            <select
              aria-label="Duration unit"
              value={m.duration_unit && m.duration_unit !== "continue" ? m.duration_unit : "days"}
              onChange={(e) => set({ duration_unit: e.target.value as DurationUnit })}
              className={small}
            >
              <option value="days">days</option>
              <option value="weeks">weeks</option>
              <option value="months">months</option>
            </select>
          </div>
        </fieldset>

        <div>
          <label htmlFor={`${id}-notes`} className="mb-1.5 block text-xs font-semibold text-slate-600">
            Instructions
          </label>
          <input
            id={`${id}-notes`}
            placeholder="e.g. Shake well before use"
            value={m.instructions ?? ""}
            onChange={(e) => set({ instructions: e.target.value || null })}
            maxLength={300}
            className={cx(small, "w-full")}
          />
        </div>
      </div>
    </li>
  );
}
