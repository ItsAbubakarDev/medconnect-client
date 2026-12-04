"use client";

import { AlertOctagon, MicOff, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { api, messageOf } from "@/lib/api";
import { useLiveRefresh } from "@/lib/use-live-refresh";
import type { ClinicalAlert, OpenClinicalAlerts } from "@/lib/types";

import { Button, cx, focusRing } from "../ui";

/**
 * The doctor's alert bar in the call window, on every page of the site for as long as the call
 * lasts: open high and critical alerts (red flags said in the call, allergy and medicine clashes)
 * stay here until the doctor acknowledges them. It also says plainly when the AI listener is
 * offline, so a silent failure never looks like "no red flags".
 */
export function CallAlertBanner({ appointmentId, full }: { appointmentId: number; full: boolean }) {
  const [data, setData] = useState<OpenClinicalAlerts | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nudge, setNudge] = useState(0);
  const tick = useLiveRefresh(10_000);

  useEffect(() => {
    let cancelled = false;
    api<OpenClinicalAlerts>(`/appointments/${appointmentId}/clinical-alerts/open`)
      .then((d) => !cancelled && setData(d))
      .catch(() => {
        // The bar stays as it was (the next tick retries); the clinical panel shows load errors.
      });
    return () => {
      cancelled = true;
    };
  }, [appointmentId, tick, nudge]);

  if (!data) return null;
  const offline = data.listening.state === "worker_offline";
  const alerts = [...data.alerts].sort((a, b) => b.priority - a.priority);
  if (!alerts.length && !offline) return null;
  const top: ClinicalAlert | undefined = alerts[0];
  const critical = top?.severity === "critical";

  async function acknowledge(alert: ClinicalAlert) {
    setBusy(true);
    setError(null);
    try {
      await api(`/appointments/${appointmentId}/clinical-alerts/${alert.id}`, { method: "PATCH", body: { action: "acknowledge" } });
      setNudge((n) => n + 1);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="alert"
      className={cx(
        "text-white",
        full ? "rounded-card-sm px-4 py-3" : "px-3 py-2",
        top ? (critical ? "bg-danger-700" : "bg-danger-600") : "bg-warning-700",
      )}
    >
      {top ? (
        <>
          <p className={cx("flex items-start gap-2 font-bold", full ? "text-base" : "text-xs")}>
            {critical ? <AlertOctagon className="size-5 shrink-0" aria-hidden /> : <ShieldAlert className="size-5 shrink-0" aria-hidden />}
            <span className="min-w-0">
              {critical ? "CRITICAL: " : "Urgent: "}
              {top.title}
              {alerts.length > 1 && <span className="font-normal"> (+{alerts.length - 1} more)</span>}
            </span>
          </p>
          {top.quote && (
            <p className={cx("mt-0.5 break-words opacity-90", full ? "text-sm" : "line-clamp-2 text-xs")} dir="auto">
              &ldquo;{top.quote}&rdquo;
            </p>
          )}
          {full && top.action && <p className="mt-0.5 text-sm">Suggested next step: {top.action}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" loading={busy} onClick={() => void acknowledge(top)}>
              Acknowledge
            </Button>
            <Link
              href={`/doctor/appointments/${appointmentId}?tab=clinical`}
              className={cx("inline-flex min-h-9 items-center rounded-field px-3 text-sm font-semibold underline", focusRing)}
            >
              Clinical panel
            </Link>
          </div>
          {error && <p className="mt-1 text-xs">{error}</p>}
        </>
      ) : null}
      {offline && (
        <p className={cx("flex items-start gap-2", top ? "mt-2 border-t border-white/30 pt-2" : "", full ? "text-sm" : "text-xs")}>
          <MicOff className="size-4 shrink-0" aria-hidden />
          AI listener offline: red flags from the conversation are not being detected right now.
        </p>
      )}
    </div>
  );
}
