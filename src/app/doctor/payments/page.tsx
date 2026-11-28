"use client";

import { useEffect, useState } from "react";

import { RequireRole } from "@/components/require-role";
import { PaymentBadge, TypeBadge } from "@/components/status-badge";
import { Alert, Button, Card, Container, EmptyState, Field, PageHeader, Select } from "@/components/ui";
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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), page_size: String(PAGE) });
    if (status) params.set("status", status);
    api<DoctorPaymentPage>(`/doctors/me/payments?${params}`)
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [status, page]);

  return (
    <Container className="max-w-5xl py-10">
      <PageHeader
        title="Payments"
        subtitle="Fees for your appointments. In-clinic fees are paid to you at the clinic (mark them paid from your dashboard). Online consultations are paid to MedConnect, which passes the money on to you."
      />
      {error && <Alert tone="error">{error}</Alert>}
      {data && (
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <Card><p className="text-sm text-slate-600">Paid</p><p className="mt-1 text-2xl font-bold text-ink">{money(data.paid_total)}</p></Card>
          <Card><p className="text-sm text-slate-600">Still to be paid</p><p className="mt-1 text-2xl font-bold text-ink">{money(data.pending_total)}</p></Card>
          <Card><p className="text-sm text-slate-600">Online fees MedConnect holds for you</p><p className="mt-1 text-2xl font-bold text-ink">{money(data.unsettled_total)}</p></Card>
        </div>
      )}
      <div className="mt-6 sm:w-60">
        <Field label="Show" htmlFor="pay-status">
          <Select id="pay-status" value={status} onChange={(e) => { setStatus(e.target.value as "" | PaymentStatus); setPage(1); }}>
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
      <div className="mt-4 space-y-3">
        {data?.items.length === 0 && <EmptyState title="No payments yet" />}
        {data?.items.map((p) => (
          <Card key={p.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-ink">{p.patient_name ?? "Patient"}</p>
                <p className="text-sm text-slate-600">
                  {p.appointment_date ? `${formatDate(p.appointment_date.slice(0, 10))} at ${formatTime(p.appointment_date.slice(11, 19))}` : ""}
                  {" · "}
                  {METHOD_LABELS[p.method]}
                  {p.reference && ` · ref ${p.reference}`}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <TypeBadge type={p.consultation_type} />
                  <PaymentBadge payment={p} />
                  {p.collector === "medconnect" && p.status === "paid" && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {p.settled_at ? `Settled ${formatDate(p.settled_at.slice(0, 10))}` : "Not settled yet"}
                    </span>
                  )}
                </div>
              </div>
              <p className="text-lg font-bold text-ink">{money(p.amount)}</p>
            </div>
          </Card>
        ))}
      </div>
      {data && data.total > PAGE && (
        <div className="mt-6 flex items-center justify-between">
          <Button variant="secondary" disabled={page === 1} onClick={() => setPage((n) => n - 1)}>Previous</Button>
          <span className="text-sm text-slate-600">Page {page} of {Math.ceil(data.total / PAGE)}</span>
          <Button variant="secondary" disabled={page * PAGE >= data.total} onClick={() => setPage((n) => n + 1)}>Next</Button>
        </div>
      )}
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
