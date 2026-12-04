"use client";

import { formatDate } from "@/lib/format";
import type { SourceRef } from "@/lib/types";

import { cx, focusRing } from "../ui";

/** A record in the patient's history to open (the timeline scrolls to it). */
export type SourceTarget = { type: "entry" | "consultation"; id: number };

/**
 * The records behind a decision-support alert (SRS BR-08: every alert is traceable): what each
 * one is, when, who recorded it, and a link to it in the patient's history.
 */
export function SourceLinks({ refs, onOpen }: { refs: SourceRef[]; onOpen?: (target: SourceTarget) => void }) {
  if (!refs.length) return null;
  return (
    <div className="mt-2">
      <p className="text-xs font-semibold text-slate-600">Supporting records</p>
      <ul className="mt-1 space-y-1 border-s-2 border-line ps-3 text-xs text-slate-700">
        {refs.map((r, i) => {
          const openable = onOpen && r.ref_id != null && (r.ref_type === "entry" || r.ref_type === "consultation");
          return (
            <li key={`${r.ref_type}-${r.ref_id}-${i}`} className="break-words">
              <span className="font-semibold text-ink">{r.title || r.label}</span>
              {r.date && <span> · {formatDate(r.date)}</span>}
              {r.title && r.label && <span className="text-slate-500"> · {r.label}</span>}
              {openable && (
                <button
                  type="button"
                  onClick={() => onOpen({ type: r.ref_type as SourceTarget["type"], id: r.ref_id! })}
                  className={cx("ms-2 rounded-field font-semibold text-brand-700 underline hover:text-brand-800", focusRing)}
                >
                  View<span className="sr-only"> {r.title || "record"} in the history</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
