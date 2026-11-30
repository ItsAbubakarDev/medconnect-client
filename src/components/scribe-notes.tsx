"use client";

import { AlertTriangle, CheckCircle2, ClipboardCopy, Flag, Sparkles } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { api, messageOf } from "@/lib/api";
import type { ScribeField, ScribeFlag, ScribeItem, ScribeNotes, ScribeSegment } from "@/lib/types";

import { Alert, Badge, Button, Card, Field, Input, Textarea } from "./ui";

const FIELD_LABELS: Record<ScribeField, string> = {
  summary: "Summary",
  chief_complaint: "Chief complaint",
  hpi: "History of the present complaint",
  relevant_history: "Relevant history",
  medications: "Medications",
  allergies: "Allergies",
  assessment: "Assessment (as you said it)",
  plan: "Plan (as you said it)",
  follow_up: "Follow-up (as you said it)",
};
const FIELD_ORDER = Object.keys(FIELD_LABELS) as ScribeField[];
const LABEL_TEXT: Record<string, string> = { uncertain: "uncertain", past: "in the past", family: "family member" };
const SPEAKER: Record<string, string> = { doctor: "You", patient: "Patient", unknown: "Speaker" };
const POLL_MS = 10_000;

function at(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const finalText = (i: ScribeItem) => (i.decision === "edited" ? i.edited_text ?? i.text : i.text);

/** Accepted and edited lines as plain text, by section, to paste into the record. */
function acceptedText(items: ScribeItem[]): string {
  return FIELD_ORDER.map((field) => {
    const lines = items.filter((i) => i.field === field && (i.decision === "accepted" || i.decision === "edited"));
    return lines.length ? `${FIELD_LABELS[field].replace(/ \(as you said it\)$/, "")}:\n${lines.map((i) => `- ${finalText(i)}`).join("\n")}` : "";
  })
    .filter(Boolean)
    .join("\n\n");
}

function Evidence({ ids, segments }: { ids: string[]; segments: ScribeSegment[] }) {
  const cited = ids.map((id) => segments.find((s) => s.seg_id === id)).filter((s): s is ScribeSegment => Boolean(s));
  if (!cited.length) return <p className="text-xs text-slate-500">The transcript has been deleted.</p>;
  return (
    <ul className="mt-1 space-y-1 border-l-2 border-line ps-3 text-xs text-slate-700">
      {cited.map((s) => (
        <li key={s.seg_id}>
          <span className="font-semibold">
            {SPEAKER[s.speaker] ?? s.speaker} · {at(s.start_ms)}
          </span>{" "}
          <span dir="auto">{s.text}</span>
          {s.low_confidence && <span className="ms-1 text-warning-700">(unclear audio)</span>}
        </li>
      ))}
    </ul>
  );
}

function FlagRow({
  flag,
  locked,
  onDecide,
}: {
  flag: ScribeFlag;
  locked: boolean;
  onDecide: (status: ScribeFlag["status"], note?: string) => Promise<void>;
}) {
  const [dismissing, setDismissing] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <li className="rounded-card-sm border border-warning-200 bg-warning-50 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-semibold text-warning-800">
            <Flag className="size-4 shrink-0" aria-hidden />
            {flag.category}
          </p>
          <p className="mt-1 text-sm text-ink" dir="auto">
            &ldquo;{flag.quote}&rdquo;
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {SPEAKER[flag.speaker] ?? flag.speaker} at {at(flag.at_ms)}
            {flag.labels.map((l) => ` · ${LABEL_TEXT[l] ?? l}`).join("")}
            {flag.low_confidence && " · unclear audio: check with the patient"}
          </p>
          {flag.status !== "candidate" && (
            <p className="mt-1 break-words text-xs font-semibold text-slate-700">
              {flag.status === "acknowledged" ? "Acknowledged" : `Dismissed: ${flag.note}`}
            </p>
          )}
        </div>
        {!locked && flag.status === "candidate" && !dismissing && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void onDecide("acknowledged")}>
              Acknowledge
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setDismissing(true)}>
              Dismiss
            </Button>
          </div>
        )}
        {!locked && flag.status !== "candidate" && (
          <Button size="sm" variant="ghost" onClick={() => void onDecide("candidate")}>
            Undo
          </Button>
        )}
      </div>
      {dismissing && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <Field label="Why doesn't it apply?" htmlFor={`dismiss-${flag.id}`} hint="At least 3 characters" className="min-w-0 flex-1">
            <Input
              id={`dismiss-${flag.id}`}
              placeholder="e.g. already known and treated"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              autoFocus
            />
          </Field>
          <div className="flex shrink-0 gap-2 sm:pb-5">
            <Button
              size="sm"
              variant="secondary"
              disabled={reason.trim().length < 3}
              onClick={() => void onDecide("dismissed", reason.trim()).then(() => setDismissing(false))}
            >
              Dismiss
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDismissing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

function ItemRow({
  item,
  segments,
  locked,
  onDecide,
}: {
  item: ScribeItem;
  segments: ScribeSegment[];
  locked: boolean;
  onDecide: (decision: ScribeItem["decision"], text?: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(finalText(item));
  const [showSource, setShowSource] = useState(false);
  const rejected = item.decision === "rejected";
  const accepted = item.decision === "accepted" || item.decision === "edited";
  const tone = accepted ? "border-success-200 bg-success-50" : rejected ? "border-line bg-surface-tint opacity-60" : "border-line bg-surface";
  return (
    <li className={`rounded-card-sm border px-3 py-2 ${tone}`}>
      {editing ? (
        <div className="space-y-2">
          <Textarea rows={2} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} />
          <div className="flex gap-2">
            <Button size="sm" disabled={!draft.trim()} onClick={() => void onDecide("edited", draft.trim()).then(() => setEditing(false))}>
              Save
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className={`min-w-0 flex-1 break-words text-sm text-ink ${rejected ? "line-through" : ""}`}>
            {accepted && (
              <>
                <CheckCircle2 className="me-1.5 inline size-4 align-text-bottom text-success-600" aria-hidden />
                <span className="sr-only">Accepted: </span>
              </>
            )}
            {rejected && <span className="sr-only">Rejected: </span>}
            {finalText(item)}
            {!item.supported && (
              <Badge tone="warning" icon={<AlertTriangle aria-hidden />} className="ms-2 align-middle" title="Not backed by what was said (or, for assessment and plan, not by your words)">
                unsupported
              </Badge>
            )}
            {item.decision === "edited" && <span className="ms-2 text-xs text-slate-500">(edited)</span>}
          </p>
          {!locked && (
            <div className="flex shrink-0 flex-wrap gap-1">
              {item.decision === "pending" ? (
                <>
                  <Button size="sm" variant="secondary" onClick={() => void onDecide("accepted")}>
                    Accept
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void onDecide("rejected")}>
                    Reject
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => void onDecide("pending")}>
                  Undo
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      {item.seg_ids.length > 0 && segments.length > 0 && (
        <Button variant="ghost" size="sm" className="mt-1 -ms-3 text-xs" aria-expanded={showSource} onClick={() => setShowSource((v) => !v)}>
          {showSource ? "Hide what was said" : "Show what was said"}
        </Button>
      )}
      {showSource && <Evidence ids={item.seg_ids} segments={segments} />}
    </li>
  );
}

/**
 * The AI notes for one appointment, for its doctor: red-flag candidates first, then the draft
 * notes line by line (accept, edit, reject), each with what was said. Nothing here goes into the
 * patient's record: accepted lines are copied into the consultation record by the doctor.
 * Completing the review deletes the transcript. Shows nothing when the visit wasn't recorded.
 */
export function ScribeNotesPanel({ appointmentId }: { appointmentId: number }) {
  const [notes, setNotes] = useState<ScribeNotes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const base = `/appointments/${appointmentId}/scribe`;

  const load = useCallback(async () => {
    try {
      setNotes(await api<ScribeNotes>(`${base}/notes`));
    } catch (e) {
      setError(messageOf(e));
    }
  }, [base]);

  useEffect(() => {
    let cancelled = false;
    api<ScribeNotes>(`${base}/notes`)
      .then((n) => !cancelled && setNotes(n))
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [base]);

  // While the AI worker is on it, check back.
  const waiting = notes?.status === "recording" || notes?.status === "queued" || notes?.status === "processing";
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => void load(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [waiting, load]);

  async function send(path: string, body: unknown, method: "PATCH" | "POST" = "PATCH") {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      setNotes(await api<ScribeNotes>(path, { method, body }));
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  // Nothing is shown while the notes load, or when the visit wasn't recorded — but a failed load is.
  if (!notes) {
    return error ? (
      <Alert
        tone="error"
        title="AI notes couldn't be loaded."
        action={
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            Try again
          </Button>
        }
      >
        {error}
      </Alert>
    ) : null;
  }
  if (notes.status === null || notes.status === "consented") return null;

  if (notes.status !== "ready") {
    return (
      <Card>
        <p className="flex items-center gap-2 font-semibold text-ink">
          <Sparkles className="size-5 text-brand-700" aria-hidden />
          AI notes
        </p>
        <p className="mt-1 text-sm text-slate-600">
          {notes.status === "failed"
            ? `The notes couldn't be made from this recording${notes.error ? `: ${notes.error}` : "."}`
            : notes.status === "recording"
              ? "The consultation is being recorded."
              : "The notes are being prepared from the recording. This page updates by itself."}
        </p>
      </Card>
    );
  }

  const locked = notes.review_status === "reviewed" || busy;
  const openFlags = notes.flags.filter((f) => f.status === "candidate").length;
  const accepted = notes.items.filter((i) => i.decision === "accepted" || i.decision === "edited").length;

  async function copy() {
    try {
      await navigator.clipboard.writeText(acceptedText(notes!.items));
      setInfo("Accepted lines copied. Paste them into the consultation record below.");
    } catch {
      setError("Your browser didn't allow copying.");
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-h4 text-ink">
            <Sparkles className="size-5 text-brand-700" aria-hidden />
            AI notes from the call
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {notes.review_status === "reviewed"
              ? "Reviewed. The transcript has been deleted; these notes and flags are kept."
              : "A draft, pending your review. Check each line against what was said; nothing is added to the patient's record until you save the consultation record yourself."}
          </p>
        </div>
        <p className="max-w-full break-all text-xs text-slate-500">
          {notes.asr_model} · {notes.note_model} · rules {notes.rules_version}
        </p>
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      {info && <Alert tone="success">{info}</Alert>}

      <section>
        <h3 className="text-sm font-semibold text-ink">Statements that may need attention</h3>
        <p className="mb-2 text-xs text-slate-600">{notes.coverage_note}</p>
        {notes.flags.length ? (
          <ul className="space-y-2">
            {notes.flags.map((f) => (
              <FlagRow
                key={f.id}
                flag={f}
                locked={locked}
                onDecide={(status, note) => send(`${base}/flags/${f.id}`, { status, note: note ?? null })}
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-600">None found by the rules.</p>
        )}
      </section>

      {FIELD_ORDER.map((field) => {
        const items = notes.items.filter((i) => i.field === field);
        if (!items.length) return null;
        return (
          <section key={field}>
            <h3 className="mb-1 text-sm font-semibold text-ink">{FIELD_LABELS[field]}</h3>
            <ul className="space-y-1.5">
              {items.map((i) => (
                <ItemRow
                  key={i.id}
                  item={i}
                  segments={notes.segments}
                  locked={locked}
                  onDecide={(decision, text) => send(`${base}/items/${i.id}`, { decision, text: text ?? null })}
                />
              ))}
            </ul>
          </section>
        );
      })}
      {!notes.items.length && <p className="text-sm text-slate-600">The model found nothing to note.</p>}

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <Button size="sm" variant="secondary" icon={<ClipboardCopy aria-hidden />} disabled={!accepted} onClick={() => void copy()}>
          Copy accepted lines ({accepted})
        </Button>
        {notes.review_status !== "reviewed" && (
          <>
            <Button size="sm" loading={busy} disabled={openFlags > 0} onClick={() => void send(`${base}/complete`, undefined, "POST")}>
              Complete review
            </Button>
            <p className="text-xs text-slate-600">
              {openFlags > 0
                ? `Acknowledge or dismiss ${openFlags} flag${openFlags === 1 ? "" : "s"} first.`
                : "Completing deletes the transcript; the notes and flags stay."}
            </p>
          </>
        )}
      </div>
    </Card>
  );
}
