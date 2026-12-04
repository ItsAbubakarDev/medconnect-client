"use client";

import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  CalendarX,
  CircleCheck,
  Clock,
  FileText,
  MessageSquare,
  Pill,
  Repeat,
  Star,
  Video,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { useAuth } from "@/lib/auth";
import { addDays, clinicNow, formatTime } from "@/lib/format";
import { notificationHref, timeAgo, useNotifications } from "@/lib/notifications";
import type { AppNotification, NotificationType } from "@/lib/types";
import { useNow } from "@/lib/use-now";

import { StatusBadge } from "./status-badge";
import { Button, ButtonLink, EmptyState, IconButton, SkeletonText, cx, focusRing } from "./ui";

/** One icon per kind of notification, so a row can be told apart at a glance. */
const KIND_ICONS: Partial<Record<NotificationType, LucideIcon>> = {
  booking_requested: CalendarPlus,
  new_booking: CalendarPlus,
  appointment_confirmed: CalendarCheck,
  appointment_completed: CircleCheck,
  request_not_confirmed: CalendarX,
  appointment_cancelled: CalendarX,
  appointment_expired: CalendarX,
  reminder_day_before: Clock,
  reminder_starting_soon: Clock,
  request_needs_attention: AlertTriangle,
  clinical_alert: AlertTriangle,
  needs_completion: AlertTriangle,
  reschedule_requested: CalendarClock,
  call_joined: Video,
  history_updated: FileText,
  consultation_added: FileText,
  prescription_issued: Pill,
  prescription_updated: Pill,
  prescription_cancelled: Pill,
  review_received: Star,
  review_replied: MessageSquare,
  follow_up_recommended: Repeat,
  follow_up_due: Repeat,
  follow_up_removed: Repeat,
  follow_up_booked: Repeat,
};

function KindIcon({ type, unread }: { type: NotificationType; unread: boolean }) {
  const Icon = KIND_ICONS[type] ?? Bell;
  return (
    <span className="relative mt-0.5 shrink-0">
      <span className={cx("flex size-9 items-center justify-center rounded-full", unread ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-500")}>
        <Icon className="size-4.5" aria-hidden />
      </span>
      {unread && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-brand-600 ring-2 ring-white" aria-hidden />}
    </span>
  );
}

/** "Today, 10:30 AM" / "Tomorrow, 10:30 AM" for an appointment that's still on — computed
 * live, since the stored text uses absolute dates. */
function dayHint(n: AppNotification, nowMs: number | null): string | null {
  const a = n.appointment;
  if (!a || nowMs === null || (a.status !== "pending" && a.status !== "confirmed")) return null;
  const today = clinicNow(nowMs).date;
  if (a.date === today) return `Today, ${formatTime(a.start_time)}`;
  if (a.date === addDays(today, 1)) return `Tomorrow, ${formatTime(a.start_time)}`;
  return null;
}

export function NotificationItem({
  notification: n,
  onOpen,
  onRead,
}: {
  notification: AppNotification;
  /** Called when the notification is followed (e.g. to close the panel). */
  onOpen?: () => void;
  /** Called when it's marked read, so a list of its own can update at once. */
  onRead?: (id: number) => void;
}) {
  const { session } = useAuth();
  const live = useNotifications();
  const now = useNow();
  const unread = n.read_at === null;
  const hint = dayHint(n, now);
  if (!session || !live) return null;
  const read = () => {
    onRead?.(n.id);
    void live.markRead(n.id);
  };

  return (
    <li className={cx("flex min-h-11 items-start gap-1", unread ? "bg-brand-50/50" : "bg-surface")}>
      <Link
        href={notificationHref(n, session.role)}
        onClick={() => {
          if (unread) read();
          onOpen?.();
        }}
        className={cx("flex min-w-0 flex-1 gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-tint", focusRing)}
      >
        <KindIcon type={n.type} unread={unread} />
        <span className="min-w-0 flex-1">
          <span className={cx("block text-sm", unread ? "font-semibold text-ink" : "font-medium text-slate-700")}>
            {n.title}
            {unread && <span className="sr-only"> (unread)</span>}
          </span>
          <span className="mt-0.5 block break-words text-sm text-slate-600">{n.body}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <time dateTime={n.created_at}>{now !== null ? timeAgo(n.created_at, now) : ""}</time>
            {n.appointment && <StatusBadge status={n.appointment.status} />}
            {hint && <span className="font-medium text-brand-800">{hint}</span>}
          </span>
        </span>
      </Link>
      {unread && (
        <Button variant="ghost" size="sm" className="me-2 mt-1.5 shrink-0" onClick={read} aria-label={`Mark "${n.title}" as read`}>
          Mark read
        </Button>
      )}
    </li>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function NotificationBell() {
  const live = useNotifications();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Focus moves into the panel when it opens and back to the bell when it closes — unless the
  // user closed it by clicking something else, which then keeps the focus it just took.
  useEffect(() => {
    if (!open) return;
    const el = panel.current;
    const trigger = button.current;
    (el?.querySelector<HTMLElement>(FOCUSABLE) ?? el)?.focus();
    return () => {
      const active = document.activeElement;
      if (!active || active === document.body) trigger?.focus();
    };
  }, [open]);

  if (!live) return null;
  const { unreadCount, recent, loaded, markAllRead } = live;
  const badge = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div ref={box} className="relative">
      <IconButton
        ref={button}
        label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
        variant="ghost"
        className="relative text-slate-700 hover:bg-slate-100"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell aria-hidden />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-pill bg-danger-600 px-1 text-xs font-bold leading-none text-white" aria-hidden>
            {badge}
          </span>
        )}
      </IconButton>

      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-label="Notifications"
          tabIndex={-1}
          className={cx(
            "fixed inset-x-4 top-[calc(var(--header-h)+0.5rem)] overflow-hidden rounded-card border border-line bg-surface shadow-overlay z-(--z-dropdown) animate-pop-in outline-none",
            "sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[min(24rem,calc(100vw-2rem))]",
          )}
        >
          <div className="flex min-h-14 items-center justify-between gap-2 border-b border-line ps-4 pe-2">
            <p className="font-semibold text-ink">
              Notifications{unreadCount > 0 && <span className="font-normal text-slate-500"> · {unreadCount} unread</span>}
            </p>
            <Button variant="ghost" size="sm" onClick={() => void markAllRead()} disabled={unreadCount === 0}>
              Mark all as read
            </Button>
          </div>
          <div className="max-h-[min(65vh,28rem)] overflow-y-auto">
            {!loaded ? (
              <div role="status" aria-live="polite" className="p-4">
                <span className="sr-only">Loading notifications…</span>
                <SkeletonText lines={4} />
              </div>
            ) : recent.length === 0 ? (
              <EmptyState compact illustration="bell" title="No notifications yet" className="m-3">
                Bookings, confirmations and reminders will show up here.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {recent.map((n) => (
                  <NotificationItem key={n.id} notification={n} onOpen={() => setOpen(false)} />
                ))}
              </ul>
            )}
          </div>
          <div className="border-t border-line p-2">
            <ButtonLink href="/notifications" variant="ghost" size="sm" className="w-full" onClick={() => setOpen(false)}>
              See all notifications
            </ButtonLink>
          </div>
        </div>
      )}
    </div>
  );
}

const TOAST_MS = 8_000;

/** The card itself: it owns the auto-dismiss timer, which pauses while hovered or focused. */
function ToastCard({ notification, href, onView, onDismiss }: { notification: AppNotification; href: string; onView: () => void; onDismiss: () => void }) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(onDismiss, TOAST_MS);
    return () => clearTimeout(timer);
  }, [paused, onDismiss]);

  return (
    <div
      className="pointer-events-auto w-full rounded-card border border-line border-l-4 border-l-brand-600 bg-surface p-4 shadow-overlay animate-slide-in-up"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
          <Bell className="size-4.5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">{notification.title}</p>
          <p className="mt-0.5 break-words text-sm text-slate-600">{notification.body}</p>
          <ButtonLink href={href} variant="ghost" size="sm" className="-ms-3 mt-1" onClick={onView}>
            View
          </ButtonLink>
        </div>
        <IconButton label="Dismiss" size="sm" className="-me-2 -mt-2 text-slate-500 hover:text-ink" onClick={onDismiss}>
          <X aria-hidden />
        </IconButton>
      </div>
    </div>
  );
}

/** A brief heads-up when a notification arrives while the page is open. */
export function NotificationToast() {
  const { session } = useAuth();
  const live = useNotifications();
  const incoming = live?.incoming ?? null;

  if (!session || !live) return null;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--float-bottom)+3.5rem)] z-(--z-toast) flex justify-end sm:left-auto sm:right-6 sm:w-96"
    >
      {incoming && (
        <ToastCard
          key={incoming.id}
          notification={incoming}
          href={notificationHref(incoming, session.role)}
          onView={() => void live.markRead(incoming.id)}
          onDismiss={live.dismissIncoming}
        />
      )}
    </div>
  );
}
