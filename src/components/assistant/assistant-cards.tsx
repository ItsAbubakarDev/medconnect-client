"use client";

import { CalendarCheck, CalendarClock, CalendarX, Check, Clock, MapPin, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { DoctorPhoto } from "@/components/doctor-card";
import { RatingBadge } from "@/components/rating";
import { TypeBadge } from "@/components/status-badge";
import { Alert, Badge, Button, Card, cx, focusRing } from "@/components/ui";
import type { BadgeTone } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { formatDate, formatDayShort, formatFee, formatTime } from "@/lib/format";
import type { AssistantCard, AssistantDoctorCard, AssistantProposal, ProposalKind, ProposalStatus } from "@/lib/types";
import { useNow } from "@/lib/use-now";

/** "Sat 14 Nov, 11:00 AM" from an ISO date and "HH:MM". */
function when(date: string, time: string): string {
  const { weekday, day } = formatDayShort(date);
  return `${weekday} ${day}, ${formatTime(time)}`;
}

export function EmergencyCard() {
  return (
    <Alert tone="error" title="If this might be an emergency, call 1122 now">
      or go to the nearest emergency department. Don&apos;t wait for an appointment.
    </Alert>
  );
}

function DoctorItem({ d, onOpen }: { d: AssistantDoctorCard; onOpen: () => void }) {
  const fee = formatFee(d.consultation_fee);
  const place = [d.area, d.city].filter(Boolean).join(", ");
  return (
    <Card as="li" padding="sm" className="flex gap-3">
      <DoctorPhoto doctor={d} />
      <div className="min-w-0 flex-1">
        <Link href={`/doctors/${d.id}`} onClick={onOpen} className={cx("font-semibold text-ink hover:text-brand-700 hover:underline", focusRing)}>
          {d.full_name ?? "Doctor"}
        </Link>
        {d.specialty && <p className="text-sm font-medium text-brand-700">{d.specialty}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <RatingBadge average={d.rating_average} count={d.review_count} />
          {d.offers_online && <TypeBadge type="video" />}
        </div>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-slate-600">
          {fee && <span className="font-semibold text-ink">{fee}</span>}
          {place && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin className="size-3.5 shrink-0 text-slate-500" aria-hidden />
              <span className="truncate">{place}</span>
            </span>
          )}
        </p>
        {d.next_available && (
          <p className="mt-1 inline-flex items-center gap-1 text-sm text-success-700">
            <Clock className="size-3.5 shrink-0" aria-hidden />
            Next free: {when(d.next_available.date, d.next_available.start_time)}
          </p>
        )}
      </div>
    </Card>
  );
}

export function DoctorsCard({ items, onOpen }: { items: AssistantDoctorCard[]; onOpen: () => void }) {
  return (
    <ul className="space-y-2" aria-label="Doctors found">
      {items.map((d) => (
        <DoctorItem key={d.id} d={d} onOpen={onOpen} />
      ))}
    </ul>
  );
}

export function TimesCard({
  card,
  disabled,
  onPick,
}: {
  card: Extract<AssistantCard, { type: "times" }>;
  disabled: boolean;
  onPick: (text: string) => void;
}) {
  return (
    <Card padding="sm">
      <p className="text-sm font-semibold text-ink">Free times with {card.doctor_name ?? "the doctor"}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {card.items.map((t) => (
          <button
            key={t.slot_id}
            type="button"
            disabled={disabled}
            onClick={() => onPick(`I'd like ${when(t.date, t.start_time)} with ${card.doctor_name ?? "this doctor"}.`)}
            className={cx(
              "inline-flex min-h-10 items-center gap-1.5 rounded-pill border border-line-strong bg-surface px-3.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-brand-400 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50",
              focusRing,
            )}
          >
            <Clock className="size-4 text-brand-700" aria-hidden />
            {when(t.date, t.start_time)}
          </button>
        ))}
      </div>
    </Card>
  );
}

export function HistoryAccessCard({
  allowed,
  onAllow,
  personName = null,
}: {
  allowed: boolean;
  onAllow: () => void;
  /** A family member's record (null: the account holder's own). */
  personName?: string | null;
}) {
  const whose = personName ? `${personName}'s` : "your";
  if (allowed) {
    return <Alert tone="success">The assistant can now read {whose} health record. Ask your question again.</Alert>;
  }
  return (
    <Alert
      tone="info"
      action={
        <Button size="sm" onClick={onAllow}>
          Allow access…
        </Button>
      }
    >
      To answer that, the assistant needs to read {whose} health record (never the items marked private).
    </Alert>
  );
}

const DETAIL = (p: AssistantProposal, key: string) => {
  const v = p.details[key];
  return v === null || v === undefined ? "" : String(v);
};

function proposalText(p: AssistantProposal) {
  const doctor = DETAIL(p, "doctor_name") || "the doctor";
  const forMember = p.details.for_family_member === true ? DETAIL(p, "patient_name") : "";
  if (p.kind === "book") {
    const fee = DETAIL(p, "fee_pkr");
    return {
      title: forMember ? `Book this appointment for ${forMember}?` : "Book this appointment?",
      lines: [
        forMember ? `Patient: ${forMember}` : "",
        `${doctor}${DETAIL(p, "specialty") ? ` · ${DETAIL(p, "specialty")}` : ""}`,
        `${formatDate(DETAIL(p, "date"))} at ${formatTime(DETAIL(p, "start_time"))}`,
        fee ? `Fee: ${formatFee(fee)}` : "",
        DETAIL(p, "reason_for_visit") ? `Reason: ${DETAIL(p, "reason_for_visit")}` : "",
        `The doctor accepts or declines the request. ${forMember ? `${forMember}'s` : "Your"} health record (except private items) is shared with them once they accept; you can change that from My appointments.`,
      ],
      confirm: "Send booking request",
      tone: "accent" as const,
      done: `Request sent to ${doctor}. You'll be notified when they confirm.`,
    };
  }
  if (p.kind === "cancel") {
    return {
      title: forMember ? `Cancel ${forMember}'s appointment?` : "Cancel this appointment?",
      lines: [
        `${doctor} · ${formatDate(DETAIL(p, "date"))} at ${formatTime(DETAIL(p, "start_time"))}`,
        "The doctor is told. This can't be undone; to see them you'd need to book again.",
      ],
      confirm: "Yes, cancel appointment",
      tone: "danger" as const,
      done: "Appointment cancelled. The doctor has been told.",
    };
  }
  const approval = p.details.needs_doctor_approval === true;
  return {
    title: approval
      ? forMember
        ? `Ask to move ${forMember}'s appointment?`
        : "Ask to move this appointment?"
      : forMember
        ? `Move ${forMember}'s request?`
        : "Move your request?",
    lines: [forMember ? `${doctor} · for ${forMember}` : doctor, `From ${DETAIL(p, "from_when")}`, `To ${DETAIL(p, "to_when")}`, DETAIL(p, "how_it_works")],
    confirm: approval ? "Send request" : "Move request",
    tone: "primary" as const,
    done: approval
      ? `Request sent. Your appointment stays at its current time until ${doctor} accepts.`
      : "Moved. It still waits for the doctor to confirm.",
  };
}

const KIND: Record<ProposalKind, { label: string; tone: BadgeTone; Icon: typeof CalendarCheck }> = {
  book: { label: "Booking", tone: "brand", Icon: CalendarCheck },
  cancel: { label: "Cancellation", tone: "danger", Icon: CalendarX },
  reschedule: { label: "New time", tone: "info", Icon: CalendarClock },
};

const STATUS: Record<Exclude<ProposalStatus, "pending">, { label: string; tone: BadgeTone }> = {
  done: { label: "Done", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  dismissed: { label: "Not done", tone: "neutral" },
};

/** A booking, cancellation or move the assistant prepared: nothing happens until the patient presses it. */
export function ProposalCard({
  proposal,
  onChange,
}: {
  proposal: AssistantProposal | undefined;
  onChange: (p: AssistantProposal) => void;
}) {
  const now = useNow();
  const [busy, setBusy] = useState<"confirm" | "dismiss" | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!proposal) return null;
  const text = proposalText(proposal);
  const expired = proposal.status === "pending" && now !== null && Date.parse(proposal.expires_at) <= now;
  const kind = KIND[proposal.kind];
  const lines = text.lines.filter(Boolean);

  async function act(action: "confirm" | "dismiss") {
    if (busy) return;
    setBusy(action);
    setError(null);
    try {
      onChange(await api<AssistantProposal>(`/assistant/proposals/${proposal!.id}/${action}`, { method: "POST" }));
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div data-testid="proposal-card">
      <Card padding="sm" className="border-brand-200 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={kind.tone} icon={<kind.Icon aria-hidden />}>
          {kind.label}
        </Badge>
        {proposal.status !== "pending" && <Badge tone={STATUS[proposal.status].tone}>{STATUS[proposal.status].label}</Badge>}
        {expired && <Badge tone="neutral">Expired</Badge>}
      </div>
      <p className="mt-2 font-semibold text-ink">{text.title}</p>
      <ul className="mt-1 space-y-0.5 text-slate-700">
        {lines.map((line, i) => (
          <li key={i} className={i === lines.length - 1 ? "pt-1 text-xs text-slate-500" : ""}>
            {line}
          </li>
        ))}
      </ul>
      {proposal.status === "pending" && !expired && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button size="sm" variant={text.tone} loading={busy === "confirm"} disabled={busy !== null} icon={<Check aria-hidden />} onClick={() => act("confirm")}>
            {busy === "confirm" ? "Working…" : text.confirm}
          </Button>
          <Button size="sm" variant="secondary" loading={busy === "dismiss"} disabled={busy !== null} icon={<X aria-hidden />} onClick={() => act("dismiss")}>
            Not now
          </Button>
        </div>
      )}
      {expired && <p className="mt-2 text-xs text-slate-500">This expired. Ask the assistant again to check the time is still free.</p>}
      {proposal.status === "done" && (
        <Alert tone="success" className="mt-3">
          {text.done}{" "}
          <Link href="/patient" className="font-semibold text-brand-700 hover:underline">
            My appointments
          </Link>
        </Alert>
      )}
      {proposal.status === "failed" && (
        <Alert tone="error" className="mt-3">
          Couldn&apos;t do this: {proposal.error}
        </Alert>
      )}
      {proposal.status === "dismissed" && <p className="mt-2 text-xs text-slate-500">Not done.</p>}
      {error && (
        <Alert tone="error" className="mt-3">
          {error}
        </Alert>
      )}
      </Card>
    </div>
  );
}
