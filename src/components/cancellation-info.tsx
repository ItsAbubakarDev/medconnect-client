import { Ban } from "lucide-react";

import type { Appointment, Role } from "@/lib/types";

/** Explains a cancelled appointment from the viewer's point of view. */
export function CancellationInfo({ appointment, viewer }: { appointment: Appointment; viewer: Role }) {
  if (appointment.status !== "cancelled") return null;
  const { cancelled_by, cancellation_reason, cancellation_note } = appointment;

  let headline: string;
  if (cancelled_by === viewer) headline = "You cancelled this appointment.";
  else if (cancelled_by === "doctor") headline = "The doctor cancelled this appointment.";
  else if (cancelled_by === "patient") headline = "The patient cancelled this appointment.";
  else if (cancelled_by === "admin") headline = "Hamara Doctor cancelled this appointment.";
  else headline = "This appointment was cancelled.";

  const reason =
    cancellation_reason === "busy"
      ? "Reason: the doctor is unavailable at this time."
      : cancellation_reason === "other"
        ? "Reason: other"
        : null;

  return (
    <div className="mt-3 flex gap-3 rounded-card-sm border border-line bg-surface-tint px-4 py-3 text-sm text-slate-700">
      <Ban className="mt-0.5 size-4 shrink-0 text-slate-500" aria-hidden />
      <div className="min-w-0">
        <p className="font-medium text-ink">{headline}</p>
        {reason && <p>{reason}</p>}
        {cancellation_note && (
          <p className="mt-1 break-words">
            <span className="font-medium">
              {cancelled_by === "admin"
                ? "Note from Hamara Doctor: "
                : cancelled_by === viewer
                  ? "Your note: "
                  : cancelled_by === "patient"
                    ? "Patient's reason: "
                    : "Doctor's note: "}
            </span>
            {cancellation_note}
          </p>
        )}
      </div>
    </div>
  );
}
