"use client";

import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";

import { cx, focusRing } from "./cx";

/* -------------------------------------------------------------------- Tabs */

export type TabItem<K extends string> = { key: K; label: ReactNode; count?: number | null; icon?: ReactNode; disabled?: boolean };

/**
 * Accessible tab list: arrow keys move between tabs, the row scrolls sideways on phones with a
 * fade at the edges. Pair with `TabPanel` using the same `idBase` so panels are labelled.
 */
export function Tabs<K extends string>({
  items,
  value,
  onChange,
  label,
  idBase,
  variant = "underline",
  className = "",
}: {
  items: TabItem<K>[];
  value: K;
  onChange: (key: K) => void;
  label: string;
  idBase: string;
  variant?: "underline" | "pills";
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const enabled = items.map((it, i) => (it.disabled ? -1 : i)).filter((i) => i >= 0);
    const at = enabled.indexOf(items.findIndex((it) => it.key === value));
    let next = at;
    if (e.key === "ArrowRight") next = (at + 1) % enabled.length;
    else if (e.key === "ArrowLeft") next = (at - 1 + enabled.length) % enabled.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = enabled.length - 1;
    else return;
    e.preventDefault();
    const idx = enabled[next];
    onChange(items[idx].key);
    refs.current[idx]?.focus();
  };
  return (
    <div className={cx("relative", className)}>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKey}
        className={cx("scroll-row gap-1", variant === "underline" ? "border-b border-line" : "rounded-field bg-surface-tint p-1")}
      >
        {items.map((it, i) => {
          const selected = it.key === value;
          return (
            <button
              key={it.key}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${idBase}-tab-${it.key}`}
              aria-selected={selected}
              aria-controls={`${idBase}-panel-${it.key}`}
              tabIndex={selected ? 0 : -1}
              disabled={it.disabled}
              onClick={() => onChange(it.key)}
              className={cx(
                "inline-flex min-h-11 items-center gap-2 whitespace-nowrap px-3.5 text-sm font-semibold transition-colors duration-150 disabled:opacity-50 [&_svg]:size-4",
                focusRing,
                variant === "underline"
                  ? cx("-mb-px border-b-2", selected ? "border-brand-700 text-brand-800" : "border-transparent text-slate-600 hover:border-line-strong hover:text-ink")
                  : cx("min-h-9 rounded-[calc(var(--radius-field)-2px)]", selected ? "bg-surface text-ink shadow-card" : "text-slate-600 hover:text-ink"),
              )}
            >
              {it.icon}
              {it.label}
              {it.count != null && (
                <span className={cx("rounded-pill px-1.5 py-0.5 text-xs tabular-nums", selected ? "bg-brand-100 text-brand-800" : "bg-slate-100 text-slate-600")}>{it.count}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TabPanel<K extends string>({ idBase, value, className = "", children }: { idBase: string; value: K; className?: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={`${idBase}-panel-${value}`} aria-labelledby={`${idBase}-tab-${value}`} tabIndex={0} className={cx("outline-none", className)}>
      {children}
    </div>
  );
}

/* --------------------------------------------------------------- Accordion */

/** Native <details>, so it works without JavaScript and is keyboard-accessible by default. */
export function AccordionItem({ title, children, defaultOpen = false, className = "" }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean; className?: string }) {
  return (
    <details className={cx("group border-b border-line last:border-b-0", className)} open={defaultOpen}>
      <summary className={cx("flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 text-left font-semibold text-ink marker:hidden [&::-webkit-details-marker]:hidden", focusRing, "rounded-field")}>
        <span>{title}</span>
        <ChevronDown className="size-5 shrink-0 text-slate-500 transition-transform duration-200 group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pb-4 text-slate-600">{children}</div>
    </details>
  );
}

export function Accordion({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={cx("divide-y divide-line rounded-card border border-line bg-surface px-4 shadow-card sm:px-6", className)}>{children}</div>;
}

/* -------------------------------------------------------------- Pagination */

function pageRange(page: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set<number>([1, total, page - 1, page, page + 1]);
  const list = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  for (let i = 0; i < list.length; i++) {
    if (i > 0 && list[i] - list[i - 1] > 1) out.push("…");
    out.push(list[i]);
  }
  return out;
}

/** Prev / numbers / Next. Give `hrefFor` for link pagination (shareable URLs) or `onChange` for state. */
export function Pagination({
  page,
  totalPages,
  hrefFor,
  onChange,
  className = "",
}: {
  page: number;
  totalPages: number;
  hrefFor?: (page: number) => string;
  onChange?: (page: number) => void;
  className?: string;
}) {
  if (totalPages <= 1) return null;
  const item = (p: number, label: ReactNode, aria: string, disabled: boolean, current = false) => {
    const cls = cx(
      "inline-flex min-h-11 min-w-11 items-center justify-center rounded-field px-2 text-sm font-semibold transition-colors duration-150 [&_svg]:size-4",
      focusRing,
      current ? "bg-brand-700 text-white" : disabled ? "text-slate-300" : "text-ink hover:bg-brand-50",
    );
    if (disabled || current) {
      return (
        <span key={aria} className={cls} aria-current={current ? "page" : undefined} aria-disabled={disabled || undefined}>
          {label}
        </span>
      );
    }
    if (hrefFor) {
      return (
        <Link key={aria} href={hrefFor(p)} className={cls} aria-label={aria}>
          {label}
        </Link>
      );
    }
    return (
      <button key={aria} type="button" className={cls} onClick={() => onChange?.(p)} aria-label={aria}>
        {label}
      </button>
    );
  };
  return (
    <nav aria-label="Pagination" className={cx("flex flex-wrap items-center justify-center gap-1", className)}>
      {item(page - 1, <><ChevronLeft aria-hidden /><span className="hidden sm:inline">Previous</span></>, "Previous page", page <= 1)}
      {pageRange(page, totalPages).map((p, i) =>
        p === "…" ? (
          <span key={`gap-${i}`} className="px-1 text-slate-400" aria-hidden>
            …
          </span>
        ) : (
          item(p, p, `Page ${p}`, false, p === page)
        ),
      )}
      {item(page + 1, <><span className="hidden sm:inline">Next</span><ChevronRight aria-hidden /></>, "Next page", page >= totalPages)}
    </nav>
  );
}

/* --------------------------------------------------------------- ScrollRow */

/**
 * A horizontal row (doctor cards, day chips) that scrolls on touch and shows arrow buttons on
 * wider screens. Edge fades hint that there's more.
 */
export function ScrollRow({ children, className = "", label, gap = "gap-3" }: { children: ReactNode; className?: string; label?: string; gap?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft > 4, end: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);
  useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update, children]);
  const scrollBy = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * Math.max(240, ref.current.clientWidth * 0.8), behavior: "smooth" });
  return (
    <div className={cx("group/row relative min-w-0 max-w-full", className)}>
      <div ref={ref} onScroll={update} className={cx("scroll-row w-full max-w-full pb-2", gap)} aria-label={label}>
        {children}
      </div>
      {edges.start && <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 hidden w-12 bg-gradient-to-r from-white to-transparent sm:block" />}
      {edges.end && <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 hidden w-12 bg-gradient-to-l from-white to-transparent sm:block" />}
      {edges.start && (
        <button
          type="button"
          onClick={() => scrollBy(-1)}
          aria-label="Scroll left"
          className={cx("absolute left-0 top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white text-ink shadow-raised hover:bg-brand-50 sm:flex", focusRing)}
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
      )}
      {edges.end && (
        <button
          type="button"
          onClick={() => scrollBy(1)}
          aria-label="Scroll right"
          className={cx("absolute right-0 top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white text-ink shadow-raised hover:bg-brand-50 sm:flex", focusRing)}
        >
          <ChevronRight className="size-5" aria-hidden />
        </button>
      )}
    </div>
  );
}
