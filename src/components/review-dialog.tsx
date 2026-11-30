"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { api, messageOf } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useDiscardConfirm } from "@/lib/leave-guard";
import type { OwnReview, PatientAppointment } from "@/lib/types";
import { useNow } from "@/lib/use-now";
import { useFocusTrap } from "@/lib/use-focus-trap";

import { ConfirmDialog } from "./confirm-dialog";
import { StarPicker, Stars } from "./rating";
import { Alert, Button, Checkbox, DialogShell, Field, IconButton, Illustration, Textarea, useLockBodyScroll } from "./ui";

const COMMENT_MAX = 1000;

/** How the review will be signed: first name + last initial, as the server does it. */
export function publicName(fullName: string | null, anonymous: boolean): string {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (anonymous || parts.length === 0) return "Anonymous patient";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/** Whether a new review can still be left (and an existing one edited) for this visit. */
export function reviewWindowOpen(a: PatientAppointment, now: number | null): boolean {
  return (
    a.status === "completed" && a.review_open_until !== null && now !== null && now <= new Date(a.review_open_until).getTime()
  );
}

function DoctorReply({ doctorName, reply }: { doctorName: string; reply: string }) {
  return (
    <div className="rounded-card-sm border-s-4 border-brand-600 bg-brand-50 px-4 py-3">
      <p className="text-eyebrow text-brand-800">Reply from {doctorName}</p>
      <p className="mt-1 whitespace-pre-line break-words text-sm text-slate-700">{reply}</p>
    </div>
  );
}

/**
 * Leave, edit or delete the review of one completed visit. Within the review window the
 * patient can write or change it; after it they can still read it (and the doctor's reply)
 * and delete it.
 */
export function ReviewDialog({
  appointment,
  doctorName,
  patientName,
  onClose,
  onChanged,
}: {
  appointment: PatientAppointment;
  doctorName: string;
  patientName: string | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const existing = appointment.review;
  const now = useNow();
  const windowOpen = reviewWindowOpen(appointment, now);
  const editable = existing ? existing.can_edit : windowOpen;
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [comment, setComment] = useState(existing?.comment ?? "");
  const [anonymous, setAnonymous] = useState(existing?.is_anonymous ?? false);
  const [communication, setCommunication] = useState(existing?.rating_communication ?? 0);
  const [clinic, setClinic] = useState(existing?.rating_clinic ?? 0);
  const [waiting, setWaiting] = useState(existing?.rating_waiting ?? 0);
  const clinicVisit = appointment.consultation_type === "clinic";
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<OwnReview | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useFocusTrap(panel);
  useLockBodyScroll();
  // Closing with a rating or words not yet posted asks "Discard your changes?" first.
  const [initialValues] = useState(() => JSON.stringify([rating, comment, anonymous, communication, clinic, waiting]));
  const dirty = editable && !saved && JSON.stringify([rating, comment, anonymous, communication, clinic, waiting]) !== initialValues;
  const { requestClose, discardDialog, asking } = useDiscardConfirm(dirty, onClose);
  const closeRef = useRef(requestClose);
  const blockedRef = useRef(false);
  useEffect(() => {
    closeRef.current = requestClose;
    blockedRef.current = asking || confirmDelete; // Escape then belongs to the question on top
  });

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.querySelector<HTMLElement>("input, textarea, button:not([data-close])")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !blockedRef.current && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!rating) {
      setError("Choose a rating from 1 to 5 stars.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body = {
        rating, comment: comment.trim() || null, is_anonymous: anonymous,
        rating_communication: communication || null, rating_waiting: waiting || null,
        rating_clinic: clinicVisit ? clinic || null : null,
      };
      const review = await api<OwnReview>(`/appointments/${appointment.id}/review`, {
        method: existing ? "PUT" : "POST",
        body,
      });
      setSaved(review);
      onChanged();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    await api(`/appointments/${appointment.id}/review`, { method: "DELETE" });
    setConfirmDelete(false);
    onChanged();
    onClose();
  }

  const when = formatDate(appointment.slot.date);
  const footer = "flex flex-col-reverse gap-2 border-t border-line bg-surface-tint px-5 py-4 sm:flex-row sm:px-6";
  return (
    <>
      <DialogShell panelRef={panel} size="lg" labelledBy="review-title" describedBy="review-desc" padded={false} onBackdrop={() => !saving && requestClose()}>
        <div className="flex items-start gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <h2 id="review-title" className="text-h4 text-ink">
              {saved ? "Thank you for your review" : existing ? (editable ? "Edit your review" : "Your review") : "Rate your visit"}
            </h2>
            <p id="review-desc" className="mt-0.5 text-sm text-slate-600">
              {doctorName} · visit on {when}
            </p>
          </div>
          <IconButton label="Close" size="sm" data-close onClick={saved ? onClose : requestClose} disabled={saving} className="-mr-2 -mt-1 text-slate-500">
            <X aria-hidden />
          </IconButton>
        </div>

        {saved ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 text-center sm:px-6">
              <Illustration name="success" className="mx-auto h-28" />
              <p className="mt-4 text-h4 text-ink">Your review is published</p>
              <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-600">
                It&apos;s on {doctorName}&apos;s profile as <span className="font-semibold text-ink">{saved.reviewer_name}</span>. You can edit it until{" "}
                {formatDate(saved.editable_until.slice(0, 10))}.
              </p>
            </div>
            <div className={`${footer} sm:justify-end`}>
              <Button onClick={onClose}>Done</Button>
            </div>
          </>
        ) : editable ? (
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6">
              <StarPicker value={rating} onChange={setRating} disabled={saving} />
              <fieldset className="space-y-2 rounded-card-sm border border-line p-3">
                <legend className="px-1 text-sm font-semibold text-ink">More detail (optional)</legend>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>How well the doctor explained and listened</span>
                  <StarPicker name="rating-communication" label="Communication" required={false} size={22} value={communication} onChange={setCommunication} disabled={saving} />
                </div>
                {clinicVisit && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>The clinic (cleanliness, staff)</span>
                    <StarPicker name="rating-clinic" label="Clinic" required={false} size={22} value={clinic} onChange={setClinic} disabled={saving} />
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>Waiting time</span>
                  <StarPicker name="rating-waiting" label="Waiting time" required={false} size={22} value={waiting} onChange={setWaiting} disabled={saving} />
                </div>
              </fieldset>
              <Field label="Your comments" htmlFor="review-comment" optional hint={`${comment.length}/${COMMENT_MAX}`}>
                <Textarea
                  id="review-comment"
                  rows={4}
                  maxLength={COMMENT_MAX}
                  value={comment}
                  placeholder="How was the consultation? Was the doctor on time and easy to talk to?"
                  onChange={(e) => setComment(e.target.value)}
                />
              </Field>
              <Alert tone="warning">Don&apos;t include personal medical details. Reviews are public.</Alert>
              <Checkbox
                label="Post anonymously"
                hint={
                  <>
                    Shown as <span className="font-semibold">{publicName(patientName, anonymous)}</span> — your full name is never shown.
                  </>
                }
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
              />
              {existing?.reply && <DoctorReply doctorName={doctorName} reply={existing.reply} />}
              {error && <Alert tone="error">{error}</Alert>}
            </div>
            <div className={`${footer} sm:justify-between`}>
              {existing ? (
                <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={saving}>
                  Delete review
                </Button>
              ) : (
                <span className="hidden sm:block" />
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button variant="secondary" onClick={requestClose} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" loading={saving} disabled={!rating}>
                  {saving ? "Saving…" : existing ? "Save changes" : "Post review"}
                </Button>
              </div>
            </div>
          </form>
        ) : existing ? (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
              <div>
                <Stars value={existing.rating} size={20} />
                {existing.comment && <p className="mt-2 whitespace-pre-line break-words text-slate-700">{existing.comment}</p>}
                <p className="mt-2 text-sm text-slate-500">Shown as {existing.reviewer_name}</p>
              </div>
              {existing.reply && <DoctorReply doctorName={doctorName} reply={existing.reply} />}
              <p className="text-sm text-slate-600">The 30 days for editing this review have passed. You can still delete it.</p>
            </div>
            <div className={`${footer} sm:justify-between`}>
              <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                Delete review
              </Button>
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
              <p className="text-slate-700">Reviews can be left within 30 days of a completed visit, and this one has passed.</p>
            </div>
            <div className={`${footer} sm:justify-end`}>
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
            </div>
          </>
        )}
      </DialogShell>
      {discardDialog}
      {confirmDelete && (
        <ConfirmDialog
          title="Delete your review?"
          confirmLabel="Delete review"
          busyLabel="Deleting…"
          tone="danger"
          onConfirm={remove}
          onClose={() => setConfirmDelete(false)}
        >
          <p>It&apos;s removed from {doctorName}&apos;s profile and rating straight away. This can&apos;t be undone.</p>
          {!windowOpen && <p>The review window has closed, so you won&apos;t be able to review this visit again.</p>}
        </ConfirmDialog>
      )}
    </>
  );
}
