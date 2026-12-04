"use client";

import { useCallback, useEffect, useState } from "react";

import { api, messageOf } from "@/lib/api";
import type { DecisionSupport } from "@/lib/types";
import { useLiveRefresh } from "@/lib/use-live-refresh";

/**
 * The patient's decision support for one appointment (GET /appointments/{id}/decision-support),
 * shared by the red-flag strip and the Clinical alerts tab. Refreshes every 30 s while the page is
 * visible, at once when a notification arrives, and after `reload()` (every action on an alert).
 * A failed refresh keeps what was shown, with the error alongside.
 */
export function useDecisionSupport(appointmentId: number, enabled: boolean) {
  const tick = useLiveRefresh(30_000);
  const [version, setVersion] = useState(0);
  const [data, setData] = useState<DecisionSupport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    api<DecisionSupport>(`/appointments/${appointmentId}/decision-support`)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError(null);
      })
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [appointmentId, enabled, tick, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, error, reload };
}
