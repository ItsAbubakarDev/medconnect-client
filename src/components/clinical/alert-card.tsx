"use client";

import { AlertOctagon, AlertTriangle, Bot, ChevronDown, FlaskConical, Info, Pill, Search, Users } from "lucide-react";
import { useState } from "react";

import { api, messageOf } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { AlertKind, AlertSeverity, ClinicalAlert, SupportingItem } from "@/lib/types";

import { AlertHistory, formatDateTime } from "../cds/alert-history";
import { SourceLinks, type SourceTarget } from "../cds/source-links";
import { Alert, Badge, Button, Field, Input, cx, focusRing } from "../ui";

export const SEVERITY_LABEL: Record<AlertSeverity, string> = {
  critical: "Critical",
  warning: "Warning",
  info: "Information",
};

const SEVERITY_STYLE: Record<AlertSeverity, { box: string; title: string; badge: "dark" | "danger" | "warning" | "neutral" }> = {
  // Critical stands apart from everything else: a heavy red border and a solid badge.
  critical: { box: "border-2 border-danger-600 bg-danger-50 shadow-raised", title: "text-danger-800", badge: "dark" },
  warning: { box: "border border-warning-200 bg-warning-50", title: "text-warning-800", badge: "warning" },
  info: { box: "border border-line bg-surface", title: "text-ink", badge: "neutral" },
};

const MEDICINE_KINDS: AlertKind[] = ["allergy", "adverse_reaction", "interaction", "contraindication", "duplicate", "allergy_conflict"];
const RESULT_KINDS: AlertKind[] = ["abnormal_result", "trend"];
const DDINTER_LEVEL: Record<string, string> = { major: "Major", moderate: "Moderate", minor: "Minor", unknown: "Not graded" };

const LABELS: Record<string, string> = {
  uncertain: "patient unsure",
  past: "said to be in the past",
  conditional: "conditional (“if …”)",
  boosted: "described as sudden or severe",
  mild: "described as mild",
  history_raised: "raised by the patient's record",
  ai_suggested: "suggested by the AI model",
  low_audio_confidence: "unclear audio — confirm with the patient",
  recording_deleted: "recording deleted — quote removed",
  child: "about a child",
  same: "same medicine",
  class: "same medicine class",
  umbrella: "medicine not yet specified",
  cross: "possible cross-reactivity",
};

export const CERTAINTY: Record<string, string> = {
  confirmed: "recorded by a doctor",
  patient_reported: "patient-reported",
  suspected: "suspected, not confirmed",
  inferred: "implied by a medicine, not a diagnosis",
};

const SPEAKER: Record<string, string> = { doctor: "Doctor", patient: "Patient", unknown: "Speaker" };

function at(ms: number | null): string | null {
  if (ms === null) return null;
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function SeverityIcon({ severity, className }: { severity: AlertSeverity; className?: string }) {
  const Icon = severity === "critical" ? AlertOctagon : severity === "warning" ? AlertTriangle : Info;
  return <Icon className={className} aria-hidden />;
}

export function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  return (
    <Badge tone={SEVERITY_STYLE[severity].badge} icon={<SeverityIcon severity={severity} />}>
      {SEVERITY_LABEL[severity]}
    </Badge>
  );
}

export function SupportingList({ items }: { items: SupportingItem[] }) {
  if (!items.length) return null;
  return (
    <ul className="mt-2 space-y-1 border-s-2 border-line ps-3 text-xs text-slate-700">
      {items.map((s, i) => (
        <li key={`${s.ref_type}-${s.ref_id}-${i}`} className="break-words">
          {s.family && <Users className="me-1 inline size-3.5 align-text-bottom text-violet-700" aria-label="Family history" />}
          <span className="font-semibold text-ink">{s.text}</span>
          {s.detail && <span> · {s.detail}</span>}
          {s.date && <span> · {formatDate(s.date)}</span>}
          {s.certainty && <span className="text-slate-500"> · {CERTAINTY[s.certainty] ?? s.certainty}</span>}
          {s.why && <span className="block text-slate-600">{s.why}</span>}
        </li>
      ))}
    </ul>
  );
}

/**
 * One clinical alert with its evidence and the doctor's decision. Acknowledging means "seen":
 * the alert stays clinically open (and listed). Resolving needs a note on how it was dealt with;
 * dismissing needs a reason. Only the doctor decides — nothing is dismissed automatically.
 */
export function AlertCard({
  alert,
  appointmentId,
  onChanged,
  locked = false,
  compact = false,
  onOpenSource,
}: {
  alert: ClinicalAlert;
  appointmentId: number;
  onChanged: (alert: ClinicalAlert) => void;
  locked?: boolean;
  compact?: boolean;
  /** Patient-scope alerts: open a supporting record in the patient's history. */
  onOpenSource?: (target: SourceTarget) => void;
}) {
  const [mode, setMode] = useState<"resolve" | "dismiss" | null>(null);
  const [more, setMore] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const style = SEVERITY_STYLE[alert.severity];
  const decided = alert.status === "resolved" || alert.status === "dismissed";
  const KindIcon = MEDICINE_KINDS.includes(alert.kind) ? Pill : RESULT_KINDS.includes(alert.kind) ? FlaskConical : null;
  const patient = alert.scope === "patient";
  const by = alert.decided_by_name ? ` by ${alert.decided_by_name}` : "";
  const on = alert.decided_at ? ` · ${formatDateTime(alert.decided_at)}` : "";
  const citations = Array.isArray(alert.details.citations) ? (alert.details.citations as string[]) : [];
  const why = typeof alert.details.why === "string" ? alert.details.why : null;

  async function decide(action: "acknowledge" | "resolve" | "dismiss" | "reopen", text?: string) {
    setBusy(true);
    setError(null);
    try {
      const updated = await api<ClinicalAlert>(`/appointments/${appointmentId}/clinical-alerts/${alert.id}`, {
        method: "PATCH",
        body: { action, note: text ?? null },
      });
      setMode(null);
      setNote("");
      onChanged(updated);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  const labels = alert.labels.filter((l) => LABELS[l]);
  return (
    <li
      className={cx("list-none rounded-card-sm px-4 py-3", style.box, (decided || alert.inactive_since) && "opacity-70")}
      aria-label={`${SEVERITY_LABEL[alert.severity]} alert: ${alert.title}`}
    >
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <SeverityBadge severity={alert.severity} />
            {alert.origin === "ai" && (
              <Badge tone="violet" icon={<Bot aria-hidden />}>
                AI-suggested
              </Badge>
            )}
            {alert.interaction_level && (
              <Badge tone="neutral" title="Severity level in DDInter 2.0">
                DDInter: {DDINTER_LEVEL[alert.interaction_level] ?? alert.interaction_level}
              </Badge>
            )}
            {alert.details.needs_verification && (
              <Badge tone="warning" icon={<Search aria-hidden />}>
                Needs verification
              </Badge>
            )}
            {alert.status === "acknowledged" && <Badge tone="info">Acknowledged{by} — still open</Badge>}
            {alert.status === "resolved" && <Badge tone="success">Resolved{by}</Badge>}
            {alert.status === "dismissed" && <Badge tone="neutral">Dismissed{by}</Badge>}
            {alert.inactive_since && !patient && <Badge tone="neutral">No longer in the prescription draft</Badge>}
          </div>
          <p className={cx("mt-1.5 flex items-start gap-1.5 font-semibold", style.title)}>
            {KindIcon && <KindIcon className="mt-0.5 size-4 shrink-0" aria-hidden />}
            <span className="min-w-0 break-words">{alert.title}</span>
          </p>
          {alert.quote && (
            <p className="mt-1 break-words text-sm text-ink" dir="auto">
              &ldquo;{alert.quote}&rdquo;
              <span className="ms-1 text-xs text-slate-600">
                — {SPEAKER[alert.speaker ?? ""] ?? alert.speaker}
                {at(alert.at_ms) && ` at ${at(alert.at_ms)}`}
              </span>
            </p>
          )}
          {!compact && <p className="mt-1 text-sm text-slate-700">{alert.reason}</p>}
          {alert.action && (
            <p className={cx("mt-1 text-sm", alert.severity === "critical" ? "font-semibold text-danger-800" : "text-slate-800")}>
              Suggested next step: {alert.action}
            </p>
          )}
          {labels.length > 0 && <p className="mt-1 text-xs text-slate-600">{labels.map((l) => LABELS[l]).join(" · ")}</p>}
          {!compact && (patient ? <SourceLinks refs={alert.source_refs} onOpen={onOpenSource} /> : <SupportingList items={alert.supporting} />)}
          {alert.status_note && (
            <p className="mt-1 break-words text-xs font-semibold text-slate-700">
              {alert.status === "dismissed" ? `Dismissed${by}${on}: ` : alert.status === "resolved" ? `Resolved${by}${on}: ` : ""}
              {alert.status_note}
            </p>
          )}
          {patient && !compact && (
            <>
              <p className="mt-1 text-xs text-slate-500">
                Found {formatDateTime(alert.created_at)}
                {alert.updated_at !== alert.created_at && ` · updated ${formatDateTime(alert.updated_at)}`}
              </p>
              <button
                type="button"
                onClick={() => setMore((m) => !m)}
                aria-expanded={more}
                className={cx("mt-1 inline-flex items-center gap-1 rounded-field text-xs font-semibold text-brand-700 hover:text-brand-800", focusRing)}
              >
                <ChevronDown className={cx("size-3.5 transition-transform", more && "rotate-180")} aria-hidden />
                {more ? "Hide details" : "Details and history"}
              </button>
              {more && (
                <div className="mt-1 space-y-1 text-xs text-slate-700">
                  {why && <p><span className="font-semibold text-ink">Why this is shown:</span> {why}</p>}
                  {citations.length > 0 && (
                    <p><span className="font-semibold text-ink">Sources cited:</span> {citations.join("; ")}</p>
                  )}
                  <AlertHistory appointmentId={appointmentId} alertId={alert.id} version={alert.updated_at + alert.status} />
                </div>
              )}
            </>
          )}
        </div>
        {!locked && !mode && (
          <div className="flex shrink-0 flex-wrap gap-1.5">
            {alert.status === "open" && (
              <Button size="sm" loading={busy} onClick={() => void decide("acknowledge")}>
                Acknowledge
              </Button>
            )}
            {(alert.status === "open" || alert.status === "acknowledged") && (
              <>
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => setMode("resolve")}>
                  Resolve
                </Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMode("dismiss")}>
                  Dismiss
                </Button>
              </>
            )}
            {alert.status !== "open" && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void decide("reopen")}>
                Reopen
              </Button>
            )}
          </div>
        )}
      </div>
      {mode && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <Field
            label={mode === "dismiss" ? "Why doesn't it apply?" : "How was it dealt with?"}
            htmlFor={`alert-${alert.id}-note`}
            hint="At least 3 characters"
            className="min-w-0 flex-1"
          >
            <Input
              id={`alert-${alert.id}-note`}
              placeholder={mode === "dismiss" ? "e.g. known, stable for years" : "e.g. referred to emergency; ECG arranged"}
              value={note}
              maxLength={500}
              autoFocus
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          <div className="flex shrink-0 gap-2 sm:pb-5">
            <Button size="sm" loading={busy} disabled={note.trim().length < 3} onClick={() => void decide(mode, note.trim())}>
              {mode === "dismiss" ? "Dismiss" : "Resolve"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setMode(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {error && (
        <Alert tone="error" className="mt-2">
          {error}
        </Alert>
      )}
    </li>
  );
}
