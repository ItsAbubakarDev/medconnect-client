"use client";

import Link from "next/link";
import { AlertTriangle, Droplets, FileText, Lock, Stethoscope } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { STATUS_LABELS, windowLabel } from "@/lib/follow-ups";
import { formatDate } from "@/lib/format";
import {
  DOCUMENT_LABELS,
  EMPTY_FILTER,
  KIND_LABELS,
  LAB_FLAG_LABELS,
  applyFilter,
  documentLabel,
  documentTitle,
  entryDetailLine,
  monthHeading,
  providersOf,
  quickGlance,
  timelineItems,
} from "@/lib/health";
import type { TimelineFilter, TimelineItem } from "@/lib/health";
import type {
  Consultation,
  DocumentType,
  HealthEntry,
  HealthEntryKind,
  MedicalDocument,
  MedicalHistory,
  MedicalProfile,
} from "@/lib/types";

import { Badge as KitBadge, Button, Card, EmptyState, Field, Input, Select, cx, focusRing } from "../ui";
import type { BadgeTone } from "../ui";
import { seriesSummary } from "./file-viewer";

const TONES: Record<"slate" | "red" | "amber" | "brand" | "violet", BadgeTone> = {
  slate: "neutral",
  red: "danger",
  amber: "warning",
  brand: "brand",
  violet: "violet",
};

/** The health record's badge: the kit's, with the record's own tone names kept. */
export function Badge({
  tone = "slate",
  icon,
  children,
}: {
  tone?: keyof typeof TONES;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <KitBadge tone={TONES[tone]} icon={icon}>
      {children}
    </KitBadge>
  );
}

export const PrivateBadge = () => (
  <Badge icon={<Lock aria-hidden />}>Private</Badge>
);
export const DoctorBadge = ({ name }: { name?: string | null }) => (
  <Badge tone="violet" icon={<Stethoscope aria-hidden />}>
    From {name ?? "your doctor"}
  </Badge>
);

/** A small outlined button for a file name or "View N images". */
const fileChipClass = cx(
  "inline-flex min-h-9 max-w-[14rem] items-center gap-1.5 rounded-field border border-line-strong bg-surface px-2.5 text-xs font-medium transition-colors duration-150 hover:border-brand-400 hover:bg-brand-50 [&_svg]:size-3.5 [&_svg]:shrink-0",
  focusRing,
);

// ---- quick glance

function GlanceBox({ title, empty, children, count }: { title: string; empty: string; count: number; children: ReactNode }) {
  return (
    <Card padding="sm">
      <p className="text-eyebrow text-slate-500">{title}</p>
      {count === 0 ? <p className="mt-2 text-sm text-slate-500">{empty}</p> : <ul className="mt-2 space-y-1.5">{children}</ul>}
    </Card>
  );
}

/** The one-look summary: allergies (severe first, in red), chronic conditions, current
 * medications, blood group / height / weight. */
export function QuickGlance({ history }: { history: Pick<MedicalHistory, "entries"> & { profile: MedicalProfile | null } }) {
  const { allergies, conditions, medications } = quickGlance(history);
  const p = history.profile;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <GlanceBox title="Allergies" empty="Not documented" count={allergies.length}>
        {allergies.map((a) => (
          <li
            key={a.id}
            className={cx(
              "break-words rounded-field px-2 py-1 text-sm",
              a.severity === "severe" ? "bg-danger-50 font-semibold text-danger-800 ring-1 ring-danger-200" : "text-ink",
            )}
          >
            {a.severity === "severe" && <AlertTriangle className="me-1 inline size-4 align-text-bottom" aria-hidden />}
            {a.title}
            <span className="font-normal text-slate-600">
              {" "}
              · {a.severity}
              {a.reaction ? ` — ${a.reaction}` : ""}
            </span>
          </li>
        ))}
      </GlanceBox>
      <GlanceBox title="Chronic conditions" empty="None recorded" count={conditions.length}>
        {conditions.map((c) => (
          <li key={c.id} className="break-words text-sm text-ink">
            {c.title}
            {c.entry_date && <span className="text-slate-600"> · since {c.entry_date.slice(0, 4)}</span>}
          </li>
        ))}
      </GlanceBox>
      <GlanceBox title="Current medications" empty="None recorded" count={medications.length}>
        {medications.map((m) => (
          <li key={m.id} className="break-words text-sm text-ink">
            {m.title}
            {(m.dosage || m.frequency) && (
              <span className="text-slate-600"> · {[m.dosage, m.frequency].filter(Boolean).join(", ")}</span>
            )}
          </li>
        ))}
      </GlanceBox>
      <Card padding="sm">
        <p className="text-eyebrow text-slate-500">Blood group</p>
        <p className="mt-1 flex items-center gap-2 text-2xl font-bold text-ink">
          <Droplets className="size-5 text-danger-600" aria-hidden />
          {p?.blood_group ?? "—"}
        </p>
        <p className="mt-1 text-sm text-slate-600">
          {p?.height_cm ? `${Number(p.height_cm)} cm` : "Height —"} · {p?.weight_kg ? `${Number(p.weight_kg)} kg` : "Weight —"}
        </p>
      </Card>
    </div>
  );
}

// ---- one record

export function EntryRow({ entry: e, actions }: { entry: HealthEntry; actions?: ReactNode }) {
  const detail = entryDetailLine(e);
  const severe = e.kind === "allergy" && e.severity === "severe";
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className={cx("break-words font-semibold", severe ? "text-danger-800" : "text-ink")}>{e.title}</p>
          {e.kind === "allergy" && e.severity && (
            <Badge tone={severe ? "red" : e.severity === "moderate" ? "amber" : "slate"} icon={severe ? <AlertTriangle aria-hidden /> : undefined}>
              {e.severity}
            </Badge>
          )}
          {e.kind === "lab_result" && e.flag && e.flag !== "normal" && (
            <Badge
              tone={e.flag.startsWith("critical") ? "red" : "amber"}
              icon={e.flag.startsWith("critical") ? <AlertTriangle aria-hidden /> : undefined}
            >
              {LAB_FLAG_LABELS[e.flag]}
            </Badge>
          )}
          {e.is_private && <PrivateBadge />}
          {e.source === "consultation" && <DoctorBadge name={e.provider_name} />}
        </div>
        {detail && <p className="break-words text-sm text-slate-600">{detail}</p>}
        <p className="text-sm text-slate-500">
          {[e.entry_date && formatDate(e.entry_date), e.source !== "consultation" && e.provider_name].filter(Boolean).join(" · ")}
        </p>
        {e.details && <p className="mt-1 whitespace-pre-line break-words text-sm text-slate-700">{e.details}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </li>
  );
}

export function DocumentCard({
  document: d,
  onOpen,
  actions,
}: {
  document: MedicalDocument;
  onOpen: (fileId?: number) => void;
  actions?: ReactNode;
}) {
  const series = seriesSummary(d.files);
  const shownFiles = d.files.length > 6 && series ? [] : d.files.slice(0, 6);
  return (
    <Card padding="sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpen()}
              className={cx("min-w-0 break-words rounded-field text-left font-semibold text-ink hover:text-brand-700", focusRing)}
            >
              {documentTitle(d)}
            </button>
            {d.is_private && <PrivateBadge />}
            {d.source === "consultation" && <DoctorBadge name={d.provider_name} />}
          </div>
          <p className="text-sm text-slate-600">
            {documentLabel(d)} · {formatDate(d.report_date)}
            {d.provider_name && d.source !== "consultation" ? ` · ${d.provider_name}` : ""}
          </p>
          {d.description && <p className="mt-1 break-words text-sm text-slate-700">{d.description}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {series && (
              <button type="button" onClick={() => onOpen()} className={cx(fileChipClass, "text-brand-800")}>
                View {series}
              </button>
            )}
            {shownFiles
              .filter((f) => !series || !f.is_dicom)
              .map((f) => (
                <button key={f.id} type="button" onClick={() => onOpen(f.id)} className={cx(fileChipClass, "text-ink")} title={f.original_filename}>
                  <FileText aria-hidden />
                  <span className="truncate">{f.original_filename}</span>
                </button>
              ))}
            {!series && d.files.length > 6 && (
              <span className="inline-flex min-h-9 items-center px-1 text-xs text-slate-500">+{d.files.length - 6} more</span>
            )}
          </div>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
    </Card>
  );
}

export function ConsultationCard({
  consultation: c,
  onOpenDocument,
  actions,
}: {
  consultation: Consultation;
  onOpenDocument: (d: MedicalDocument, fileId?: number) => void;
  actions?: ReactNode;
}) {
  return (
    <Card padding="sm" className="border-violet-200">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="violet" icon={<Stethoscope aria-hidden />}>
              Consultation
            </Badge>
            {c.is_private && <PrivateBadge />}
            {c.is_own && <Badge tone="brand">Your record</Badge>}
          </div>
          <p className="break-words text-sm text-slate-600">
            {c.doctor_name ?? "Doctor"}
            {c.doctor_specialty ? `, ${c.doctor_specialty}` : ""} · {formatDate(c.visit_date)}
          </p>
          <p className="break-words font-semibold text-ink">Diagnosis: {c.diagnosis}</p>
          {c.medications.length > 0 && (
            <div>
              <p className="text-sm font-semibold text-ink">Prescribed</p>
              <ul className="list-disc ps-5 text-sm text-slate-700">
                {c.medications.map((m) => (
                  <li key={m.id} className="break-words">
                    {m.title}
                    {[m.dosage, m.frequency].some(Boolean) && ` — ${[m.dosage, m.frequency].filter(Boolean).join(", ")}`}
                    {m.details && <span className="text-slate-500"> ({m.details})</span>}
                    {m.status === "stopped" && <span className="text-slate-500"> · stopped</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {c.notes && (
            <p className="whitespace-pre-line break-words text-sm text-slate-700">
              <span className="font-semibold text-ink">Notes: </span>
              {c.notes}
            </p>
          )}
          {c.follow_up && (
            <p className="whitespace-pre-line break-words text-sm text-slate-700">
              <span className="font-semibold text-ink">Follow-up: </span>
              {c.follow_up}
            </p>
          )}
          {c.follow_up_recommendation && (
            <p className="text-sm text-violet-800">
              <span className="font-semibold">Follow-up recommended:</span> around {formatDate(c.follow_up_recommendation.target_date)}{" "}
              ({windowLabel(c.follow_up_recommendation)}) · {STATUS_LABELS[c.follow_up_recommendation.status]}
              {!c.is_own && c.follow_up_recommendation.can_book && (
                <>
                  {" · "}
                  <Link href={`/patient/follow-ups/${c.appointment_id}`} className="font-semibold underline">
                    Book follow-up
                  </Link>
                </>
              )}
            </p>
          )}
          {c.prescription && (
            <Button variant="secondary" size="sm" icon={<FileText aria-hidden />} onClick={() => onOpenDocument(c.prescription!)}>
              View prescription ({c.prescription.files.length} file{c.prescription.files.length > 1 ? "s" : ""})
            </Button>
          )}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
    </Card>
  );
}

// ---- the timeline

const ENTRY_KINDS = Object.keys(KIND_LABELS) as HealthEntryKind[];
const DOC_TYPES = Object.keys(DOCUMENT_LABELS) as DocumentType[];
const GROUP_HEADINGS: Record<DocumentType, string> = {
  xray: "X-rays",
  scan: "Scans",
  lab_report: "Lab reports",
  prescription: "Prescriptions",
  other: "Other documents",
};

export function TimelineFilters({
  value,
  onChange,
  providers,
}: {
  value: TimelineFilter;
  onChange: (f: TimelineFilter) => void;
  providers: string[];
}) {
  const set = (patch: Partial<TimelineFilter>) => onChange({ ...value, ...patch });
  const active = value.category || value.provider || value.from || value.to;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto_auto] lg:items-end">
      <Field label="Type" htmlFor="tl-type">
        <Select
          id="tl-type"
          value={value.category}
          onChange={(e) => set({ category: e.target.value as TimelineFilter["category"] })}
        >
          <option value="">Everything</option>
          <option value="consultation">Consultations</option>
          <optgroup label="Documents">
            <option value="document">All documents</option>
            {DOC_TYPES.map((t) => (
              <option key={t} value={`document:${t}`}>
                {DOCUMENT_LABELS[t]}
              </option>
            ))}
          </optgroup>
          <optgroup label="Health information">
            <option value="entry">All health information</option>
            {ENTRY_KINDS.map((k) => (
              <option key={k} value={`entry:${k}`}>
                {KIND_LABELS[k].many}
              </option>
            ))}
          </optgroup>
        </Select>
      </Field>
      <Field label="Doctor or hospital" htmlFor="tl-provider">
        <Select id="tl-provider" value={value.provider} onChange={(e) => set({ provider: e.target.value })}>
          <option value="">Any</option>
          {providers.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="From" htmlFor="tl-from">
        <Input id="tl-from" type="date" value={value.from} onChange={(e) => set({ from: e.target.value })} />
      </Field>
      <Field label="To" htmlFor="tl-to">
        <Input id="tl-to" type="date" value={value.to} onChange={(e) => set({ to: e.target.value })} />
      </Field>
      <Button variant="ghost" onClick={() => onChange(EMPTY_FILTER)} disabled={!active}>
        Clear
      </Button>
    </div>
  );
}

function TimelineRow({
  item,
  onOpenDocument,
  actions,
  focused = false,
}: {
  item: TimelineItem;
  onOpenDocument: (d: MedicalDocument) => void;
  actions?: ReactNode;
  /** Opened from a decision-support alert's "View": scrolled to, highlighted and expanded. */
  focused?: boolean;
}) {
  const [open, setOpen] = useState(focused && !item.document);
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!focused) return;
    row.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    row.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [focused]);
  const tone = item.category === "consultation" ? "violet" : item.category.startsWith("document") ? "brand" : "slate";
  const severe = item.entry?.kind === "allergy" && item.entry.severity === "severe";
  return (
    <li ref={row} className={cx("relative ps-6", focused && "rounded-card ring-2 ring-brand-500 ring-offset-2")}>
      <span
        className={cx("absolute start-0 top-5 size-2.5 -translate-x-1/2 rounded-full ring-4 ring-white", severe ? "bg-danger-600" : "bg-brand-700")}
        aria-hidden
      />
      <Card padding="sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={severe ? "red" : tone} icon={severe ? <AlertTriangle aria-hidden /> : undefined}>
                {item.label}
              </Badge>
              <span className="text-sm text-slate-500">
                {formatDate(item.date)}
                {item.dateIsAdded && " (added)"}
              </span>
              {item.isPrivate && <PrivateBadge />}
            </div>
            <button
              type="button"
              onClick={() => (item.document ? onOpenDocument(item.document) : setOpen((o) => !o))}
              aria-expanded={item.document ? undefined : open}
              className={cx("mt-1 block min-w-0 break-words rounded-field text-left font-semibold hover:text-brand-700", focusRing, severe ? "text-danger-800" : "text-ink")}
            >
              {item.title}
            </button>
            <p className="break-words text-sm text-slate-600">{[item.provider, item.detail].filter(Boolean).join(" · ")}</p>
            {open && item.entry?.details && (
              <p className="mt-2 whitespace-pre-line break-words text-sm text-slate-700">{item.entry.details}</p>
            )}
            {open && item.consultation && (
              <div className="mt-3">
                <ConsultationCard consultation={item.consultation} onOpenDocument={onOpenDocument} />
              </div>
            )}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </div>
      </Card>
    </li>
  );
}

/** Everything in one chronological list, newest first, grouped by month, filterable by
 * type, doctor/hospital and date. */
export function Timeline({
  history,
  onOpenDocument,
  actionsFor,
  focusKey = null,
}: {
  history: Pick<MedicalHistory, "entries" | "documents" | "consultations">;
  onOpenDocument: (d: MedicalDocument) => void;
  actionsFor?: (item: TimelineItem) => ReactNode;
  /** "entry:12" / "consultation:3": the record to show (from a decision-support alert). */
  focusKey?: string | null;
}) {
  const [filter, setFilter] = useState<TimelineFilter>(EMPTY_FILTER);
  const all = useMemo(() => timelineItems(history), [history]);
  const shown = useMemo(() => applyFilter(all, filter), [all, filter]);
  const months: [string, TimelineItem[]][] = [];
  for (const item of shown) {
    const heading = monthHeading(item.date);
    if (months.at(-1)?.[0] === heading) months.at(-1)![1].push(item);
    else months.push([heading, [item]]);
  }

  return (
    <div className="space-y-6">
      <TimelineFilters value={filter} onChange={setFilter} providers={providersOf(all)} />
      {all.length === 0 ? (
        <EmptyState title="Nothing in the history yet" illustration="records">
          Health information, documents and consultation records appear here in date order.
        </EmptyState>
      ) : shown.length === 0 ? (
        <EmptyState
          compact
          illustration="search"
          title="Nothing matches these filters"
          action={
            <Button variant="secondary" onClick={() => setFilter(EMPTY_FILTER)}>
              Clear filters
            </Button>
          }
        />
      ) : (
        months.map(([heading, items]) => (
          <section key={heading}>
            <h3 className="mb-3 text-eyebrow text-slate-500">{heading}</h3>
            <ol className="ms-1.5 space-y-3 border-s border-line">
              {items.map((item) => (
                <TimelineRow
                  key={item.key}
                  item={item}
                  onOpenDocument={onOpenDocument}
                  actions={actionsFor?.(item)}
                  focused={item.key === focusKey}
                />
              ))}
            </ol>
          </section>
        ))
      )}
    </div>
  );
}

/** Documents grouped by type (imaging studies, lab reports, prescriptions...). */
export function DocumentGroups({
  documents,
  onOpen,
  actionsFor,
  empty,
}: {
  documents: MedicalDocument[];
  onOpen: (d: MedicalDocument, fileId?: number) => void;
  actionsFor?: (d: MedicalDocument) => ReactNode;
  empty: ReactNode;
}) {
  const [type, setType] = useState<"" | DocumentType>("");
  const shown = documents.filter((d) => !type || d.document_type === type);
  const groups = DOC_TYPES.map((t) => [t, shown.filter((d) => d.document_type === t)] as const).filter(([, list]) => list.length);
  return (
    <div className="space-y-6">
      {documents.length > 0 && (
        <div className="scroll-row -mx-4 gap-2 px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Filter documents by type">
          {(["", ...DOC_TYPES] as const).map((t) => {
            const count = t ? documents.filter((d) => d.document_type === t).length : documents.length;
            const active = type === t;
            return (
              <button
                key={t || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => setType(t)}
                className={cx(
                  "inline-flex min-h-10 items-center gap-1.5 rounded-pill border px-3.5 text-sm font-medium transition-colors duration-150",
                  focusRing,
                  active ? "border-brand-700 bg-brand-700 text-white" : "border-line-strong bg-surface text-ink hover:border-brand-400 hover:bg-brand-50",
                )}
              >
                {t ? DOCUMENT_LABELS[t] : "All"}
                <span className={cx("rounded-pill px-1.5 py-0.5 text-xs tabular-nums", active ? "bg-white/20" : "bg-slate-100 text-slate-600")}>{count}</span>
              </button>
            );
          })}
        </div>
      )}
      {documents.length === 0
        ? empty
        : groups.map(([t, list]) => (
            <section key={t}>
              <h3 className="mb-3 text-eyebrow text-slate-500">{GROUP_HEADINGS[t]}</h3>
              <div className="grid gap-3">
                {list.map((d) => (
                  <DocumentCard key={d.id} document={d} onOpen={(fileId) => onOpen(d, fileId)} actions={actionsFor?.(d)} />
                ))}
              </div>
            </section>
          ))}
    </div>
  );
}
