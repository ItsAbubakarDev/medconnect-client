"use client";

import {
  Activity,
  AlertOctagon,
  ClipboardList,
  Clock,
  FileText,
  HeartPulse,
  HelpCircle,
  History,
  Link2,
  Mic,
  MicOff,
  Pill,
  RefreshCw,
  Stethoscope,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { api, messageOf } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useLiveRefresh } from "@/lib/use-live-refresh";
import type { ClinicalAlert, ClinicalContext, ListeningStateName, SummaryItem } from "@/lib/types";

import { Alert, Badge, Button, Card, cx } from "../ui";
import { AlertCard, CERTAINTY, SupportingList } from "./alert-card";

const ACTIVE: ListeningStateName[] = ["live", "catching_up", "processing"];
const MEDICINE_KINDS = new Set(["allergy", "adverse_reaction", "interaction", "contraindication", "duplicate"]);
const SPEAKER: Record<string, string> = { doctor: "Doctor", patient: "Patient", unknown: "Speaker" };
const RELATIVE: Record<string, string> = { uncle: "uncle", aunt: "aunt", other: "relative" };

function at(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function Section({ icon, title, children, tone, id }: { icon: ReactNode; title: string; children: ReactNode; tone?: "danger"; id?: string }) {
  return (
    <Card as="section" padding="sm" className={cx("space-y-2", tone === "danger" && "border-danger-200")}>
      <h3 id={id} className="flex items-center gap-2 text-h4 text-ink [&_svg]:size-5 [&_svg]:text-brand-700">
        {icon}
        {title}
      </h3>
      {children}
    </Card>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-slate-600">{children}</p>;
}

function Certainty({ value }: { value: string }) {
  const tone = value === "confirmed" ? "success" : value === "suspected" || value === "inferred" ? "warning" : "neutral";
  return (
    <Badge tone={tone} className="ms-1 align-middle">
      {CERTAINTY[value] ?? value}
    </Badge>
  );
}

function ItemList({ items, empty }: { items: SummaryItem[]; empty?: string }) {
  if (!items.length) return empty ? <Empty>{empty}</Empty> : null;
  return (
    <ul className="space-y-1.5">
      {items.map((i) => (
        <li key={`${i.ref_type}-${i.ref_id}-${i.title}`} className="break-words text-sm text-ink">
          <span className="font-semibold">{i.title}</span>
          {i.relative && <span className="text-slate-600"> ({RELATIVE[i.relative] ?? i.relative})</span>}
          <Certainty value={i.certainty} />
          {(i.status_label || i.detail) && (
            <span className="block text-xs text-slate-600">{[i.status_label, i.detail].filter(Boolean).join(" · ")}</span>
          )}
          <span className="block text-xs text-slate-500">
            {i.date && `${formatDate(i.date)} · `}
            {i.source_label}
          </span>
          {i.verify && <span className="block text-xs font-semibold text-warning-800">Verify: {i.verify}</span>}
        </li>
      ))}
    </ul>
  );
}

function ListeningStrip({ ctx }: { ctx: ClinicalContext }) {
  const l = ctx.listening;
  const on = l.state === "live" || l.state === "catching_up";
  const bad = l.state === "worker_offline";
  return (
    <div
      role={bad ? "alert" : "status"}
      className={cx(
        "flex items-start gap-2 rounded-card-sm border px-3 py-2 text-sm",
        bad ? "border-danger-200 bg-danger-50 text-danger-800" : on ? "border-success-200 bg-success-50 text-success-800" : "border-line bg-surface-tint text-slate-700",
      )}
    >
      {on ? <Mic className="mt-0.5 size-4 shrink-0" aria-hidden /> : <MicOff className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <span className="min-w-0 flex-1">
        {on && <span aria-hidden className="me-1.5 inline-block size-2 animate-pulse rounded-full bg-success-500 align-middle" />}
        {l.detail}
        {l.transcript_lines > 0 && <span className="text-xs opacity-80"> · {l.transcript_lines} transcript lines</span>}
      </span>
    </div>
  );
}

function AlertList({ alerts, appointmentId, onChanged }: { alerts: ClinicalAlert[]; appointmentId: number; onChanged: (a: ClinicalAlert) => void }) {
  const [showClosed, setShowClosed] = useState(false);
  const open = alerts.filter((a) => (a.status === "open" || a.status === "acknowledged") && !a.inactive_since);
  const closed = alerts.filter((a) => !open.includes(a));
  return (
    <>
      {open.length ? (
        <ul className="space-y-2">
          {open.map((a) => (
            <AlertCard key={a.id} alert={a} appointmentId={appointmentId} onChanged={onChanged} />
          ))}
        </ul>
      ) : (
        <Empty>None open.</Empty>
      )}
      {closed.length > 0 && (
        <>
          <Button variant="ghost" size="sm" className="-ms-3" aria-expanded={showClosed} onClick={() => setShowClosed((v) => !v)}>
            {showClosed ? "Hide" : "Show"} resolved, dismissed and inactive ({closed.length})
          </Button>
          {showClosed && (
            <ul className="space-y-2">
              {closed.map((a) => (
                <AlertCard key={a.id} alert={a} appointmentId={appointmentId} onChanged={onChanged} />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

/**
 * The doctor's clinical context for one appointment: alerts (red flags from the conversation,
 * allergy and medicine checks), the patient's summary from their shared record, what the
 * consultation has established, the history relevant to it (and why), and what's still missing.
 * Updates by itself: every few seconds while the call is being listened to, at once when an
 * alert notification arrives. Decision support only — the doctor decides.
 */
export function ClinicalContextPanel({ appointmentId, focus = "all" }: { appointmentId: number; focus?: "all" | "medicines" }) {
  const [ctx, setCtx] = useState<ClinicalContext | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const active = ctx ? ACTIVE.includes(ctx.listening.state) : false;
  const tick = useLiveRefresh(active ? 8_000 : focus === "medicines" ? 15_000 : 45_000);

  useEffect(() => {
    let cancelled = false;
    api<ClinicalContext>(`/appointments/${appointmentId}/clinical-context`)
      .then((data) => {
        if (cancelled) return;
        setCtx(data);
        setError(null);
      })
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [appointmentId, tick, attempt]);

  const replace = (a: ClinicalAlert) => setCtx((c) => c && { ...c, alerts: c.alerts.map((x) => (x.id === a.id ? a : x)) });

  if (!ctx) {
    return error ? (
      <Alert
        tone="error"
        title="The clinical context couldn't be loaded."
        action={
          <Button size="sm" variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        }
      >
        {error}
      </Alert>
    ) : (
      <Card>
        <p className="text-sm text-slate-600">Loading the clinical context…</p>
      </Card>
    );
  }

  const medicineAlerts = ctx.alerts.filter((a) => MEDICINE_KINDS.has(a.kind));
  if (focus === "medicines") {
    const shown = medicineAlerts.filter((a) => a.status !== "dismissed");
    return shown.length ? (
      <section aria-label="Allergy and medicine alerts" className="space-y-2">
        <ul className="space-y-2">
          {shown.map((a) => (
            <AlertCard key={a.id} alert={a} appointmentId={appointmentId} onChanged={replace} />
          ))}
        </ul>
        <p className="text-xs text-slate-600">{ctx.interaction_note}</p>
      </section>
    ) : null;
  }

  const s = ctx.summary;
  const redFlags = ctx.alerts.filter((a) => a.kind === "red_flag");
  const recordAlerts = ctx.alerts.filter((a) => a.kind === "record");
  const p = ctx.patient;
  const ins = ctx.insights;
  const cs = ctx.consultation_summary;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600">{ctx.disclaimer}</p>
        <Button size="sm" variant="ghost" icon={<RefreshCw aria-hidden />} onClick={() => setAttempt((n) => n + 1)}>
          Refresh
        </Button>
      </div>
      <ListeningStrip ctx={ctx} />
      {error && <Alert tone="warning">Showing the last update: {error}</Alert>}
      {ctx.escalate_first && (
        <div role="alert" className="flex items-start gap-3 rounded-card-sm border-2 border-danger-600 bg-danger-600 px-4 py-3 text-white">
          <AlertOctagon className="mt-0.5 size-6 shrink-0" aria-hidden />
          <div>
            <p className="font-bold">Possible emergency — escalate first.</p>
            <p className="text-sm">
              A critical red flag is open. Arrange emergency assessment before collecting more history; the missing-information
              list can wait.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Section icon={<AlertOctagon />} title="Red-flag alerts" tone={redFlags.some((a) => a.status === "open") ? "danger" : undefined}>
            <AlertList alerts={redFlags} appointmentId={appointmentId} onChanged={replace} />
            <p className="text-xs text-slate-500">
              From the conversation by the red-flag rules and (after the call, or live where enabled) the AI model. No alert does not
              mean no risk.
            </p>
          </Section>

          <Section icon={<Pill />} title="Allergy and medicine alerts">
            <AlertList alerts={medicineAlerts} appointmentId={appointmentId} onChanged={replace} />
            <p className="text-xs text-slate-500">{ctx.interaction_note}</p>
          </Section>

          <Section icon={<Activity />} title="This consultation so far">
            {cs.complaint && (
              <p className="text-sm">
                <span className="font-semibold">Reason / complaint:</span> {cs.complaint}
                {cs.complaint_source && <span className="text-xs text-slate-500"> ({cs.complaint_source})</span>}
              </p>
            )}
            {ins.findings.length ? (
              <ul className="space-y-1.5">
                {ins.findings.map((f) => (
                  <li key={f.id} className="break-words text-sm">
                    <span className="font-semibold">{f.label}</span>
                    {f.duration && <span> — {f.duration}</span>}
                    {f.status === "uncertain" && <Badge tone="warning" className="ms-1">patient unsure</Badge>}
                    <span className="text-xs text-slate-500"> · {at(f.first_at_ms)}</span>
                    {f.quote && (
                      <span className="block text-xs text-slate-600" dir="auto">
                        {SPEAKER[f.speaker ?? ""] ?? f.speaker}: &ldquo;{f.quote}&rdquo;
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>
                {ctx.listening.transcript_lines ? "No symptoms recognised yet." : "Nothing from the conversation yet (see the listening status above)."}
              </Empty>
            )}
            {ins.connections.length > 0 && (
              <div>
                <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <Link2 className="size-4 text-brand-700" aria-hidden /> Connected findings
                </p>
                <ul className="space-y-1 text-sm">
                  {ins.connections.map((c) => (
                    <li key={c.title}>
                      {c.parts.map((x) => `${x.label}${x.duration ? ` (${x.duration})` : ""}`).join(" + ")} → <span className="font-semibold">{c.title}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {ins.negatives.length > 0 && (
              <p className="text-sm">
                <span className="font-semibold">Important negatives:</span> {ins.negatives.map((n) => n.label).join(", ")}
              </p>
            )}
            {ins.disclosed.length > 0 && (
              <div>
                <p className="mt-2 text-sm font-semibold text-ink">Newly mentioned history</p>
                <ul className="space-y-1 text-sm">
                  {ins.disclosed.map((d, i) => (
                    <li key={`${d.type}-${d.label}-${i}`} className="break-words">
                      {d.type.replace("_", " ")}: <span className="font-semibold">{d.label}</span>
                      {d.in_record ? <Badge tone="success" className="ms-1">in the record</Badge> : <Badge tone="warning" className="ms-1">not in the record — verify</Badge>}
                      {d.quote && <span className="block text-xs text-slate-600" dir="auto">&ldquo;{d.quote}&rdquo;</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {ins.medicines_discussed.length > 0 && (
              <p className="text-sm">
                <span className="font-semibold">Medicines mentioned:</span>{" "}
                {ins.medicines_discussed.map((m) => `${m.name}${m.classes.length ? ` (${m.classes.join(", ")})` : ""}`).join("; ")}
              </p>
            )}
          </Section>

          <Section icon={<HelpCircle />} title="Missing information">
            {ctx.escalate_first && <Alert tone="warning">Escalate first; these questions can wait.</Alert>}
            {ctx.gaps.general.map((g) => (
              <p key={g.text} className={cx("text-sm", g.priority === "high" && "font-semibold text-danger-800")}>
                {g.text}
              </p>
            ))}
            {ctx.gaps.by_finding.map((g) => (
              <div key={g.trigger} className="text-sm">
                <p className="font-semibold">{g.label}</p>
                {g.missing.length ? (
                  <ul className="ms-4 list-disc text-slate-800">
                    {g.missing.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-600">The usual questions seem covered.</p>
                )}
                {g.established.length > 0 && (
                  <p className="text-xs text-slate-500">Already discussed: {g.established.join(" · ")}</p>
                )}
              </div>
            ))}
            {!ctx.gaps.general.length && !ctx.gaps.by_finding.length && <Empty>Nothing flagged as missing from the conversation.</Empty>}
            {ctx.gaps.verify.length > 0 && (
              <div>
                <p className="mt-2 text-sm font-semibold text-ink">Needs verification</p>
                <ul className="ms-4 list-disc text-sm text-slate-800">
                  {ctx.gaps.verify.map((v) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-xs text-slate-500">
              Suggestions from the words used so far: a question may have been covered in words the system didn&apos;t recognise.
            </p>
          </Section>

          <Section icon={<ClipboardList />} title="Consultation summary">
            {cs.timeline.length ? (
              <ol className="space-y-0.5 text-sm">
                {cs.timeline.map((t) => (
                  <li key={`${t.at}-${t.label}`}>
                    <Clock className="me-1 inline size-3.5 align-text-bottom text-slate-500" aria-hidden />
                    <span className="text-slate-500">{t.at}</span> {t.label}
                    {t.duration && <span className="text-slate-600"> — {t.duration}</span>}
                  </li>
                ))}
              </ol>
            ) : (
              <Empty>No timeline yet.</Empty>
            )}
            {cs.negatives.length > 0 && <p className="text-sm">Denied: {cs.negatives.join(", ")}</p>}
            {cs.history_context.length > 0 && <p className="text-sm">Relevant history: {cs.history_context.join("; ")}</p>}
            {cs.pending.length > 0 && <p className="text-sm">Pending: {cs.pending.join("; ")}</p>}
          </Section>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Section icon={<Stethoscope />} title="Patient">
            <p className="text-sm">
              <span className="font-semibold">{p.name ?? "Patient"}</span>
              {[p.age !== null ? `${p.age} years` : null, p.gender].filter(Boolean).map((x) => ` · ${x}`)}
              {p.booked_by && <span className="block text-xs text-slate-600">Booked by {p.booked_by}</span>}
            </p>
            <p className="text-sm text-slate-700">
              Blood group {p.blood_group ?? "not recorded"} · {p.weight_kg ? `${p.weight_kg} kg` : "weight not recorded"}
              {p.bmi && ` · BMI ${p.bmi}`}
            </p>
            {ctx.appointment.reason && <p className="text-sm">Booking note: {ctx.appointment.reason}</p>}
            {!ctx.history_available && <Alert tone="info">{ctx.history_note ?? "The patient's history isn't shared for this appointment."}</Alert>}
            {s && s.conditions_current.length > 0 && (
              <p className="text-sm">
                <span className="font-semibold">Conditions:</span> {s.conditions_current.map((c) => c.title).join(", ")}
              </p>
            )}
          </Section>

          {s && (
            <>
              <Section icon={<Pill />} title="Allergies and medicines">
                <p className="text-sm font-semibold text-ink">Allergies</p>
                {s.allergies.length ? (
                  <ul className="space-y-1.5">
                    {s.allergies.map((a) => (
                      <li
                        key={a.ref_id}
                        className={cx("break-words rounded-field px-2 py-1 text-sm", a.severe ? "bg-danger-50 ring-1 ring-danger-200" : "")}
                      >
                        <span className="font-semibold">{a.title}</span>
                        <span className="text-slate-600"> · {a.allergy_type} allergy{a.severity ? ` · ${a.severity}` : ""}</span>
                        <Certainty value={a.certainty} />
                        <span className="block text-xs text-slate-600">{a.reaction ? `Reaction: ${a.reaction}` : "Reaction not recorded"}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm font-semibold text-warning-800">Allergy history not documented (this is not “no known allergies”).</p>
                )}
                {s.adverse_reactions.length > 0 && (
                  <>
                    <p className="mt-2 text-sm font-semibold text-ink">Suspected past reactions</p>
                    <ItemList items={s.adverse_reactions} />
                  </>
                )}
                <p className="mt-2 text-sm font-semibold text-ink">Current medicines</p>
                <ItemList items={s.medications_current} empty="None documented as current." />
                {s.medications_past.length > 0 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer font-semibold text-ink">Previous and stopped medicines ({s.medications_past.length})</summary>
                    <div className="mt-1">
                      <ItemList items={s.medications_past} />
                    </div>
                  </details>
                )}
                {recordAlerts.length > 0 && (
                  <ul className="mt-2 space-y-2">
                    {recordAlerts.map((a) => (
                      <AlertCard key={a.id} alert={a} appointmentId={appointmentId} onChanged={replace} compact />
                    ))}
                  </ul>
                )}
              </Section>

              <Section icon={<HeartPulse />} title="Relevant to this consultation">
                {ctx.highlights.length ? (
                  <ul className="space-y-3">
                    {ctx.highlights.map((h) => (
                      <li key={h.concept} className="text-sm">
                        <p className="font-semibold">{h.label}</p>
                        <p className="text-slate-700">Relevant because: {h.why}</p>
                        <p className="text-xs text-slate-500">Linked to: {h.triggered_by.join(", ")}</p>
                        <SupportingList items={[...h.items, ...h.family_items]} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>Nothing in the record is linked to what has been said so far.</Empty>
                )}
                {s.considerations.length > 0 && (
                  <>
                    <p className="mt-2 text-sm font-semibold text-ink">Important considerations</p>
                    <ul className="ms-4 list-disc text-sm text-slate-800">
                      {s.considerations.map((c) => (
                        <li key={c.concept}>
                          {c.text} <span className="text-xs text-slate-500">({c.items.join(", ")})</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Section>

              <Section icon={<History />} title="Medical history">
                <p className="text-sm font-semibold text-ink">Current conditions</p>
                <ItemList items={s.conditions_current} empty="None documented." />
                {s.suspected.length > 0 && (
                  <>
                    <p className="mt-2 text-sm font-semibold text-ink">Suspected (not confirmed)</p>
                    <ItemList items={s.suspected} />
                  </>
                )}
                {(s.diagnoses.length > 0 || s.conditions_past.length > 0) && (
                  <>
                    <p className="mt-2 text-sm font-semibold text-ink">Previous diagnoses and resolved conditions</p>
                    <ItemList items={[...s.diagnoses, ...s.conditions_past]} />
                  </>
                )}
                {(s.surgeries.length > 0 || s.hospitalizations.length > 0) && (
                  <>
                    <p className="mt-2 text-sm font-semibold text-ink">Operations, procedures and hospital stays</p>
                    <ItemList items={[...s.surgeries, ...s.hospitalizations]} />
                  </>
                )}
                <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <Users className="size-4 text-violet-700" aria-hidden /> Family history
                </p>
                <ItemList items={s.family_history} empty="Not documented." />
                {s.risk_factors.length > 0 && (
                  <>
                    <p className="mt-2 text-sm font-semibold text-ink">Risk factors</p>
                    <ItemList items={s.risk_factors} />
                  </>
                )}
                {s.vitals && (
                  <p className="mt-2 text-sm">
                    <span className="font-semibold">Last vitals</span> ({s.vitals.date ? formatDate(s.vitals.date) : "date unknown"}, {s.vitals.source}):{" "}
                    {Object.entries(s.vitals.values)
                      .map(([k, v]) => `${k.replace("_", " ")} ${v}`)
                      .join(", ")}
                  </p>
                )}
                {s.consultations.length > 0 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer font-semibold text-ink">Previous consultations ({s.consultations.length})</summary>
                    <ul className="mt-1 space-y-1">
                      {s.consultations.map((c) => (
                        <li key={c.id} className="break-words">
                          {c.date ? formatDate(c.date) : ""} · {c.doctor_name ?? "Doctor"}: <span className="font-semibold">{c.diagnosis}</span>
                          {c.follow_up && <span className="block text-xs text-slate-600">Follow-up: {c.follow_up}</span>}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {s.documents.length > 0 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer font-semibold text-ink">
                      <FileText className="me-1 inline size-4 align-text-bottom" aria-hidden />
                      Reports and scans on file ({s.documents.length})
                    </summary>
                    <ul className="mt-1 space-y-0.5">
                      {s.documents.map((d) => (
                        <li key={d.id}>
                          {d.title ?? d.type.replace("_", " ")} · {d.date ? formatDate(d.date) : ""}
                          {!d.contents_read && <span className="text-xs text-slate-500"> (contents not read automatically — open it in Documents)</span>}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </Section>

              <Section icon={<HelpCircle />} title="Missing from the record">
                {s.missing.length ? (
                  <ul className="ms-4 list-disc text-sm text-slate-800">
                    {s.missing.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                ) : (
                  <Empty>The main sections are documented.</Empty>
                )}
              </Section>
            </>
          )}
        </div>
      </div>
      <p className="text-xs text-slate-500">
        Rules {ctx.versions.red_flags} · knowledge {ctx.versions.knowledge} · medicines {ctx.versions.drugs} · updated{" "}
        {new Date(ctx.generated_at).toLocaleTimeString()}
      </p>
    </div>
  );
}
