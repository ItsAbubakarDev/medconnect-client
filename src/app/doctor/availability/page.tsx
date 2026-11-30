"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowRight, CalendarOff, CalendarPlus, Hourglass, Lock, Plus, Save, X } from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { RequireRole } from "@/components/require-role";
import {
  Alert,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  Container,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Input,
  PageHeader,
  PageLoading,
  ScrollRow,
  Select,
  Skeleton,
  SkeletonText,
  Tabs,
  cx,
  focusRing,
} from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { addDays, clinicToday, formatDate, formatDayShort, formatTime, WEEKDAYS } from "@/lib/format";
import { useLeaveGuard } from "@/lib/leave-guard";
import type { DayOff, DaysOffResult, MySlot, Practice, Schedule, ScheduleChanges, ScheduleSaveResult } from "@/lib/types";
import { useLiveRefresh } from "@/lib/use-live-refresh";

const DURATIONS = [10, 15, 20, 30, 45, 60];
const BREAKS = [0, 5, 10, 15, 20, 30];
const WINDOWS = [
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
  { days: 21, label: "3 weeks" },
  { days: 28, label: "4 weeks" },
  { days: 42, label: "6 weeks" },
  { days: 56, label: "8 weeks" },
  { days: 84, label: "12 weeks" },
];
const CALENDAR_DAYS = 14;
const DEFAULT_SESSION = { start: "09:00", end: "17:00" };

type Session = { start: string; end: string };
type Day = { on: boolean; sessions: Session[] };
type Notice = {
  tone: "success" | "error" | "info" | "warning";
  text: string;
} | null;

const hhmm = (t: string) => t.slice(0, 5);
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const windowLabel = (days: number) => WINDOWS.find((w) => w.days === days)?.label ?? `${days} days`;

/* ------------------------------------------------------------------------------------------ */
/* Shared: what a change did                                                                   */

function BookingList({ bookings }: { bookings: ScheduleChanges["booked_outside_hours"] }) {
  return (
    <ul className="mt-2 list-disc space-y-0.5 ps-5">
      {bookings.map((b) => (
        <li key={b.appointment_id}>
          {formatDate(b.date)}, {formatTime(b.start_time)} — {b.patient_name ?? "Patient"}
        </li>
      ))}
    </ul>
  );
}

function ChangesSummary({ changes, intro }: { changes: ScheduleChanges; intro: string }) {
  const { opened, closed, booked_outside_hours: kept, booked_too_close: close } = changes;
  const parts = [];
  if (opened) parts.push(`${opened} new time${opened === 1 ? "" : "s"} opened`);
  if (closed) parts.push(`${closed} free time${closed === 1 ? "" : "s"} closed`);
  return (
    <div className="space-y-3">
      <Alert tone="success">
        {intro} {parts.length ? `${parts.join(", ")}.` : "Your bookable times already matched."}
      </Alert>
      {kept.length > 0 && (
        <Alert tone="warning">
          <p className="font-semibold">
            {kept.length === 1 ? "1 booked appointment is" : `${kept.length} booked appointments are`} now outside your hours.
            They are kept. Contact the patient, or cancel from your{" "}
            <Link href="/doctor" className="underline">
              dashboard
            </Link>
            .
          </p>
          <BookingList bookings={kept} />
        </Alert>
      )}
      {close.length > 0 && (
        <Alert tone="warning">
          <p className="font-semibold">
            {close.length === 1 ? "1 booked appointment is" : `${close.length} booked appointments are`} now closer together than
            your break. They are kept as booked; no new times were opened inside the break. To make room, contact the patient or
            cancel from your{" "}
            <Link href="/doctor" className="underline">
              dashboard
            </Link>
            .
          </p>
          <BookingList bookings={close} />
        </Alert>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* 1. Weekly hours: the whole week on one screen, saved at once                               */

function toDays(schedule: Schedule): Day[] {
  const days: Day[] = WEEKDAYS.map(() => ({ on: false, sessions: [] }));
  for (const s of [...schedule.sessions].sort((a, b) => a.start_time.localeCompare(b.start_time))) {
    days[s.day_of_week].on = true;
    days[s.day_of_week].sessions.push({
      start: hhmm(s.start_time),
      end: hhmm(s.end_time),
    });
  }
  for (const d of days) if (d.sessions.length === 0) d.sessions = [{ ...DEFAULT_SESSION }];
  return days;
}

/** The same rules the API enforces, checked as you type so mistakes show before saving. */
function problemsOf(days: Day[], duration: number): string | null {
  for (const [i, day] of days.entries()) {
    if (!day.on) continue;
    const sorted = [...day.sessions].sort((a, b) => a.start.localeCompare(b.start));
    for (const s of sorted) {
      if (!s.start || !s.end) return `${WEEKDAYS[i]}: fill in both times.`;
      if (minutes(s.end) <= minutes(s.start)) return `${WEEKDAYS[i]}: the end time must be after the start time.`;
      if (minutes(s.end) - minutes(s.start) < duration)
        return `${WEEKDAYS[i]}: ${formatTime(s.start)}–${formatTime(s.end)} is shorter than one ${duration}-minute appointment.`;
    }
    for (let k = 1; k < sorted.length; k++) {
      if (minutes(sorted[k].start) < minutes(sorted[k - 1].end))
        return `${WEEKDAYS[i]}: ${formatTime(sorted[k - 1].start)}–${formatTime(sorted[k - 1].end)} overlaps ${formatTime(sorted[k].start)}–${formatTime(sorted[k].end)}.`;
    }
  }
  return null;
}

function WeeklyHours({ onSaved, practice }: { onSaved: () => void; practice: Practice }) {
  const [loaded, setLoaded] = useState<{
    schedule?: Schedule;
    error?: string;
  } | null>(null);
  const [days, setDays] = useState<Day[]>([]);
  const [duration, setDuration] = useState(30);
  const [buffer, setBuffer] = useState(0);
  const [windowDays, setWindowDays] = useState(28);
  const [savedKey, setSavedKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{
    changes?: ScheduleChanges;
    error?: string;
    until?: string;
  } | null>(null);
  const [attempt, setAttempt] = useState(0); // bumped by "Try again" after a failed load

  const stateKey = JSON.stringify({
    days: days.map((d) => (d.on ? d.sessions : null)),
    duration,
    buffer,
    windowDays,
  });

  function adopt(schedule: Schedule) {
    const nextDays = toDays(schedule);
    const nextDuration = schedule.slot_duration_minutes ?? 30;
    setDays(nextDays);
    setDuration(nextDuration);
    setBuffer(schedule.buffer_minutes);
    setWindowDays(schedule.booking_window_days);
    setSavedKey(
      JSON.stringify({
        days: nextDays.map((d) => (d.on ? d.sessions : null)),
        duration: nextDuration,
        buffer: schedule.buffer_minutes,
        windowDays: schedule.booking_window_days,
      }),
    );
    setLoaded({ schedule });
  }

  useEffect(() => {
    let cancelled = false;
    api<Schedule>(`/doctors/me/schedule?practice_id=${practice.id}`)
      .then((s) => !cancelled && adopt({ ...s, slot_duration_minutes: s.slot_duration_minutes ?? practice.slot_duration_minutes }))
      .catch((e) => !cancelled && setLoaded({ error: messageOf(e) }));
    return () => {
      cancelled = true;
    };
  }, [practice.id, practice.slot_duration_minutes, attempt]);

  const updateDay = (i: number, change: (d: Day) => Day) => {
    setResult(null);
    setDays((all) => all.map((d, k) => (k === i ? change(d) : d)));
  };
  const copyMonday = (targets: number[]) => {
    setResult(null);
    setDays((all) =>
      all.map((d, k) => (targets.includes(k) ? { on: all[0].on, sessions: all[0].sessions.map((s) => ({ ...s })) } : d)),
    );
  };

  const problem = problemsOf(days, duration);
  const dirty = loaded?.schedule !== undefined && stateKey !== savedKey;
  const openDays = days.filter((d) => d.on).length;
  const [confirmingSave, setConfirmingSave] = useState(false);
  useLeaveGuard(dirty);

  // New hours change what patients can book straight away, so saving is asked first.
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!problem) setConfirmingSave(true);
  }

  async function save() {
    setConfirmingSave(false);
    setSaving(true);
    setResult(null);
    try {
      const sessions = days.flatMap((d, i) =>
        d.on
          ? d.sessions.map((s) => ({
              day_of_week: i,
              start_time: `${s.start}:00`,
              end_time: `${s.end}:00`,
            }))
          : [],
      );
      const res = await api<ScheduleSaveResult>("/doctors/me/schedule", {
        method: "PUT",
        body: {
          practice_id: practice.id,
          slot_duration_minutes: duration,
          buffer_minutes: buffer,
          booking_window_days: windowDays,
          sessions,
        },
      });
      adopt(res.schedule);
      setResult({ changes: res.changes, until: res.schedule.bookable_until });
      onSaved();
    } catch (err) {
      setResult({ error: messageOf(err) });
    } finally {
      setSaving(false);
    }
  }

  if (!loaded) {
    return (
      <Card>
        <div role="status" aria-label="Loading your hours">
          <Skeleton className="h-5 w-32" />
          <SkeletonText lines={2} className="mt-3" />
          <div className="mt-5 space-y-3 rounded-card-sm border border-line p-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-11 w-32" />
                <Skeleton className="h-11 w-32" />
              </div>
            ))}
          </div>
        </div>
      </Card>
    );
  }
  if (loaded.error) {
    return (
      <ErrorState
        title="Your hours couldn't be loaded"
        message={loaded.error}
        onRetry={() => {
          setLoaded(null);
          setAttempt((n) => n + 1);
        }}
      />
    );
  }

  return (
    <Card as="section">
      <form onSubmit={submit}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-h3">Weekly hours</h2>
            <p className="mt-1 text-sm text-slate-600">
              Set your week once. Patients can book these hours automatically, always {windowLabel(windowDays)} ahead — no extra
              steps.
            </p>
            {buffer > 0 && (
              <p className="mt-1 text-sm text-slate-600">
                {duration}-minute appointments with a {buffer}-minute break start every {duration + buffer} minutes. The last one
                of a session can end right at the session&apos;s end. Patients never see the break.
              </p>
            )}
          </div>
          <div className="grid w-full gap-3 sm:grid-cols-3 lg:w-auto">
            <Field label="Each appointment" htmlFor="duration">
              <Select
                id="duration"
                value={duration}
                onChange={(e) => {
                  setResult(null);
                  setDuration(Number(e.target.value));
                }}
              >
                {DURATIONS.map((m) => (
                  <option key={m} value={m}>
                    {m} minutes
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Break between appointments" htmlFor="buffer">
              <Select
                id="buffer"
                value={buffer}
                onChange={(e) => {
                  setResult(null);
                  setBuffer(Number(e.target.value));
                }}
              >
                {BREAKS.map((m) => (
                  <option key={m} value={m}>
                    {m === 0 ? "No break" : `${m} minutes`}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Patients can book" htmlFor="window">
              <Select
                id="window"
                value={windowDays}
                onChange={(e) => {
                  setResult(null);
                  setWindowDays(Number(e.target.value));
                }}
              >
                {!WINDOWS.some((w) => w.days === windowDays) && <option value={windowDays}>{windowDays} days ahead</option>}
                {WINDOWS.map((w) => (
                  <option key={w.days} value={w.days}>
                    {w.label} ahead
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </div>

        <ul className="mt-5 divide-y divide-line rounded-card-sm border border-line">
          {days.map((day, i) => (
            <li key={WEEKDAYS[i]} className="flex flex-col gap-2 px-4 py-2 sm:flex-row sm:items-start sm:gap-3">
              <Checkbox
                label={WEEKDAYS[i]}
                className="w-36 shrink-0"
                checked={day.on}
                onChange={(e) => updateDay(i, (d) => ({ ...d, on: e.target.checked }))}
              />
              {day.on ? (
                <div className="flex min-w-0 flex-1 flex-col gap-2 pb-2 sm:pt-1.5">
                  {day.sessions.map((s, k) => (
                    <div key={k} className="flex flex-wrap items-center gap-2">
                      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:flex sm:flex-none">
                        <Input
                          type="time"
                          step={300}
                          aria-label={`${WEEKDAYS[i]} session ${k + 1} start`}
                          value={s.start}
                          className="w-full min-w-0 sm:w-36"
                          onChange={(e) =>
                            updateDay(i, (d) => ({
                              ...d,
                              sessions: d.sessions.map((x, j) => (j === k ? { ...x, start: e.target.value } : x)),
                            }))
                          }
                        />
                        <span className="text-center text-sm text-slate-500">to</span>
                        <Input
                          type="time"
                          step={300}
                          aria-label={`${WEEKDAYS[i]} session ${k + 1} end`}
                          value={s.end}
                          className="w-full min-w-0 sm:w-36"
                          onChange={(e) =>
                            updateDay(i, (d) => ({
                              ...d,
                              sessions: d.sessions.map((x, j) => (j === k ? { ...x, end: e.target.value } : x)),
                            }))
                          }
                        />
                      </div>
                      {day.sessions.length > 1 && (
                        <IconButton
                          label={`Remove ${WEEKDAYS[i]} session ${k + 1}`}
                          size="sm"
                          className="text-slate-500"
                          onClick={() =>
                            updateDay(i, (d) => ({
                              ...d,
                              sessions: d.sessions.filter((_, j) => j !== k),
                            }))
                          }
                        >
                          <X aria-hidden />
                        </IconButton>
                      )}
                    </div>
                  ))}
                  <div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="-ms-3"
                      icon={<Plus aria-hidden />}
                      onClick={() =>
                        updateDay(i, (d) => {
                          const last = d.sessions[d.sessions.length - 1];
                          const start = last ? Math.min(minutes(last.end) + 60, 22 * 60) : 18 * 60;
                          const t = (m: number) =>
                            `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
                          return {
                            ...d,
                            sessions: [
                              ...d.sessions,
                              {
                                start: t(start),
                                end: t(Math.min(start + 180, 23 * 60 + 55)),
                              },
                            ],
                          };
                        })
                      }
                    >
                      Add another session
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="pb-2 text-sm text-slate-500 sm:pt-3">Closed</p>
              )}
            </li>
          ))}
        </ul>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-600">Copy Monday to:</span>
          <Button type="button" variant="secondary" size="sm" onClick={() => copyMonday([1, 2, 3, 4])}>
            Tue–Fri
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => copyMonday([1, 2, 3, 4, 5])}>
            Tue–Sat
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => copyMonday([1, 2, 3, 4, 5, 6])}>
            Every day
          </Button>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <Button type="submit" loading={saving} disabled={!dirty || problem !== null} icon={<Save aria-hidden />}>
            {saving ? "Saving…" : "Save hours"}
          </Button>
          {dirty && !problem && (
            <span className="inline-flex items-center gap-1.5 text-sm text-warning-700">
              <AlertTriangle className="size-4" aria-hidden />
              You have unsaved changes.
            </span>
          )}
          {!dirty && openDays === 0 && <span className="text-sm text-slate-600">Tick the days you work to get started.</span>}
        </div>
        {problem && dirty && (
          <div className="mt-4">
            <Alert tone="error">{problem}</Alert>
          </div>
        )}
        {result?.error && (
          <div className="mt-4">
            <Alert tone="error">{result.error}</Alert>
          </div>
        )}
        {result?.changes && (
          <div className="mt-4">
            <ChangesSummary
              changes={result.changes}
              intro={`Saved. Patients can book until ${result.until ? formatDate(result.until) : "the end of your window"}.`}
            />
          </div>
        )}
      </form>
      {confirmingSave && (
        <ConfirmDialog
          title="Save your new weekly hours?"
          confirmLabel="Save hours"
          busyLabel="Saving…"
          onConfirm={save}
          onClose={() => setConfirmingSave(false)}
        >
          <p>
            Patients can book the new times straight away, and free times that no longer fit your hours close. Booked appointments
            are always kept — you&apos;ll see any that now fall outside your hours.
          </p>
        </ConfirmDialog>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* 2. Your times: the next two weeks, one tap to close or reopen a time                       */

function MyTimes({ version, onChanged, places }: { version: number; onChanged: () => void; places: Map<number, string> }) {
  const liveTick = useLiveRefresh(15_000); // new bookings show up while the page is open
  const [data, setData] = useState<{
    slots: MySlot[];
    daysOff: DayOff[];
    schedule?: Schedule;
    error?: string;
  } | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [changes, setChanges] = useState<ScheduleChanges | null>(null);
  // Taking a day off / working it after all changes many times at once, so it's asked first.
  const [asking, setAsking] = useState<"off" | "work" | null>(null);

  useEffect(() => {
    let cancelled = false;
    const from = clinicToday();
    const to = addDays(from, CALENDAR_DAYS - 1);
    Promise.all([
      api<MySlot[]>(`/doctors/me/slots?from=${from}&to=${to}`),
      api<DayOff[]>("/doctors/me/days-off"),
      api<Schedule>("/doctors/me/schedule"),
    ])
      .then(([slots, daysOff, schedule]) => !cancelled && setData({ slots, daysOff, schedule }))
      .catch((e) => !cancelled && setData((prev) => prev ?? { slots: [], daysOff: [], error: messageOf(e) }));
    return () => {
      cancelled = true;
    };
  }, [version, liveTick]);

  const dates = useMemo(() => {
    const today = clinicToday();
    return Array.from({ length: CALENDAR_DAYS }, (_, i) => addDays(today, i));
    // Re-derived with the data so the strip moves on after midnight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  const byDate = useMemo(() => {
    const m = new Map<string, MySlot[]>();
    for (const s of data?.slots ?? []) m.set(s.date, [...(m.get(s.date) ?? []), s]);
    return m;
  }, [data]);
  const offByDate = useMemo(() => new Map((data?.daysOff ?? []).map((d) => [d.date, d])), [data]);

  if (!data) {
    return (
      <Card>
        <div role="status" aria-label="Loading your times">
          <Skeleton className="h-5 w-56" />
          <Skeleton className="mt-3 h-4 w-80 max-w-full" />
          <div className="mt-4 flex gap-3 overflow-hidden">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-20 w-20 shrink-0 rounded-card-sm" />
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <Skeleton key={i} className="h-14 rounded-card-sm" />
            ))}
          </div>
        </div>
      </Card>
    );
  }
  const active = day && dates.includes(day) ? day : dates[0];
  const slots = byDate.get(active) ?? [];
  const off = offByDate.get(active);

  async function act(key: number | string, run: () => Promise<void>) {
    setBusy(key);
    setNotice(null);
    setChanges(null);
    try {
      await run();
      onChanged();
    } catch (err) {
      setNotice({ tone: "error", text: messageOf(err) });
      onChanged(); // the time may have just been booked — show the current state
    } finally {
      setBusy(null);
    }
  }

  const toggle = (s: MySlot) =>
    act(s.id, async () => {
      await api(`/doctors/me/slots/${s.id}/${s.state === "open" ? "close" : "reopen"}`, { method: "PATCH" });
    });
  const takeDayOff = () =>
    act("day", async () => {
      const res = await api<DaysOffResult>("/doctors/me/days-off", {
        method: "POST",
        body: { from_date: active },
      });
      setChanges(res.changes);
    });
  const workDay = (d: DayOff) =>
    act("day", async () => {
      setChanges(
        await api<ScheduleChanges>(`/doctors/me/days-off/${d.id}`, {
          method: "DELETE",
        }),
      );
    });

  const counts = (date: string) => {
    const list = byDate.get(date) ?? [];
    return {
      open: list.filter((s) => s.state === "open" && !s.started).length,
      booked: list.filter((s) => s.state === "booked").length,
    };
  };

  return (
    <Card as="section">
      <h2 className="text-h3">Your times — next 2 weeks</h2>
      <p className="mt-1 text-sm text-slate-600">
        Tap a free time to close it (running late, a meeting). Tap a closed time to open it again.
      </p>
      {data.error && (
        <div className="mt-4">
          <Alert
            tone="error"
            action={
              <Button variant="secondary" size="sm" onClick={onChanged}>
                Try again
              </Button>
            }
          >
            {data.error}
          </Alert>
        </div>
      )}

      <ScrollRow className="mt-4" label="Choose a day" gap="gap-2">
        {dates.map((date) => {
          const { weekday, day: dayLabel } = formatDayShort(date);
          const c = counts(date);
          const isOff = offByDate.has(date);
          const selected = date === active;
          return (
            <button
              key={date}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                setDay(date);
                setNotice(null);
                setChanges(null);
              }}
              className={cx(
                "w-20 shrink-0 rounded-card-sm border px-2 py-2 text-center text-sm transition-colors duration-150",
                selected ? "border-brand-700 bg-brand-700 text-white" : "border-line-strong bg-surface text-ink hover:border-brand-400 hover:bg-brand-50",
                focusRing,
              )}
            >
              <span className="block font-semibold">{weekday}</span>
              <span className="block">{dayLabel}</span>
              <span className={cx("mt-1 block text-xs", selected ? "text-brand-100" : "text-slate-500")}>
                {isOff ? "Day off" : c.booked ? `${c.booked} booked` : c.open ? `${c.open} free` : "—"}
              </span>
            </button>
          );
        })}
      </ScrollRow>

      <div className="mt-5">
        {off ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card-sm border border-line bg-surface-tint px-4 py-3">
            <p className="flex min-w-0 items-start gap-2 text-ink">
              <CalendarOff className="mt-0.5 size-5 shrink-0 text-slate-500" aria-hidden />
              <span>
                <span className="font-semibold">Day off</span>
                {off.reason ? ` — ${off.reason}` : ""}. Patients can&apos;t book {formatDate(active)}.
              </span>
            </p>
            <Button variant="secondary" size="sm" loading={busy === "day"} disabled={busy !== null} onClick={() => setAsking("work")}>
              {busy === "day" ? "Opening…" : "Work this day after all"}
            </Button>
          </div>
        ) : slots.length === 0 ? (
          <EmptyState compact illustration="calendar" title="No times on this day">
            {emptyDayMessage(active, data.schedule)}
          </EmptyState>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {slots.map((s) => {
                const label = formatTime(s.start_time);
                const place = places.size > 1 ? places.get(s.practice_id) : undefined;
                const breakAfter = s.break_minutes > 0 && (
                  <span
                    className="mt-1 block rounded-field border border-dashed border-line-strong bg-surface-tint px-2 py-0.5 text-center text-xs text-slate-500"
                    title={`Break from ${formatTime(s.end_time)}`}
                  >
                    Break · {s.break_minutes} min
                  </span>
                );
                if (s.state === "booked" && s.appointment?.requested) {
                  // Held for a patient's request to move here (they're still on their own time).
                  return (
                    <div key={s.id}>
                      <div
                        className="min-h-11 rounded-card-sm border border-dashed border-warning-500 bg-warning-50 px-2 py-2 text-sm text-warning-800"
                        title="A patient asked to move their appointment to this time. Answer it from your appointments."
                      >
                        <span className="flex items-center gap-1 font-semibold">
                          <Hourglass className="size-3.5 shrink-0" aria-hidden />
                          {label}
                        </span>
                        <span className="block truncate text-xs">Requested · {s.appointment.patient_name ?? "Patient"}</span>
                      </div>
                      {breakAfter}
                    </div>
                  );
                }
                if (s.state === "booked") {
                  return (
                    <div key={s.id}>
                      <div className="min-h-11 rounded-card-sm border border-brand-700 bg-brand-700 px-2 py-2 text-sm text-white">
                        <span className="flex items-center gap-1 font-semibold">
                          <Lock className="size-3.5 shrink-0" aria-hidden />
                          {label}
                        </span>
                        <span className="block truncate text-xs text-brand-100">Booked · {s.appointment?.patient_name ?? "Patient"}</span>
                        {place && <span className="block truncate text-xs text-brand-100">{place}</span>}
                      </div>
                      {breakAfter}
                    </div>
                  );
                }
                const closed = s.state === "closed";
                return (
                  <div key={s.id}>
                    <button
                      type="button"
                      disabled={s.started || busy !== null}
                      aria-label={`${label} ${closed ? "closed, tap to open" : "free, tap to close"}`}
                      onClick={() => toggle(s)}
                      className={cx(
                        "min-h-11 w-full rounded-card-sm border px-2 py-2 text-left text-sm transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50",
                        closed ? "border-line bg-slate-100 text-slate-500" : "border-line-strong bg-surface text-ink hover:border-brand-500 hover:bg-brand-50",
                        focusRing,
                      )}
                    >
                      <span className={cx("block font-semibold", closed && "line-through")}>{label}</span>
                      <span className="block text-xs">
                        {busy === s.id ? "Saving…" : s.started ? "Passed" : closed ? "Closed" : "Free"}
                      </span>
                      {place && <span className="block truncate text-xs text-slate-500">{place}</span>}
                    </button>
                    {breakAfter}
                  </div>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <Lock className="size-3.5 shrink-0" aria-hidden />
                Booked times show a lock. To change one, use the dashboard.
              </p>
              <Button variant="secondary" size="sm" icon={<CalendarOff aria-hidden />} loading={busy === "day"} disabled={busy !== null} onClick={() => setAsking("off")}>
                {busy === "day" ? "Closing…" : "Take this day off"}
              </Button>
            </div>
          </>
        )}
      </div>

      {notice && (
        <div className="mt-4">
          <Alert tone={notice.tone}>{notice.text}</Alert>
        </div>
      )}
      {changes && (
        <div className="mt-4">
          <ChangesSummary changes={changes} intro="Done." />
        </div>
      )}
      {asking === "off" && (
        <ConfirmDialog
          title={`Take ${formatDate(active)} off?`}
          confirmLabel="Take the day off"
          busyLabel="Closing…"
          tone="danger"
          onConfirm={async () => {
            setAsking(null);
            await takeDayOff();
          }}
          onClose={() => setAsking(null)}
        >
          <p>
            {(() => {
              const { open, booked } = counts(active);
              const freeText = open ? `All ${open} free time${open > 1 ? "s close" : " closes"}` : "Free times close";
              const bookedText = booked
                ? ` Your ${booked} booked appointment${booked > 1 ? "s are" : " is"} kept, so cancel ${booked > 1 ? "them" : "it"} from the dashboard if you need to.`
                : "";
              return `${freeText} and patients can't book this day.${bookedText}`;
            })()}
          </p>
        </ConfirmDialog>
      )}
      {asking === "work" && off && (
        <ConfirmDialog
          title={`Work ${formatDate(active)} after all?`}
          confirmLabel="Open the day"
          busyLabel="Opening…"
          onConfirm={async () => {
            setAsking(null);
            await workDay(off);
          }}
          onClose={() => setAsking(null)}
        >
          <p>The day off is removed. Your usual weekly hours come back, and patients can book them straight away.</p>
        </ConfirmDialog>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* 3. Days off: a day or a whole holiday at once                                              */

/** Why a day in the calendar has no times — so the doctor knows whether to act. */
function emptyDayMessage(date: string, schedule?: Schedule): string {
  const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  const works = schedule?.sessions.some((s) => s.day_of_week === weekday);
  if (!works) return `No working hours on ${WEEKDAYS[weekday]}s. Tick the day in Weekly hours above.`;
  if (date === clinicToday()) return "Today's hours have passed.";
  if (schedule && date > schedule.bookable_until)
    return `Patients can book up to ${formatDate(schedule.bookable_until)}. To open later days, choose a longer "Patients can book" above.`;
  return "No times on this day.";
}

type Range = { from: string; to: string; reason: string | null; ids: number[] };

const rangeLabel = (from: string, to: string) => (from === to ? formatDate(from) : `${formatDate(from)} – ${formatDate(to)}`);

function toRanges(days: DayOff[]): Range[] {
  const ranges: Range[] = [];
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const last = ranges[ranges.length - 1];
    if (last && addDays(last.to, 1) === d.date && last.reason === d.reason) {
      last.to = d.date;
      last.ids.push(d.id);
    } else {
      ranges.push({ from: d.date, to: d.date, reason: d.reason, ids: [d.id] });
    }
  }
  return ranges;
}

function DaysOff({ version, onChanged }: { version: number; onChanged: () => void }) {
  const [days, setDays] = useState<DayOff[] | null>(null);
  const [form, setForm] = useState({ from: "", to: "", reason: "" });
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [changes, setChanges] = useState<ScheduleChanges | null>(null);
  const [asking, setAsking] = useState<{ type: "add" } | { type: "remove"; range: Range } | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<DayOff[]>("/doctors/me/days-off")
      .then((d) => !cancelled && setDays(d))
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [version]);
  const loading = days === null && !error;

  async function add() {
    setSaving("add");
    setError(null);
    setChanges(null);
    try {
      const res = await api<DaysOffResult>("/doctors/me/days-off", {
        method: "POST",
        body: {
          from_date: form.from,
          to_date: form.to || null,
          reason: form.reason.trim() || null,
        },
      });
      setChanges(res.changes);
      setForm({ from: "", to: "", reason: "" });
      onChanged();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSaving(null);
    }
  }

  async function remove(range: Range) {
    setSaving(range.from);
    setError(null);
    setChanges(null);
    try {
      let total: ScheduleChanges = {
        opened: 0,
        closed: 0,
        booked_outside_hours: [],
        booked_too_close: [],
      };
      for (const id of range.ids) {
        const c = await api<ScheduleChanges>(`/doctors/me/days-off/${id}`, {
          method: "DELETE",
        });
        total = {
          opened: total.opened + c.opened,
          closed: total.closed + c.closed,
          booked_outside_hours: [...total.booked_outside_hours, ...c.booked_outside_hours],
          booked_too_close: [...total.booked_too_close, ...c.booked_too_close],
        };
      }
      setChanges(total);
      onChanged();
    } catch (err) {
      setError(messageOf(err));
      onChanged();
    } finally {
      setSaving(null);
    }
  }

  const today = clinicToday();
  const ranges = toRanges(days ?? []);

  return (
    <Card as="section">
      <h2 className="text-h3">Days off</h2>
      <p className="mt-1 text-sm text-slate-600">
        A holiday, a conference, a week away. Free times on those days close straight away. Booked appointments are kept, and
        you&apos;ll be told about them.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setAsking({ type: "add" });
        }}
        className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-[10.5rem_10.5rem_1fr_auto] lg:items-end"
      >
        <Field label="From" htmlFor="off-from">
          <Input
            id="off-from"
            type="date"
            required
            min={today}
            value={form.from}
            onChange={(e) => setForm((f) => ({ ...f, from: e.target.value }))}
          />
        </Field>
        <Field label="To (optional)" htmlFor="off-to">
          <Input
            id="off-to"
            type="date"
            min={form.from || today}
            value={form.to}
            onChange={(e) => setForm((f) => ({ ...f, to: e.target.value }))}
          />
        </Field>
        <Field label="Reason (optional)" htmlFor="off-reason">
          <Input
            id="off-reason"
            maxLength={255}
            placeholder="e.g. Eid holidays"
            value={form.reason}
            onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
          />
        </Field>
        <Button
          type="submit"
          variant="secondary"
          icon={<CalendarPlus aria-hidden />}
          loading={saving === "add"}
          disabled={saving !== null}
          className="justify-self-start sm:col-span-2 lg:col-span-1"
        >
          {saving === "add" ? "Adding…" : "Add days off"}
        </Button>
      </form>

      {loading && (
        <div className="mt-5 space-y-3 rounded-card-sm border border-line p-4" role="status" aria-label="Loading days off">
          {[0, 1].map((i) => (
            <div key={i} className="flex items-center justify-between gap-4">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-48 max-w-full" />
                <Skeleton className="h-3.5 w-32" />
              </div>
              <Skeleton className="h-10 w-20" />
            </div>
          ))}
        </div>
      )}
      {days && ranges.length > 0 && (
        <ul className="mt-5 divide-y divide-line rounded-card-sm border border-line">
          {ranges.map((r) => (
            <li key={r.from} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{rangeLabel(r.from, r.to)}</p>
                {r.reason && <p className="break-words text-sm text-slate-600">{r.reason}</p>}
              </div>
              <Button
                variant="danger"
                size="sm"
                loading={saving === r.from}
                disabled={saving !== null}
                onClick={() => setAsking({ type: "remove", range: r })}
              >
                {saving === r.from ? "Removing…" : "Remove"}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {days && ranges.length === 0 && (
        <EmptyState compact illustration={null} title="No days off coming up" className="mt-5">
          Add a day or a whole holiday above.
        </EmptyState>
      )}

      {error && (
        <div className="mt-4">
          <Alert
            tone="error"
            action={
              days === null ? (
                <Button variant="secondary" size="sm" onClick={onChanged}>
                  Try again
                </Button>
              ) : undefined
            }
          >
            {error}
          </Alert>
        </div>
      )}
      {changes && (
        <div className="mt-4">
          <ChangesSummary changes={changes} intro="Done." />
        </div>
      )}
      {asking?.type === "add" && (
        <ConfirmDialog
          title={`Take ${rangeLabel(form.from, form.to || form.from)} off?`}
          confirmLabel="Add days off"
          busyLabel="Adding…"
          tone="danger"
          onConfirm={async () => {
            setAsking(null);
            await add();
          }}
          onClose={() => setAsking(null)}
        >
          <p>
            Free times on {form.to && form.to !== form.from ? "those days" : "that day"} close straight away, so patients
            can&apos;t book them. Booked appointments are kept, and you&apos;ll be told about them.
          </p>
        </ConfirmDialog>
      )}
      {asking?.type === "remove" && (
        <ConfirmDialog
          title={`Remove the day${asking.range.from === asking.range.to ? "" : "s"} off on ${rangeLabel(asking.range.from, asking.range.to)}?`}
          confirmLabel="Remove"
          busyLabel="Removing…"
          tone="danger"
          onConfirm={async () => {
            const { range } = asking;
            setAsking(null);
            await remove(range);
          }}
          onClose={() => setAsking(null)}
        >
          <p>
            Your usual weekly hours come back on {asking.range.from === asking.range.to ? "that day" : "those days"}, and patients
            can book them straight away.
          </p>
        </ConfirmDialog>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------------------------------ */

function placeName(p: Practice) {
  return p.kind === "online" ? "Online" : (p.facility?.name ?? "Clinic");
}

function AvailabilityPage() {
  // Any change in one section refreshes the others (hours -> calendar, day off -> calendar...).
  const [version, setVersion] = useState(0);
  const changed = () => setVersion((v) => v + 1);
  const params = useSearchParams();
  const [practices, setPractices] = useState<Practice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<Practice[]>("/doctors/me/practices")
      .then((all) => {
        if (cancelled) return;
        const active = all.filter((p) => p.is_active);
        setPractices(active);
        const wanted = Number(params.get("practice"));
        setChosen(active.find((p) => p.id === wanted)?.id ?? active[0]?.id ?? null);
      })
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [params]);

  const practice = practices?.find((p) => p.id === chosen) ?? null;
  const places = useMemo(() => new Map((practices ?? []).map((p) => [p.id, placeName(p)])), [practices]);

  return (
    <Container className="max-w-5xl py-8 lg:py-10">
      <PageHeader eyebrow="Doctor dashboard" title="Availability" subtitle="Set each place's week once. Bookable times look after themselves." />
      {error && (
        <div className="mt-6">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      <div className="mt-6 space-y-6">
        {practices && practices.length === 0 && (
          <EmptyState
            title="First add where you see patients"
            illustration="hospital"
            action={
              <ButtonLink href="/doctor/practices" trailingIcon={<ArrowRight aria-hidden />}>
                Go to Clinics &amp; fees
              </ButtonLink>
            }
          >
            A clinic, a hospital, or online consultations — then set the hours for each.
          </EmptyState>
        )}
        {practices && practices.length > 1 && (
          <Tabs
            variant="pills"
            label="Whose hours"
            idBase="availability-place"
            items={practices.map((p) => ({ key: String(p.id), label: placeName(p) }))}
            value={String(chosen)}
            onChange={(k) => setChosen(Number(k))}
          />
        )}
        {practice && (
          <>
            <p className="text-sm text-slate-600">
              Hours for <span className="font-semibold text-ink">{placeName(practice)}</span>
              {practice.facility ? ` (${[practice.facility.area, practice.facility.city].filter(Boolean).join(", ")})` : " — video and audio consultations"}.
              Hours at different places can&apos;t overlap.
            </p>
            <WeeklyHours key={practice.id} practice={practice} onSaved={changed} />
          </>
        )}
        <MyTimes version={version} onChanged={changed} places={places} />
        <DaysOff version={version} onChanged={changed} />
      </div>
    </Container>
  );
}

export default function Page() {
  return (
    <RequireRole role="doctor" allowAssistant>
      <Suspense fallback={<PageLoading />}>
        <AvailabilityPage />
      </Suspense>
    </RequireRole>
  );
}
