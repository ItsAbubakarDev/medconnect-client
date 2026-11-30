"use client";

import { CalendarClock } from "lucide-react";

import { formatDate } from "@/lib/format";
import type { RxContent, TestCategory } from "@/lib/types";

import { Badge } from "../ui";
import { CATEGORY_LABELS, medicineTitle, sigLine } from "./rx-format";

function Heading({ children }: { children: string }) {
  return <h4 className="text-eyebrow text-brand-800">{children}</h4>;
}

/** A prescription's content, read-only (what was issued). */
export function RxSummary({ content }: { content: RxContent }) {
  const tests = (Object.keys(CATEGORY_LABELS) as TestCategory[])
    .map((c) => [c, content.tests.filter((t) => t.category === c)] as const)
    .filter(([, list]) => list.length > 0);
  return (
    <div className="space-y-4 text-sm">
      {content.complaint && (
        <div>
          <Heading>Complaint</Heading>
          <p className="mt-1 break-words text-ink">{content.complaint}</p>
        </div>
      )}
      {content.diagnoses.length > 0 && (
        <div>
          <Heading>Diagnosis</Heading>
          <p className="mt-1.5 flex flex-wrap gap-1.5">
            {content.diagnoses.map((d) => (
              <Badge key={d.name} tone="brand" size="md" className="max-w-full whitespace-normal">
                <span className="break-words">{d.name}</span>
                {d.code && <span className="ms-1 text-xs font-normal text-slate-500">{d.code}</span>}
              </Badge>
            ))}
          </p>
        </div>
      )}
      {content.medicines.length > 0 && (
        <div>
          <Heading>Medicines</Heading>
          <ol className="mt-1.5 space-y-2">
            {content.medicines.map((m, i) => (
              <li key={i} className="flex gap-2">
                <span className="w-5 shrink-0 tabular-nums text-slate-400">{i + 1}.</span>
                <span className="min-w-0 break-words">
                  <span className="font-semibold text-ink">{medicineTitle(m)}</span>
                  {m.generic && m.generic.toLowerCase() !== m.name.toLowerCase() && (
                    <span className="text-slate-500"> ({m.generic})</span>
                  )}
                  <span className="block text-slate-700">{sigLine(m)}</span>
                  {m.instructions && <span className="block text-xs text-slate-500">{m.instructions}</span>}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {tests.length > 0 && (
        <div>
          <Heading>Tests</Heading>
          <ul className="mt-1.5 space-y-1">
            {tests.map(([c, list]) => (
              <li key={c} className="break-words">
                <span className="font-semibold text-slate-700">{CATEGORY_LABELS[c]}:</span>{" "}
                {list.map((t) => t.name + (t.notes ? ` (${t.notes})` : "")).join(", ")}
              </li>
            ))}
          </ul>
        </div>
      )}
      {content.advice && (
        <div>
          <Heading>Advice</Heading>
          <ul className="mt-1.5 list-disc space-y-0.5 ps-5 text-ink">
            {content.advice
              .split("\n")
              .filter((l) => l.trim())
              .map((line, i) => (
                <li key={i} className="break-words">
                  {line}
                </li>
              ))}
          </ul>
        </div>
      )}
      {content.follow_up && (
        <p className="flex items-start gap-2 rounded-card-sm border-s-4 border-brand-700 bg-brand-50 px-3 py-2 text-ink">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />
          <span>
            <span className="font-semibold">Follow-up:</span> {formatDate(content.follow_up.target_date)} ·{" "}
            {content.follow_up.consultation_type === "online" ? "online" : "clinic visit"}
          </span>
        </p>
      )}
    </div>
  );
}
