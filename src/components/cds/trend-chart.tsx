"use client";

import { AlertTriangle } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { formatDate } from "@/lib/format";
import { LAB_FLAG_LABELS } from "@/lib/health";
import type { LabSeries, LabSeriesPoint } from "@/lib/types";

import { cx, focusRing } from "../ui";

import type { SourceTarget } from "./source-links";

const HEIGHT = 220;
const M = { top: 16, right: 56, bottom: 30, left: 48 };
const ABNORMAL = new Set(["high", "low", "abnormal", "critical_high", "critical_low"]);

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round ticks across [lo, hi]: 1, 2 or 5 times a power of ten. */
function ticks(lo: number, hi: number, count = 4): number[] {
  const span = hi - lo || Math.abs(hi) || 1;
  const raw = span / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

function fmt(v: number): string {
  return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(2)));
}

function outside(p: LabSeriesPoint): boolean {
  if (p.flag) return ABNORMAL.has(p.flag);
  return (p.ref_high !== null && p.value > p.ref_high) || (p.ref_low !== null && p.value < p.ref_low);
}

function flagText(p: LabSeriesPoint): string | null {
  if (p.flag && p.flag !== "normal") return LAB_FLAG_LABELS[p.flag];
  if (p.ref_high !== null && p.value > p.ref_high) return "Above range";
  if (p.ref_low !== null && p.value < p.ref_low) return "Below range";
  return null;
}

function range(lo: number | null, hi: number | null): string | null {
  if (lo !== null && hi !== null) return `${fmt(lo)}–${fmt(hi)}`;
  if (lo !== null) return `≥ ${fmt(lo)}`;
  if (hi !== null) return `≤ ${fmt(hi)}`;
  return null;
}

/**
 * One lab test over time (SRS FR10.6): the values in date order, the latest result's own
 * reference range as a band, out-of-range results marked (shape and label, not colour alone).
 * Hover or focus a point for its details; the same data is available as a table.
 */
export function TrendChart({ series, onOpenSource }: { series: LabSeries; onOpenSource?: (t: SourceTarget) => void }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const points = series.points;
  const latest = points[points.length - 1];
  const unit = series.unit ? ` ${series.unit}` : "";

  const times = points.map((p, i) => (p.date ? Date.parse(p.date) : i));
  const t0 = Math.min(...times);
  const t1 = Math.max(...times);
  const values = points.map((p) => p.value);
  const bounds = [...values, ...[series.ref_low, series.ref_high].filter((v): v is number => v !== null)];
  const pad = (Math.max(...bounds) - Math.min(...bounds)) * 0.12 || Math.abs(values[0]) * 0.1 || 1;
  const yTicks = ticks(Math.min(...bounds) - pad, Math.max(...bounds) + pad);
  const y0 = Math.min(yTicks[0], Math.min(...bounds));
  const y1 = Math.max(yTicks[yTicks.length - 1], Math.max(...bounds));
  const innerW = Math.max(width - M.left - M.right, 10);
  const innerH = HEIGHT - M.top - M.bottom;
  const x = (i: number) => M.left + (t1 === t0 ? innerW / 2 : ((times[i] - t0) / (t1 - t0)) * innerW);
  const y = (v: number) => M.top + innerH - ((v - y0) / (y1 - y0 || 1)) * innerH;
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const bandTop = series.ref_high !== null ? y(series.ref_high) : M.top;
  const bandBottom = series.ref_low !== null ? y(series.ref_low) : M.top + innerH;
  const hasBand = series.ref_low !== null || series.ref_high !== null;
  const summary =
    `${series.label}: ${points.length} results from ${latest.date ? formatDate(points[0].date ?? latest.date) : ""} to ` +
    `${latest.date ? formatDate(latest.date) : ""}; latest ${fmt(latest.value)}${unit}` +
    (flagText(latest) ? ` (${flagText(latest)})` : "") +
    (range(series.ref_low, series.ref_high) ? `; reference range ${range(series.ref_low, series.ref_high)}${unit}` : "");
  const tip = active !== null ? points[active] : null;

  return (
    <figure className="min-w-0">
      <figcaption className="text-sm font-semibold text-ink">
        {series.label}
        {series.unit && <span className="font-normal text-slate-600"> ({series.unit})</span>}
      </figcaption>
      <div ref={box} className="relative mt-2 w-full" onMouseLeave={() => setActive(null)}>
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label={summary} className="block overflow-visible">
            {hasBand && (
              <g>
                <rect x={M.left} width={innerW} y={bandTop} height={Math.max(bandBottom - bandTop, 1)} className="fill-success-500" fillOpacity={0.1} />
                <text x={M.left + 6} y={bandTop + 13} className="fill-slate-600 text-[11px]">
                  Reference range {range(series.ref_low, series.ref_high)}
                </text>
              </g>
            )}
            {yTicks.map((t) => (
              <g key={t}>
                <line x1={M.left} x2={M.left + innerW} y1={y(t)} y2={y(t)} className="stroke-line" strokeWidth={1} />
                <text x={M.left - 8} y={y(t) + 4} textAnchor="end" className="fill-slate-500 text-[11px] tabular-nums">
                  {fmt(t)}
                </text>
              </g>
            ))}
            <text x={M.left} y={HEIGHT - 8} className="fill-slate-500 text-[11px]">
              {points[0].date ? formatDate(points[0].date) : ""}
            </text>
            {points.length > 1 && (
              <text x={M.left + innerW} y={HEIGHT - 8} textAnchor="end" className="fill-slate-500 text-[11px]">
                {latest.date ? formatDate(latest.date) : ""}
              </text>
            )}
            {tip && <line x1={x(active!)} x2={x(active!)} y1={M.top} y2={M.top + innerH} className="stroke-line-strong" strokeWidth={1} />}
            <path d={path} fill="none" className="stroke-brand-700" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {points.map((p, i) => {
              const last = i === points.length - 1;
              const bad = outside(p);
              return (
                <g key={p.entry_id}>
                  {bad ? (
                    // Out of range: a diamond, so it doesn't rely on colour.
                    <rect
                      x={x(i) - (last ? 6 : 5)}
                      y={y(p.value) - (last ? 6 : 5)}
                      width={last ? 12 : 10}
                      height={last ? 12 : 10}
                      transform={`rotate(45 ${x(i)} ${y(p.value)})`}
                      className={p.flag?.startsWith("critical") ? "fill-danger-600 stroke-surface" : "fill-warning-600 stroke-surface"}
                      strokeWidth={2}
                    />
                  ) : (
                    <circle cx={x(i)} cy={y(p.value)} r={last ? 6 : 4} className="fill-brand-700 stroke-surface" strokeWidth={2} />
                  )}
                  <circle
                    cx={x(i)}
                    cy={y(p.value)}
                    r={14}
                    fill="transparent"
                    tabIndex={0}
                    role="button"
                    aria-label={`${p.date ? formatDate(p.date) : "Undated"}: ${fmt(p.value)}${unit}${flagText(p) ? `, ${flagText(p)}` : ""}`}
                    className="cursor-pointer outline-none focus-visible:stroke-brand-600"
                    strokeWidth={2}
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    onClick={() => onOpenSource?.({ type: "entry", id: p.entry_id })}
                    onKeyDown={(e) => {
                      if ((e.key === "Enter" || e.key === " ") && onOpenSource) {
                        e.preventDefault();
                        onOpenSource({ type: "entry", id: p.entry_id });
                      }
                    }}
                  />
                </g>
              );
            })}
            <text x={x(points.length - 1) + 10} y={y(latest.value) + 4} className="fill-ink text-xs font-semibold tabular-nums">
              {fmt(latest.value)}
            </text>
          </svg>
        )}
        {tip && width > 0 && (
          <div
            className="pointer-events-none absolute z-10 w-max max-w-56 -translate-x-1/2 rounded-card-sm border border-line bg-surface px-3 py-2 text-xs shadow-raised"
            // Above the point, or below it when there's no room above (never covering the point).
            style={{
              left: Math.min(Math.max(x(active!), 90), width - 90),
              top: y(tip.value) - 86 >= 0 ? y(tip.value) - 86 : y(tip.value) + 14,
            }}
          >
            <p className="font-semibold text-ink">
              {fmt(tip.value)}
              {unit}
            </p>
            <p className="text-slate-600">{tip.date ? formatDate(tip.date) : "Date not recorded"}</p>
            {flagText(tip) && (
              <p className="flex items-center gap-1 font-semibold text-warning-800">
                <AlertTriangle className="size-3.5" aria-hidden />
                {flagText(tip)}
              </p>
            )}
            {range(tip.ref_low, tip.ref_high) && <p className="text-slate-600">Range {range(tip.ref_low, tip.ref_high)}</p>}
          </div>
        )}
      </div>
      <details className="mt-1 text-sm">
        <summary className={cx("cursor-pointer rounded-field text-xs font-semibold text-brand-700", focusRing)}>Show as a table</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500">
              <tr>
                <th className="py-1 pe-3 font-semibold">Date</th>
                <th className="py-1 pe-3 font-semibold">Result</th>
                <th className="py-1 pe-3 font-semibold">Marked</th>
                <th className="py-1 font-semibold">Range</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-slate-700">
              {points.map((p) => (
                <tr key={p.entry_id}>
                  <td className="py-1 pe-3">{p.date ? formatDate(p.date) : "—"}</td>
                  <td className="py-1 pe-3 font-semibold tabular-nums text-ink">
                    {fmt(p.value)}
                    {unit}
                  </td>
                  <td className="py-1 pe-3">{flagText(p) ?? "—"}</td>
                  <td className="py-1">{range(p.ref_low, p.ref_high) ?? "Not recorded"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
