"use client";

import { useEffect, useState } from "react";

import { api, messageOf } from "@/lib/api";
import { CLINIC_TIMEZONE } from "@/lib/format";
import type { AlertEvent } from "@/lib/types";

import { Alert, SkeletonText } from "../ui";

const ACTION: Record<AlertEvent["action"], string> = {
  created: "Found",
  changed: "Updated",
  acknowledged: "Acknowledged",
  resolved: "Resolved",
  dismissed: "Dismissed",
  reopened: "Reopened",
  inactive: "No longer found",
};

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: CLINIC_TIMEZONE,
  });
}

/** Everything that happened to one alert (SRS NFR-06): by the system or a named doctor, when, why. */
export function AlertHistory({ appointmentId, alertId, version }: { appointmentId: number; alertId: number; version?: string }) {
  const [events, setEvents] = useState<AlertEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<AlertEvent[]>(`/appointments/${appointmentId}/clinical-alerts/${alertId}/history`)
      .then((list) => !cancelled && setEvents(list))
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [appointmentId, alertId, version]);

  if (error) return <Alert tone="error" className="mt-2">{error}</Alert>;
  if (!events) return <SkeletonText className="mt-2" lines={2} />;
  if (!events.length) return <p className="mt-2 text-xs text-slate-600">Nothing recorded yet.</p>;
  return (
    <ol className="mt-2 space-y-1.5 border-s-2 border-line ps-3 text-xs text-slate-700" aria-label="Alert history">
      {events.map((e) => (
        <li key={e.id} className="break-words">
          <span className="font-semibold text-ink">{ACTION[e.action] ?? e.action}</span>
          {" by "}
          {e.actor_name ?? "the system"}
          <span className="text-slate-500"> · {formatDateTime(e.created_at)}</span>
          {e.label && <span> · {e.label}</span>}
          {e.note && <span className="block text-slate-800">&ldquo;{e.note}&rdquo;</span>}
        </li>
      ))}
    </ol>
  );
}
