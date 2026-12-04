"use client";

import { AlertOctagon, AlertTriangle, CircleHelp, FlaskConical, Info, LineChart, Pill, RefreshCw, Repeat, ShieldAlert, TrendingUp } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import type { AlertKind, ClinicalAlert, DecisionSupport } from "@/lib/types";

import { AlertCard } from "../clinical/alert-card";
import { Alert, Badge, BlockLoading, Button, Card, ErrorState } from "../ui";

import { formatDateTime } from "./alert-history";
import type { SourceTarget } from "./source-links";
import { TrendChart } from "./trend-chart";

const UNCHECKED: Record<string, string> = {
  not_recognised: "not recognised — not checked for interactions",
  partly_checked: "only partly checked",
  class_only: "a group of medicines, not a specific one — not checked",
  no_data: "interaction data not loaded — checked against the curated list only",
};

/** Alerts, most severe first; Information-level ones (e.g. interactions DDInter doesn't grade)
 * folded behind a button so they don't bury the warnings. */
function AlertList({ alerts, render }: { alerts: ClinicalAlert[]; render: (a: ClinicalAlert) => ReactNode }) {
  const [showInfo, setShowInfo] = useState(false);
  const main = alerts.filter((a) => a.severity !== "info");
  const info = alerts.filter((a) => a.severity === "info");
  const folded = main.length > 0 && info.length > 0;
  return (
    <>
      <ul className="space-y-2">{(folded ? main : alerts).map(render)}</ul>
      {folded && (
        <>
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setShowInfo((v) => !v)} aria-expanded={showInfo}>
            {showInfo ? "Hide" : "Show"} {info.length} more for information
          </Button>
          {showInfo && <ul className="mt-2 space-y-2">{info.map(render)}</ul>}
        </>
      )}
    </>
  );
}

function Section({
  title,
  icon,
  count,
  empty,
  children,
}: {
  title: string;
  icon: ReactNode;
  count?: number;
  empty?: string;
  children?: ReactNode;
}) {
  const id = `ds-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="mb-2 flex items-center gap-2 text-h4 text-ink">
        <span className="text-brand-700 [&_svg]:size-5" aria-hidden>
          {icon}
        </span>
        {title}
        {count !== undefined && count > 0 && <span className="text-sm font-normal text-slate-500">({count})</span>}
      </h3>
      {count === 0 && empty ? <p className="text-sm text-slate-600">{empty}</p> : children}
    </section>
  );
}

/**
 * Clinical decision support for one appointment (mockup M22): what the patient's whole shared
 * record shows, most severe first — red flags, medicine interactions, medicine-allergy conflicts,
 * abnormal results, trends with charts, recurring conditions, risk factors — each alert with its
 * supporting records, details, history and the doctor's controls (acknowledge, dismiss with a
 * reason). States facts only; the doctor decides (SRS FR10.12).
 */
export function DecisionSupportPanel({
  appointmentId,
  ds,
  error,
  onReload,
  onOpenSource,
  locked = false,
}: {
  appointmentId: number;
  ds: DecisionSupport | null;
  error: string | null;
  onReload: () => void;
  onOpenSource: (target: SourceTarget) => void;
  locked?: boolean;
}) {
  const [showDismissed, setShowDismissed] = useState(false);
  if (!ds && error) return <ErrorState message={error} onRetry={onReload} />;
  if (!ds) return <BlockLoading label="Checking the patient's record…" />;
  if (!ds.available) return <Alert tone="info">{ds.note ?? "The patient's history isn't shared for this appointment."}</Alert>;

  const neverChecked = ds.run.checked_at === null;
  const of = (...kinds: AlertKind[]) => ds.alerts.filter((a) => kinds.includes(a.kind));
  const card = (a: ClinicalAlert) => (
    <AlertCard key={a.id} alert={a} appointmentId={appointmentId} onChanged={onReload} onOpenSource={onOpenSource} locked={locked} />
  );
  // Red flags and dismissed alerts are shown whole; elsewhere Information-level alerts fold.
  const list = (alerts: ClinicalAlert[]) => <AlertList alerts={alerts} render={card} />;
  const whole = (alerts: ClinicalAlert[]) => <ul className="space-y-2">{alerts.map(card)}</ul>;
  const none = "None found in the shared record.";
  const trends = of("trend");

  return (
    <div className="space-y-6">
      {/* 1. Overview */}
      <section aria-label="Clinical alert overview">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="dark" icon={<AlertOctagon aria-hidden />} size="md">
              {ds.counts.critical} critical
            </Badge>
            <Badge tone="warning" icon={<AlertTriangle aria-hidden />} size="md">
              {ds.counts.warning} warning{ds.counts.warning === 1 ? "" : "s"}
            </Badge>
            <Badge tone="neutral" icon={<Info aria-hidden />} size="md">
              {ds.counts.info} for information
            </Badge>
          </div>
          <Button variant="ghost" size="sm" icon={<RefreshCw aria-hidden />} onClick={onReload}>
            Refresh
          </Button>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          {ds.run.state === "current" ? ds.run.message : null}
          {ds.run.state === "current" && " "}
          Only what rests on records the patient shares with this appointment is shown.
        </p>
        {ds.run.state !== "current" && (
          <Alert tone="warning" className="mt-3">
            {ds.run.message}
          </Alert>
        )}
        {error && (
          <Alert tone="warning" className="mt-3">
            Couldn&apos;t refresh just now ({error}) — showing what was loaded at {formatDateTime(ds.generated_at)}.
          </Alert>
        )}
        {!ds.run.ddinter_available && !neverChecked && (
          <Alert tone="info" className="mt-3">
            The DDInter interaction data isn&apos;t loaded: medicines were checked against the curated list only.
          </Alert>
        )}
      </Card>
      </section>

      {neverChecked ? null : (
        <>
          {/* 2. Critical red flags (and ongoing conditions, pinned) */}
          <Section title="Red flags" icon={<ShieldAlert />} count={ds.red_flags.length} empty="No severe allergies, critical results or ongoing conditions recorded.">
            {whole(ds.red_flags)}
          </Section>

          {/* 3. Medicine interactions */}
          <Section title="Medicine interactions" icon={<Pill />} count={of("interaction").length} empty={none}>
            {list(of("interaction"))}
          </Section>

          {/* 4. Medicine–allergy conflicts */}
          <Section title="Medicine and allergy conflicts" icon={<Pill />} count={of("allergy_conflict").length} empty={none}>
            {list(of("allergy_conflict"))}
          </Section>

          {ds.unchecked_medicines.length > 0 && (
            <Alert tone="warning" title="Medicines not fully checked">
              <ul className="mt-1 list-disc ps-5">
                {ds.unchecked_medicines.map((u) => (
                  <li key={`${u.entry_id}-${u.medicine}`}>
                    <span className="font-semibold">{u.medicine}</span>: {UNCHECKED[u.reason] ?? u.reason}
                    {u.reason === "partly_checked" && u.ingredients.length > 0 && ` (not checked: ${u.ingredients.join(", ")})`}
                  </li>
                ))}
              </ul>
              <p className="mt-1">Not being flagged doesn&apos;t mean they are safe together.</p>
            </Alert>
          )}

          {/* 5. Abnormal results (critical ones are among the red flags) */}
          <Section title="Abnormal results" icon={<FlaskConical />} count={of("abnormal_result").length} empty="No other abnormal results in the shared record.">
            {list(of("abnormal_result"))}
          </Section>
          {ds.unassessed_results.length > 0 && (
            <p className="-mt-3 text-sm text-slate-600">
              <CircleHelp className="me-1 inline size-4 align-text-bottom text-slate-500" aria-hidden />
              Not assessed (no reference range or flag recorded):{" "}
              {ds.unassessed_results.map((u) => `${u.test} ${u.result}`).join(", ")}.
            </p>
          )}

          {/* 6. Trends */}
          <Section title="Result trends" icon={<LineChart />} count={trends.length + ds.series.length}>
            {trends.length > 0 && list(trends)}
            {ds.series.length > 0 ? (
              <div className="mt-3 grid gap-6 lg:grid-cols-2">
                {ds.series.map((s) => (
                  <Card key={s.key} padding="sm">
                    <TrendChart series={s} onOpenSource={onOpenSource} />
                  </Card>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-600">A chart appears once a test has two or more numeric results in the same unit.</p>
            )}
          </Section>

          {/* 7. Recurring conditions */}
          <Section title="Recurring conditions" icon={<Repeat />} count={of("recurring").length} empty="No diagnosis recorded twice within 12 months.">
            {list(of("recurring"))}
          </Section>

          {/* 8. Risk factors */}
          <Section title="Risk factors" icon={<TrendingUp />} count={of("risk_factor").length} empty={none}>
            {list(of("risk_factor"))}
          </Section>

          {/* Dismissed and resolved: by whom, when, why */}
          {ds.dismissed.length > 0 && (
            <section aria-label="Dismissed and resolved alerts">
              <Button variant="ghost" size="sm" onClick={() => setShowDismissed((v) => !v)} aria-expanded={showDismissed}>
                {showDismissed ? "Hide" : "Show"} dismissed and resolved alerts ({ds.dismissed.length})
              </Button>
              {showDismissed && <div className="mt-2">{whole(ds.dismissed)}</div>}
            </section>
          )}
        </>
      )}

      <footer className="space-y-1 border-t border-line pt-3 text-xs text-slate-600">
        <p className="font-semibold text-ink">{ds.disclaimer}</p>
        <p>{ds.attribution}</p>
      </footer>
    </div>
  );
}
