"use client";

import { useState } from "react";
import type { FormEvent } from "react";

import { api, messageOf } from "@/lib/api";
import { METHOD_LABELS, useDiscovery } from "@/lib/discovery";
import { formatFee } from "@/lib/format";
import type { Appointment, PaymentMethod } from "@/lib/types";

import { Alert, Button, Field, Input, Select } from "./ui";

/**
 * Paying for an online consultation: MedConnect's one account (JazzCash / Easypaisa / bank),
 * then the transaction reference, which MedConnect checks. In-clinic fees are paid at the
 * clinic and only shown here.
 */
export function PaymentPanel({ appointment, onChanged }: { appointment: Appointment; onChanged: () => void }) {
  const ref = useDiscovery();
  const p = appointment.payment;
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [reference, setReference] = useState("");
  const [payer, setPayer] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!p) return null;
  const amount = formatFee(p.amount);
  const closed = appointment.status === "cancelled" || appointment.status === "expired";

  if (p.collector === "doctor") {
    return (
      <p className="mt-2 text-sm text-slate-600">
        Fee {amount}: {p.status === "paid" ? "paid at the clinic." : p.status === "cancelled" ? "nothing to pay." : "pay at the clinic (cash)."}
        {p.refund_due && " A refund is due from the clinic."}
      </p>
    );
  }
  if (p.status === "paid" || p.status === "refunded" || p.status === "partially_refunded") {
    return (
      <p className="mt-2 text-sm text-emerald-800">
        {p.status === "paid" ? `Paid ${amount} to MedConnect.` : `Refunded ${formatFee(p.refunded_amount ?? p.amount)}.`}
        {p.refund_due && " Your refund is on its way."}
      </p>
    );
  }
  if (closed || p.status === "cancelled") {
    return p.refund_due ? <p className="mt-2 text-sm text-slate-600">MedConnect will refund your payment.</p> : null;
  }
  const accounts = ref?.payments.online_methods ?? [];
  const chosen = (method || (accounts.some((a) => a.method === p.method) ? p.method : accounts[0]?.method)) as PaymentMethod | undefined;
  const account = accounts.find((a) => a.method === chosen);
  const waiting = p.status === "pending" && p.submitted_at && !editing;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/appointments/${appointment.id}/payment`, {
        method: "POST",
        body: { method: chosen, reference: reference.trim(), payer_name: payer.trim() || null },
      });
      setEditing(false);
      onChanged();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  if (waiting) {
    return (
      <div className="mt-3 rounded-lg bg-sky-50 p-3 text-sm text-sky-900">
        Thank you — MedConnect is checking your {METHOD_LABELS[p.method]} payment of {amount} (reference {p.reference}).{" "}
        <button type="button" className="font-semibold underline" onClick={() => setEditing(true)}>Correct the reference</button>
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
      <p className="font-semibold text-ink">Pay {amount} for this online consultation</p>
      {p.status === "failed" && (
        <p className="mt-1 text-red-700">We couldn&apos;t find your last payment{p.failure_reason ? `: ${p.failure_reason}` : ""}. Please check and send the reference again.</p>
      )}
      {accounts.length === 0 ? (
        <p className="mt-1 text-slate-600">MedConnect will contact you with payment details.</p>
      ) : (
        <form onSubmit={submit} className="mt-2 grid gap-3 sm:grid-cols-2">
          <Field label="Pay with" htmlFor={`pm-${appointment.id}`}>
            <Select id={`pm-${appointment.id}`} value={chosen} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {accounts.map((a) => <option key={a.method} value={a.method}>{a.label}</option>)}
            </Select>
          </Field>
          {account && (
            <div className="rounded-md bg-white p-2 text-slate-700">
              <p className="text-xs text-slate-500">Send to MedConnect&apos;s account</p>
              <p className="font-semibold text-ink">{account.account_title}</p>
              <p className="font-mono">{account.account_number}</p>
              {account.bank_name && <p className="text-xs">{account.bank_name}</p>}
            </div>
          )}
          <Field label="Transaction ID / reference" htmlFor={`ref-${appointment.id}`}>
            <Input id={`ref-${appointment.id}`} required minLength={4} maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />
          </Field>
          <Field label="Paid by (name on the account)" htmlFor={`payer-${appointment.id}`} hint="Optional">
            <Input id={`payer-${appointment.id}`} maxLength={120} value={payer} onChange={(e) => setPayer(e.target.value)} />
          </Field>
          {error && <div className="sm:col-span-2"><Alert tone="error">{error}</Alert></div>}
          <div className="sm:col-span-2 flex gap-2">
            <Button type="submit" size="sm" disabled={busy}>{busy ? "Sending…" : "I've paid — send the reference"}</Button>
            {editing && <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
          </div>
        </form>
      )}
    </div>
  );
}
