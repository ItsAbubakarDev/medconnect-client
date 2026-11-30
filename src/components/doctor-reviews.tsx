"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";

import { api, messageOf } from "@/lib/api";
import type { PublicReview, ReviewPage } from "@/lib/types";

import { RatingSummaryView, ReviewItem } from "./rating";
import { Alert, Button, Card, ErrorState, SectionHeading, Skeleton, SkeletonText } from "./ui";

const PAGE_SIZE = 5;

/** The public reviews section of a doctor's profile: summary, breakdown, newest first. */
export function DoctorReviews({ doctorId, doctorName }: { doctorId: number; doctorName: string }) {
  const [first, setFirst] = useState<{ id: number; data?: ReviewPage; error?: string } | null>(null);
  const [more, setMore] = useState<{ id: number; items: PublicReview[]; page: number }>({ id: doctorId, items: [], page: 1 });
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api<ReviewPage>(`/doctors/${doctorId}/reviews?page=1&page_size=${PAGE_SIZE}`, { auth: false })
      .then((data) => !cancelled && setFirst({ id: doctorId, data }))
      .catch((e) => !cancelled && setFirst({ id: doctorId, error: messageOf(e) }));
    return () => {
      cancelled = true;
    };
  }, [doctorId, attempt]);

  const current = first?.id === doctorId ? first : null;
  const extra = more.id === doctorId ? more : { id: doctorId, items: [], page: 1 };
  const items = [...(current?.data?.items ?? []), ...extra.items];
  const total = current?.data?.total ?? 0;

  function retry() {
    setFirst(null);
    setAttempt((n) => n + 1);
  }

  async function loadMore() {
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = extra.page + 1;
      const page = await api<ReviewPage>(`/doctors/${doctorId}/reviews?page=${next}&page_size=${PAGE_SIZE}`, { auth: false });
      setMore({ id: doctorId, items: [...extra.items, ...page.items], page: next });
    } catch (e) {
      setMoreError(messageOf(e));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <Card as="section" className="scroll-mt-24">
      <SectionHeading title="Patient reviews" subtitle={`Only patients who completed a visit with ${doctorName} can leave a review.`} />
      <div className="mt-5">
        {!current && (
          <div role="status" aria-live="polite" className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <span className="sr-only">Loading reviews…</span>
            <div className="flex shrink-0 flex-col items-center gap-2 sm:w-36" aria-hidden>
              <Skeleton className="h-10 w-16" />
              <Skeleton className="h-4 w-24" />
            </div>
            <SkeletonText lines={5} className="flex-1" />
          </div>
        )}
        {current?.error && <ErrorState title="Reviews couldn't be loaded" message={current.error} onRetry={retry} />}
        {current?.data && <RatingSummaryView summary={current.data.summary} />}
      </div>
      {items.length > 0 && (
        <div className="mt-5 divide-y divide-line border-t border-line">
          {items.map((r) => (
            <ReviewItem key={r.id} review={r} doctorName={doctorName} />
          ))}
        </div>
      )}
      {moreError && (
        <Alert tone="error" className="mt-3" action={<Button variant="secondary" size="sm" onClick={loadMore} loading={loadingMore}>Try again</Button>}>
          {moreError}
        </Alert>
      )}
      {items.length < total && !moreError && (
        <Button variant="secondary" onClick={loadMore} loading={loadingMore} className="mt-4" icon={<ChevronDown aria-hidden />}>
          Show more reviews ({total - items.length} more)
        </Button>
      )}
    </Card>
  );
}
