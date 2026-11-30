"use client";

import { MessageSquareReply, Star } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import type { FormEvent } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { RatingSummaryView, ReviewItem } from "@/components/rating";
import { RequireRole } from "@/components/require-role";
import {
  Alert,
  Button,
  Card,
  Container,
  EmptyState,
  ErrorState,
  Field,
  PageHeader,
  PageLoading,
  Pagination,
  SectionHeading,
  Skeleton,
  SkeletonText,
  Textarea,
} from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useDiscardConfirm } from "@/lib/leave-guard";
import type { DoctorReview, DoctorReviewPage } from "@/lib/types";

const PAGE_SIZE = 10;
const REPLY_MAX = 1000;

/** Write or edit the one public reply to a review. */
function ReplyForm({
  review,
  onDone,
  onCancel,
}: {
  review: DoctorReview;
  onDone: (r: DoctorReview) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(review.reply ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Cancelling (or leaving the page) with a reply typed but not posted asks first.
  const { requestClose, discardDialog } = useDiscardConfirm(text.trim() !== (review.reply ?? "").trim(), onCancel);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      onDone(await api<DoctorReview>(`/doctors/me/reviews/${review.id}/reply`, { method: "PUT", body: { reply: text.trim() } }));
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="w-full space-y-3">
      <Field label="Your public reply" htmlFor={`reply-${review.id}`} hint={`${text.length}/${REPLY_MAX}`}>
        <Textarea
          id={`reply-${review.id}`}
          rows={3}
          required
          maxLength={REPLY_MAX}
          value={text}
          autoFocus
          placeholder="Thank the patient, or respond to their feedback. Don't include medical details."
          onChange={(e) => setText(e.target.value)}
        />
      </Field>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={saving} disabled={!text.trim()}>
          {saving ? "Posting…" : review.reply ? "Save reply" : "Post reply"}
        </Button>
        <Button variant="secondary" size="sm" onClick={requestClose} disabled={saving}>
          Cancel
        </Button>
      </div>
      {discardDialog}
    </form>
  );
}

function ReviewsSkeleton() {
  return (
    <div role="status" aria-label="Loading reviews" className="space-y-6">
      <Card>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="shrink-0 space-y-2 sm:w-36">
            <Skeleton className="mx-auto h-10 w-16" />
            <Skeleton className="mx-auto h-4 w-24" />
          </div>
          <SkeletonText lines={5} className="flex-1" />
        </div>
      </Card>
      <Card>
        <div className="divide-y divide-line">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2 py-4">
              <Skeleton className="h-4 w-1/3" />
              <SkeletonText lines={2} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function ReviewsPage() {
  const { displayName } = useAuth();
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ key: string; data?: DoctorReviewPage; error?: string } | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<DoctorReview | null>(null);
  const key = `${page}|${version}`;

  useEffect(() => {
    let cancelled = false;
    api<DoctorReviewPage>(`/doctors/me/reviews?page=${page}&page_size=${PAGE_SIZE}`)
      .then((data) => !cancelled && setState({ key, data }))
      .catch((e) => !cancelled && setState((prev) => (prev?.data ? prev : { key, error: messageOf(e) })));
    return () => {
      cancelled = true;
    };
  }, [page, version, key]);

  const data = state?.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const reload = () => setVersion((v) => v + 1);

  return (
    <Container size="narrow" className="py-8 lg:py-10">
      <PageHeader
        eyebrow="Doctor dashboard"
        title="Reviews"
        subtitle="What patients said after their visits. You can post one public reply to each review; reviews themselves can't be edited or removed."
      />
      <div className="mt-6 space-y-6">
        {!state && <ReviewsSkeleton />}
        {state?.error && <ErrorState message={state.error} onRetry={reload} />}
        {data && (
          <>
            <Card as="section">
              <SectionHeading title="Your rating" className="mb-4" />
              <RatingSummaryView summary={data.summary} />
              {data.unreplied > 0 && (
                <p className="mt-4 flex items-center gap-2 text-sm font-medium text-warning-800">
                  <MessageSquareReply className="size-4 shrink-0" aria-hidden />
                  {data.unreplied} review{data.unreplied === 1 ? "" : "s"} waiting for a reply.
                </p>
              )}
            </Card>
            {data.items.length === 0 ? (
              <EmptyState
                title="No reviews yet"
                illustration={
                  <span className="flex size-20 items-center justify-center rounded-full bg-accent-50 text-accent-700" aria-hidden>
                    <Star className="size-10" />
                  </span>
                }
              >
                Patients are invited to review their visit when you mark the appointment completed.
              </EmptyState>
            ) : (
              <Card as="section">
                <div className="divide-y divide-line">
                  {data.items.map((r) => (
                    <ReviewItem
                      key={r.id}
                      review={editing === r.id ? { ...r, reply: null } : r}
                      doctorName={displayName ?? "you"}
                      actions={
                        editing === r.id ? (
                          <ReplyForm
                            review={r}
                            onCancel={() => setEditing(null)}
                            onDone={() => {
                              setEditing(null);
                              reload();
                            }}
                          />
                        ) : r.reply ? (
                          <>
                            <Button variant="secondary" size="sm" onClick={() => setEditing(r.id)}>
                              Edit reply
                            </Button>
                            <Button variant="danger" size="sm" onClick={() => setDeleting(r)}>
                              Delete reply
                            </Button>
                          </>
                        ) : (
                          <Button size="sm" icon={<MessageSquareReply aria-hidden />} onClick={() => setEditing(r.id)}>
                            Reply
                          </Button>
                        )
                      }
                    />
                  ))}
                </div>
              </Card>
            )}
            <Pagination page={page} totalPages={totalPages} onChange={setPage} />
          </>
        )}
      </div>

      {deleting && (
        <ConfirmDialog
          title="Delete your reply?"
          confirmLabel="Delete reply"
          busyLabel="Deleting…"
          tone="danger"
          onConfirm={async () => {
            await api(`/doctors/me/reviews/${deleting.id}/reply`, { method: "DELETE" });
            setDeleting(null);
            reload();
          }}
          onClose={() => setDeleting(null)}
        >
          <p>Your reply is removed from your public profile. The patient&apos;s review stays.</p>
        </ConfirmDialog>
      )}
    </Container>
  );
}

export default function Page() {
  return (
    <RequireRole role="doctor">
      <Suspense fallback={<PageLoading />}>
        <ReviewsPage />
      </Suspense>
    </RequireRole>
  );
}
