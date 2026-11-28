import type { AppointmentStatus, PaymentStatus, PaymentSummary, VisitType } from "@/lib/types";

const styles: Record<AppointmentStatus, { label: string; className: string }> = {
  pending: { label: "Awaiting confirmation", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  confirmed: { label: "Confirmed", className: "bg-brand-50 text-brand-800 ring-brand-200" },
  completed: { label: "Completed", className: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  cancelled: { label: "Cancelled", className: "bg-slate-100 text-slate-600 ring-slate-200" },
  expired: { label: "Expired", className: "bg-slate-100 text-slate-600 ring-slate-300" },
  no_show: { label: "Missed (no-show)", className: "bg-red-50 text-red-700 ring-red-200" },
};

const paymentStyles: Record<PaymentStatus, { label: string; className: string }> = {
  pending: { label: "Payment pending", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  paid: { label: "Paid", className: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  failed: { label: "Payment not found", className: "bg-red-50 text-red-700 ring-red-200" },
  refunded: { label: "Refunded", className: "bg-slate-100 text-slate-700 ring-slate-200" },
  partially_refunded: { label: "Partly refunded", className: "bg-slate-100 text-slate-700 ring-slate-200" },
  cancelled: { label: "Nothing to pay", className: "bg-slate-100 text-slate-500 ring-slate-200" },
};

/** Payment status, shown apart from the appointment's status. */
export function PaymentBadge({ payment }: { payment: PaymentSummary }) {
  const style = paymentStyles[payment.status];
  const label =
    payment.status === "pending" && payment.submitted_at
      ? "Payment being checked"
      : payment.refund_due
        ? "Refund due"
        : style.label;
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${style.className}`}>{label}</span>
  );
}

const typeStyles = {
  clinic: { label: "In-clinic", className: "bg-violet-50 text-violet-800 ring-violet-200" },
  video: { label: "Video", className: "bg-sky-50 text-sky-800 ring-sky-200" },
  audio: { label: "Audio call", className: "bg-teal-50 text-teal-800 ring-teal-200" },
} as const;

export function TypeBadge({ type }: { type: VisitType }) {
  const { label, className } = typeStyles[type];
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${className}`}>{label}</span>;
}

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  const { label, className } = styles[status];
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${className}`}>{label}</span>
  );
}
