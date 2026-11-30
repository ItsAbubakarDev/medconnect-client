"use client";

import { useEffect, useState } from "react";

import { NotificationItem } from "@/components/notifications";
import { RequireRole } from "@/components/require-role";
import { Alert, Button, Card, Container, EmptyState, ErrorState, PageHeader, TabPanel, Tabs } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { useNotifications } from "@/lib/notifications";
import type { AppNotification, NotificationPage } from "@/lib/types";

const PAGE_SIZE = 20;
type Filter = "all" | "unread";

interface ListState {
  filter: Filter;
  items: AppNotification[];
  hasMore: boolean;
  error?: string;
}

function query(filter: Filter, before?: number) {
  const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
  if (filter === "unread") params.set("unread", "true");
  if (before) params.set("before", String(before));
  return `/notifications?${params}`;
}

/** Row-shaped placeholders that match NotificationItem's layout. */
function RowsSkeleton() {
  return (
    <Card padding="none" className="overflow-hidden">
      <ul role="status" aria-label="Loading notifications" className="divide-y divide-line">
        {Array.from({ length: 5 }, (_, i) => (
          <li key={i} className="flex gap-3 px-4 py-3" aria-hidden>
            <div className="skeleton size-9 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2 py-1">
              <div className="skeleton h-3.5 w-2/5" />
              <div className="skeleton h-3.5 w-4/5" />
              <div className="skeleton h-3 w-1/5" />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function NotificationsList() {
  const live = useNotifications();
  const version = live?.version ?? 0;
  const [filter, setFilter] = useState<Filter>("all");
  const [list, setList] = useState<ListState | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  // Bumped by "Try again": refetches the first page without waiting for a live change.
  const [attempt, setAttempt] = useState(0);

  // The first page refetches whenever anything changes (a new notification, one read in
  // another tab); pages loaded further down are kept.
  useEffect(() => {
    let cancelled = false;
    api<NotificationPage>(query(filter))
      .then((page) => {
        if (cancelled) return;
        setList((prev) => {
          if (!prev || prev.filter !== filter) return { filter, items: page.items, hasMore: page.has_more };
          const oldest = page.items.at(-1)?.id ?? Infinity;
          const older = page.has_more ? prev.items.filter((n) => n.id < oldest) : [];
          return { filter, items: [...page.items, ...older], hasMore: older.length ? prev.hasMore : page.has_more };
        });
      })
      .catch(
        (e) =>
          !cancelled &&
          setList((prev) => (prev?.filter === filter ? prev : { filter, items: [], hasMore: false, error: messageOf(e) })),
      );
    return () => {
      cancelled = true;
    };
  }, [filter, version, attempt]);

  async function loadMore() {
    if (!list?.items.length) return;
    setLoadingMore(true);
    try {
      const page = await api<NotificationPage>(query(list.filter, list.items.at(-1)!.id));
      setList((prev) => prev && { ...prev, items: [...prev.items, ...page.items], hasMore: page.has_more });
    } catch (e) {
      setList((prev) => prev && { ...prev, error: messageOf(e) });
    } finally {
      setLoadingMore(false);
    }
  }

  function retry() {
    setList((prev) => prev && { ...prev, error: undefined });
    setAttempt((a) => a + 1);
  }

  const markLocal = (id?: number) =>
    setList((prev) => {
      if (!prev) return prev;
      const now = new Date().toISOString();
      return {
        ...prev,
        items: prev.items.map((n) => ((id === undefined || n.id === id) && !n.read_at ? { ...n, read_at: now } : n)),
      };
    });

  const current = list?.filter === filter ? list : null;
  const unread = live?.unreadCount ?? 0;

  return (
    <Container size="narrow" className="py-8 lg:py-10">
      <PageHeader
        title="Notifications"
        subtitle={unread ? `${unread} unread` : "You're all caught up."}
        actions={
          <Button
            variant="secondary"
            disabled={unread === 0}
            onClick={() => {
              markLocal();
              void live?.markAllRead();
            }}
          >
            Mark all as read
          </Button>
        }
      />

      <Tabs
        className="mt-6"
        label="Show"
        idBase="notifications"
        value={filter}
        onChange={setFilter}
        items={[
          { key: "all", label: "All" },
          { key: "unread", label: "Unread", count: unread },
        ]}
      />

      <TabPanel idBase="notifications" value={filter} className="mt-6">
        {!current && <RowsSkeleton />}
        {current?.error && current.items.length === 0 && <ErrorState message={current.error} onRetry={retry} />}
        {current?.error && current.items.length > 0 && (
          <Alert
            tone="error"
            className="mb-4"
            action={
              <Button variant="secondary" size="sm" onClick={retry}>
                Try again
              </Button>
            }
          >
            {current.error}
          </Alert>
        )}
        {current && !current.error && current.items.length === 0 && (
          <EmptyState illustration="bell" title={filter === "unread" ? "No unread notifications" : "No notifications yet"}>
            Bookings, confirmations, cancellations and reminders for your appointments will show up here.
          </EmptyState>
        )}
        {current && current.items.length > 0 && (
          <Card padding="none" className="overflow-hidden">
            <ul className="divide-y divide-line">
              {current.items.map((n) => (
                <NotificationItem key={n.id} notification={n} onRead={markLocal} />
              ))}
            </ul>
          </Card>
        )}
        {current?.hasMore && (
          <div className="mt-4 text-center">
            <Button variant="secondary" onClick={loadMore} loading={loadingMore}>
              {loadingMore ? "Loading…" : "Show older"}
            </Button>
          </div>
        )}
      </TabPanel>
    </Container>
  );
}

export default function NotificationsPage() {
  return (
    <RequireRole>
      <NotificationsList />
    </RequireRole>
  );
}
