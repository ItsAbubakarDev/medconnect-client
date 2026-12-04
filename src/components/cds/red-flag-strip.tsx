"use client";

import { AlertOctagon, AlertTriangle, Info } from "lucide-react";

import type { DecisionSupport } from "@/lib/types";

import { cx, focusRing } from "../ui";

const STYLE = {
  critical: { chip: "border-danger-200 bg-danger-50 text-danger-800", Icon: AlertOctagon },
  warning: { chip: "border-warning-200 bg-warning-50 text-warning-800", Icon: AlertTriangle },
  info: { chip: "border-line bg-surface text-ink", Icon: Info },
};

/**
 * The patient's red flags above every tab (SRS FR10.1, BR-01): severe allergies, critical results
 * and ongoing conditions, most severe first. Each opens the Clinical alerts tab.
 */
export function RedFlagStrip({ ds, onOpen }: { ds: DecisionSupport | null; onOpen: () => void }) {
  if (!ds?.available || ds.red_flags.length === 0) return null;
  const critical = ds.red_flags.filter((a) => a.severity === "critical").length;
  return (
    <section
      aria-label="Red flags from the patient's record"
      className={cx(
        "rounded-card-sm border px-4 py-3",
        critical ? "border-2 border-danger-600 bg-danger-50" : "border-line bg-surface-tint",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="me-1 flex items-center gap-1.5 text-sm font-semibold text-ink">
          {critical > 0 && <AlertOctagon className="size-4 text-danger-700" aria-hidden />}
          Red flags
          {critical > 0 && <span className="font-normal text-danger-800">({critical} critical)</span>}
        </h2>
        <ul className="flex flex-wrap gap-1.5">
          {ds.red_flags.map((a) => {
            const { chip, Icon } = STYLE[a.severity];
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={onOpen}
                  className={cx(
                    "inline-flex max-w-full items-center gap-1 rounded-pill border px-2.5 py-1 text-left text-xs font-semibold hover:brightness-95",
                    chip,
                    focusRing,
                  )}
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden />
                  <span className="sr-only">{a.severity === "info" ? "Information" : a.severity}: </span>
                  <span className="truncate">{a.title}</span>
                  {a.status === "acknowledged" && <span className="font-normal opacity-80"> · seen</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
