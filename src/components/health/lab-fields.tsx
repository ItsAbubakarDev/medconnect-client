"use client";

import { LAB_FLAG_LABELS } from "@/lib/health";
import type { HealthEntry, LabFlag } from "@/lib/types";

import { Field, Input, Select } from "../ui";

/** The lab-result fields shared by the patient's entry dialog and the doctor's lab results:
 * the result, unit, reference range and flag exactly as the report gives them. */
export type LabForm = {
  result: string;
  unit: string;
  ref_low: string;
  ref_high: string;
  ref_text: string;
  flag: LabFlag | "";
};

/** A result typed as a plain number is saved as one; anything else ("Negative", "<0.1") as text. */
const NUMBER = /^-?\d+(\.\d+)?$/;

export function labFormOf(entry?: HealthEntry): LabForm {
  return {
    result: String(entry?.value_num ?? entry?.value_text ?? ""),
    unit: entry?.unit ?? "",
    ref_low: entry?.ref_low == null ? "" : String(entry.ref_low),
    ref_high: entry?.ref_high == null ? "" : String(entry.ref_high),
    ref_text: entry?.ref_text ?? "",
    flag: entry?.flag ?? "",
  };
}

/** The API fields for a lab result (empty ones sent as null, so an edit clears them). */
export function labBody(form: LabForm) {
  const result = form.result.trim();
  const isNumber = NUMBER.test(result);
  const number = (v: string) => (v.trim() === "" ? null : Number(v));
  return {
    value_num: isNumber ? Number(result) : null,
    value_text: isNumber ? null : result || null,
    unit: form.unit.trim() || null,
    ref_low: number(form.ref_low),
    ref_high: number(form.ref_high),
    ref_text: form.ref_text.trim() || null,
    flag: form.flag || null,
  };
}

export function LabFields({
  form,
  onChange,
  idPrefix = "lab",
}: {
  form: LabForm;
  onChange: (form: LabForm) => void;
  idPrefix?: string;
}) {
  const set = <K extends keyof LabForm>(key: K, value: LabForm[K]) => onChange({ ...form, [key]: value });
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Result" htmlFor={id("result")} required hint="A number, or text such as Negative or <0.1">
          <Input
            id={id("result")}
            required
            maxLength={60}
            value={form.result}
            placeholder="e.g. 11.2"
            onChange={(e) => set("result", e.target.value)}
          />
        </Field>
        <Field label="Unit" htmlFor={id("unit")} optional>
          <Input
            id={id("unit")}
            maxLength={30}
            value={form.unit}
            placeholder="e.g. g/dL, mmol/L"
            onChange={(e) => set("unit", e.target.value)}
          />
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold text-ink">
          Reference range <span className="font-normal text-slate-500">(as printed on the report, optional)</span>
        </legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="From" htmlFor={id("ref-low")}>
            <Input
              id={id("ref-low")}
              type="number"
              step="any"
              value={form.ref_low}
              onChange={(e) => set("ref_low", e.target.value)}
            />
          </Field>
          <Field label="To" htmlFor={id("ref-high")}>
            <Input
              id={id("ref-high")}
              type="number"
              step="any"
              value={form.ref_high}
              onChange={(e) => set("ref_high", e.target.value)}
            />
          </Field>
          <Field label="Or as text" htmlFor={id("ref-text")}>
            <Input
              id={id("ref-text")}
              maxLength={60}
              value={form.ref_text}
              placeholder="e.g. <200, Negative"
              onChange={(e) => set("ref_text", e.target.value)}
            />
          </Field>
        </div>
      </fieldset>
      <Field label="Marked on the report as" htmlFor={id("flag")} optional>
        <Select id={id("flag")} value={form.flag} onChange={(e) => set("flag", e.target.value as LabFlag | "")}>
          <option value="">Not marked</option>
          {(Object.keys(LAB_FLAG_LABELS) as LabFlag[]).map((f) => (
            <option key={f} value={f}>
              {LAB_FLAG_LABELS[f]}
            </option>
          ))}
        </Select>
      </Field>
    </>
  );
}
