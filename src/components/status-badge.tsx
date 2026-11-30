import { Ban, Banknote, Building2, CalendarClock, CheckCircle2, Hourglass, Phone, RotateCcw, Search, UserRoundX, Video, XCircle } from "lucide-react";

import type { AppointmentStatus, PaymentStatus, PaymentSummary, VisitType } from "@/lib/types";

import { Badge } from "./ui";
import type { BadgeTone } from "./ui";

/*
 * Status pills. Each state has an icon as well as a colour, so it's never conveyed by
 * colour alone. Built on the kit's Badge so every page looks the same.
 */

const appointment: Record<AppointmentStatus, { label: string; tone: BadgeTone; Icon: typeof CheckCircle2 }> = {
  pending: { label: "Awaiting confirmation", tone: "warning", Icon: Hourglass },
  confirmed: { label: "Confirmed", tone: "brand", Icon: CheckCircle2 },
  completed: { label: "Completed", tone: "success", Icon: CheckCircle2 },
  cancelled: { label: "Cancelled", tone: "neutral", Icon: Ban },
  expired: { label: "Expired", tone: "neutral", Icon: CalendarClock },
  no_show: { label: "Missed (no-show)", tone: "danger", Icon: UserRoundX },
};

const payment: Record<PaymentStatus, { label: string; tone: BadgeTone; Icon: typeof CheckCircle2 }> = {
  pending: { label: "Payment pending", tone: "warning", Icon: Hourglass },
  paid: { label: "Paid", tone: "success", Icon: Banknote },
  failed: { label: "Payment not found", tone: "danger", Icon: XCircle },
  refunded: { label: "Refunded", tone: "neutral", Icon: RotateCcw },
  partially_refunded: { label: "Partly refunded", tone: "neutral", Icon: RotateCcw },
  cancelled: { label: "Nothing to pay", tone: "neutral", Icon: Ban },
};

const visit: Record<VisitType, { label: string; tone: BadgeTone; Icon: typeof Video }> = {
  clinic: { label: "In-clinic", tone: "violet", Icon: Building2 },
  video: { label: "Video", tone: "info", Icon: Video },
  audio: { label: "Audio call", tone: "brand", Icon: Phone },
};

export function StatusBadge({ status, size = "sm" }: { status: AppointmentStatus; size?: "sm" | "md" }) {
  const { label, tone, Icon } = appointment[status];
  return (
    <Badge tone={tone} size={size} icon={<Icon aria-hidden />}>
      {label}
    </Badge>
  );
}

/** Payment status, shown apart from the appointment's status. */
export function PaymentBadge({ payment: p, size = "sm" }: { payment: PaymentSummary; size?: "sm" | "md" }) {
  const style = payment[p.status];
  const checking = p.status === "pending" && p.submitted_at;
  const label = checking ? "Payment being checked" : p.refund_due ? "Refund due" : style.label;
  const Icon = checking ? Search : p.refund_due ? RotateCcw : style.Icon;
  const tone: BadgeTone = checking ? "info" : p.refund_due ? "warning" : style.tone;
  return (
    <Badge tone={tone} size={size} icon={<Icon aria-hidden />}>
      {label}
    </Badge>
  );
}

export function TypeBadge({ type, size = "sm" }: { type: VisitType; size?: "sm" | "md" }) {
  const { label, tone, Icon } = visit[type];
  return (
    <Badge tone={tone} size={size} icon={<Icon aria-hidden />}>
      {label}
    </Badge>
  );
}
