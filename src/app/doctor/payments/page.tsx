"use client";

import { Banknote, CheckCircle2, Hourglass, Landmark } from "lucide-react";
import { useEffect, useState } from "react";

import { RequireRole } from "@/components/require-role";
import { PaymentBadge, TypeBadge } from "@/components/status-badge";
import {
  Badge,
  Card,
  Container,
  EmptyState,
  ErrorState,
  Field,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  SkeletonText,
  StatCard,
} from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { METHOD_LABELS } from "@/lib/discovery";
import { formatDate, formatTime } from "@/lib/format";
import type { DoctorPaymentPage, PaymentStatus } from "@/lib/types";

const money = (v: string | null) => (v === null ? "—" : `Rs ${Number(v).toLocaleString("en-PK")}`);
const PAGE = 20;

function PaymentsPage() {
  const [status, setStatus] = useState<"" | PaymentStatus>("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<DoctorPaymentPage | null>(null);
  const [version, setVersion] = useState(0);
  // Each request is keyed by its filters; a result or error only counts for the current key,
  // so a page or filter change shows as busy (the previous list stays on screen, dimmed) and an
  // old error never lingers over a new request.
  const key = `${status}|${page}|${version}`;
  const [settled, setSettled] = useState<{ key: string; error?: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), page_size: String(PAGE) });
    if (status) params.set("status", status);
    api<DoctorPaymentPage>(`/doctors/me/payments?${params}`)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setSettled({ key });
      })
      .catch((e) => !cancelled && setSettled({ key, error: messageOf(e) }));
    return () => {
      cancelled = true;
    };
  }, [status, page, version, key]);

  const busy = settled?.key !== key;
  const error = settled?.key === key ? (settled.error ?? null) : null;
  const loading = !data && !error;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;

  return (
    <Container className="max-w-5xl py-8 lg:py-10">
      <PageHeader
        eyebrow="Doctor dashboard"
        title="Payments"
        subtitle="Fees for your appointments. In-clinic fees are paid to you at the clinic (mark them paid from your dashboard). Online consultations are paid to Hamara Doctor, which passes the money on to you."
      />
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Paid" value={data ? money(data.paid_total) : "—"} icon={<Banknote aria-hidden />} tone="success" loading={loading} />
        <StatCard label="Still to be paid" value={data ? money(data.pending_total) : "—"} icon={<Hourglass aria-hidden />} tone="warning" loading={loading} />
        <StatCard
          label="Online fees Hamara Doctor holds for you"
          value={data ? money(data.unsettled_total) : "—"}
          icon={<Landmark aria-hidden />}
          tone="info"
          loading={loading}
        />
      </div>
      <div className="mt-6 sm:w-60">
        <Field label="Show" htmlFor="pay-status">
          <Select
            id="pay-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as "" | PaymentStatus);
              setPage(1);
            }}
          >
            <option value="">All payments</option>
            <option value="pending">Pending</option>
            <option value="paid">Paid</option>
            <option value="failed">Not found</option>
            <option value="refunded">Refunded</option>
            <option value="partially_refunded">Partly refunded</option>
            <option value="cancelled">Nothing to pay</option>
          </Select>
        </Field>
      </div>
      <div className="mt-4 space-y-3" aria-busy={busy || undefined}>
        {error && !data && <ErrorState message={error} onRetry={() => setVersion((v) => v + 1)} retrying={busy} />}
        {error && data && <ErrorState message={error} onRetry={() => setVersion((v) => v + 1)} retrying={busy} className="py-6" />}
        {loading && (
          <div role="status" aria-label="Loading payments" className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <Card key={i}>
                <div className="flex justify-between gap-4">
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/3" />
                    <SkeletonText lines={1} />
                    <div className="flex gap-2 pt-1">
                      <Skeleton className="h-6 w-20 rounded-pill" />
                      <Skeleton className="h-6 w-16 rounded-pill" />
                    </div>
                  </div>
                  <Skeleton className="h-6 w-20" />
                </div>
              </Card>
            ))}
          </div>
        )}
        {data?.items.length === 0 && (
          <EmptyState title={status ? "No payments match this filter" : "No payments yet"} illustration="empty">
            {status ? "Try another status." : "Fees appear here once patients book appointments with you."}
          </EmptyState>
        )}
        <div className={busy && data ? "space-y-3 opacity-60 transition-opacity duration-150" : "space-y-3"}>
          {data?.items.map((p) => (
            <Card key={p.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold text-ink">{p.patient_name ?? "Patient"}</p>
                  <p className="break-all text-sm text-slate-600">
                    {p.appointment_date ? `${formatDate(p.appointment_date.slice(0, 10))} at ${formatTime(p.appointment_date.slice(11, 19))}` : ""}
                    {" · "}
                    {METHOD_LABELS[p.method]}
                    {p.reference && ` · ref ${p.reference}`}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <TypeBadge type={p.consultation_type} />
                    <PaymentBadge payment={p} />
                    {p.collector === "medconnect" && p.status === "paid" && (
                      <Badge tone={p.settled_at ? "success" : "neutral"} icon={p.settled_at ? <CheckCircle2 aria-hidden /> : <Hourglass aria-hidden />}>
                        {p.settled_at ? `Settled ${formatDate(p.settled_at.slice(0, 10))}` : "Not settled yet"}
                      </Badge>
                    )}
                  </div>
                </div>
                <p className="shrink-0 text-lg font-bold text-ink">{money(p.amount)}</p>
              </div>
            </Card>
          ))}
        </div>
      </div>
      {data && data.total > PAGE && <Pagination className="mt-6" page={page} totalPages={totalPages} onChange={setPage} />}
    </Container>
  );
}

export default function Page() {
  return (
    <RequireRole role="doctor" allowAssistant>
      <PaymentsPage />
    </RequireRole>
  );
}
