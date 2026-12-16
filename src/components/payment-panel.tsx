"use client";

import { Banknote, Check, Copy, CreditCard } from "lucide-react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { api, messageOf } from "@/lib/api";
import { METHOD_LABELS, useDiscovery } from "@/lib/discovery";
import { formatFee } from "@/lib/format";
import type { Appointment, PaymentMethod } from "@/lib/types";

import { Alert, Button, Card, Field, IconButton, Input, Select, Stepper } from "./ui";

const STEPS = ["Choose method", "Pay", "Send reference", "Being checked"];

/** Copies `value` to the clipboard and says "Copied" for a moment. */
function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <IconButton
      label={copied ? "Copied" : label}
      size="sm"
      variant="subtle"
      className={copied ? "text-success-700" : ""}
      onClick={() =>
        navigator.clipboard
          ?.writeText(value)
          .then(() => setCopied(true))
          .catch(() => {})
      }
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
    </IconButton>
  );
}

/**
 * Paying for an online consultation: Hamara Doctor's one account (JazzCash / Easypaisa / bank),
 * then the transaction reference, which Hamara Doctor checks. In-clinic fees are paid at the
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
      <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-600">
        <Banknote className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Fee {amount}: {p.status === "paid" ? "paid at the clinic." : p.status === "cancelled" ? "nothing to pay." : "pay at the clinic (cash)."}
          {p.refund_due && " A refund is due from the clinic."}
        </span>
      </p>
    );
  }
  if (p.status === "paid" || p.status === "refunded" || p.status === "partially_refunded") {
    return (
      <p className="mt-2 flex items-start gap-1.5 text-sm font-medium text-success-800">
        <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          {p.status === "paid" ? `Paid ${amount} to Hamara Doctor.` : `Refunded ${formatFee(p.refunded_amount ?? p.amount)}.`}
          {p.refund_due && " Your refund is on its way."}
        </span>
      </p>
    );
  }
  if (closed || p.status === "cancelled") {
    return p.refund_due ? <p className="mt-2 text-sm text-slate-600">Hamara Doctor will refund your payment.</p> : null;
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
      <Card padding="sm" className="mt-3 border-info-200 bg-info-50/40">
        <Stepper steps={STEPS} current={3} />
        <Alert
          tone="info"
          className="mt-4"
          action={
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
              Correct the reference
            </Button>
          }
        >
          Thank you — Hamara Doctor is checking your {METHOD_LABELS[p.method]} payment of {amount} (reference{" "}
          <span className="break-all font-mono font-semibold">{p.reference}</span>).
        </Alert>
      </Card>
    );
  }

  const current = reference.trim().length >= 4 ? 2 : 1;
  return (
    <Card padding="sm" className="mt-3 border-warning-200 bg-warning-50/40">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-card-sm bg-warning-100 text-warning-800" aria-hidden>
          <CreditCard className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold text-ink">Pay {amount} for this online consultation</p>
          <p className="text-sm text-slate-600">Send the fee to Hamara Doctor&apos;s account, then paste the transaction reference here.</p>
        </div>
      </div>
      <Stepper steps={STEPS} current={current} className="mt-4" />
      {p.status === "failed" && (
        <Alert tone="error" className="mt-4">
          We couldn&apos;t find your last payment{p.failure_reason ? `: ${p.failure_reason}` : ""}. Please check and send the reference again.
        </Alert>
      )}
      {accounts.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600">Hamara Doctor will contact you with payment details.</p>
      ) : (
        <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Pay with" htmlFor={`pm-${appointment.id}`}>
            <Select id={`pm-${appointment.id}`} value={chosen} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {accounts.map((a) => (
                <option key={a.method} value={a.method}>
                  {a.label}
                </option>
              ))}
            </Select>
          </Field>
          {account && (
            <div className="rounded-card-sm border border-line bg-surface p-3 text-sm text-slate-700">
              <p className="text-xs font-medium text-slate-500">Send to Hamara Doctor&apos;s account</p>
              <p className="break-words font-semibold text-ink">{account.account_title}</p>
              <div className="mt-1 flex items-center gap-2">
                <p className="min-w-0 break-all font-mono text-base text-ink">{account.account_number}</p>
                <CopyButton value={account.account_number} label="Copy account number" />
              </div>
              {account.bank_name && <p className="text-xs text-slate-500">{account.bank_name}</p>}
            </div>
          )}
          <Field label="Transaction ID / reference" htmlFor={`ref-${appointment.id}`} required>
            <Input id={`ref-${appointment.id}`} required minLength={4} maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />
          </Field>
          <Field label="Paid by (name on the account)" htmlFor={`payer-${appointment.id}`} optional>
            <Input id={`payer-${appointment.id}`} maxLength={120} value={payer} onChange={(e) => setPayer(e.target.value)} />
          </Field>
          {error && (
            <div className="sm:col-span-2">
              <Alert tone="error">{error}</Alert>
            </div>
          )}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" loading={busy}>
              {busy ? "Sending…" : "I've paid — send the reference"}
            </Button>
            {editing && (
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      )}
    </Card>
  );
}
