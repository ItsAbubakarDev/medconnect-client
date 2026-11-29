"use client";

import { useDataChannel, useRoomContext } from "@livekit/components-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError, api, messageOf } from "@/lib/api";
import { StereoRecorder, recordingSupported } from "@/lib/scribe-recorder";
import type { ScribeState } from "@/lib/types";

// Tells the other person's browser to fetch the scribe's state again (consent given or
// withdrawn, recording started or stopped). The server is the source of truth; this only
// makes the change show at once instead of at the next poll.
const TOPIC = "scribe";
const POLL_MS = 15_000;
const UPLOAD_TRIES = 4;

function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * The AI scribe inside the call (one instance, kept mounted while the call is minimised so a
 * recording carries on). The patient allows or stops recording; the doctor starts and stops it,
 * and their browser records and uploads it. Nothing shows when the scribe isn't available.
 */
export function CallScribe({ appointmentId, full }: { appointmentId: number; full: boolean }) {
  const room = useRoomContext();
  const [state, setState] = useState<ScribeState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false); // the patient chose "Not now"
  const [now, setNow] = useState(() => Date.now());
  const recorder = useRef<StereoRecorder | null>(null);
  const uploads = useRef<Promise<void>>(Promise.resolve());
  // Set while the doctor's Stop is under way, so a reply still saying "recording" (the last
  // piece's upload) doesn't start the recorder again.
  const stopping = useRef(false);
  const base = `/appointments/${appointmentId}/scribe`;

  const { send } = useDataChannel(TOPIC, () => {
    void refresh();
  });
  const notify = useCallback(() => {
    send(new TextEncoder().encode("changed"), { reliable: true }).catch(() => undefined);
  }, [send]);

  const refresh = useCallback(async () => {
    try {
      setState(await api<ScribeState>(base));
    } catch {
      // A passing network problem: the next poll tries again.
    }
  }, [base]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  // ---- the doctor's recorder

  const stopRecorder = useCallback(async () => {
    const r = recorder.current;
    recorder.current = null;
    if (r) await r.stop();
    await uploads.current;
  }, []);

  const upload = useCallback(
    (seq: number, piece: Blob) => {
      // One at a time, in order; each retried a few times before giving up on the recording.
      uploads.current = uploads.current.then(async () => {
        for (let attempt = 1; attempt <= UPLOAD_TRIES; attempt++) {
          try {
            const form = new FormData();
            form.append("file", piece, `part-${seq}`);
            setState(await api<ScribeState>(`${base}/chunks/${seq}`, { method: "PUT", body: form }));
            return;
          } catch (e) {
            const gone = e instanceof ApiError && (e.status === 409 || e.status === 404);
            if (gone || attempt === UPLOAD_TRIES) {
              if (!gone) setError(`Part of the recording couldn't be sent: ${messageOf(e)}`);
              if (gone) void stopRecorder();
              return;
            }
            await new Promise((r) => setTimeout(r, 1500 * attempt));
          }
        }
      });
    },
    [base, stopRecorder],
  );

  const startRecorder = useCallback(
    async (s: ScribeState) => {
      if (recorder.current) return;
      const r = new StereoRecorder(room, upload, s.chunk_seconds, s.chunks_received);
      recorder.current = r;
      try {
        await r.start();
      } catch (e) {
        recorder.current = null;
        setError(messageOf(e));
      }
    },
    [room, upload],
  );

  const isDoctor = state?.side === "doctor";
  const recording = state?.status === "recording";

  // Keep the browser's recorder in step with the server: running exactly while the server
  // says "recording" (a rejoin resumes; the patient withdrawing or a stop elsewhere ends it).
  useEffect(() => {
    if (!isDoctor || !state) return;
    if (recording && !recorder.current && !stopping.current) void startRecorder(state);
    if (!recording && recorder.current) void stopRecorder();
  }, [isDoctor, recording, state, startRecorder, stopRecorder]);

  // Stop when the call ends (the server stops a recording left running in any case).
  useEffect(
    () => () => {
      if (recorder.current) {
        void stopRecorder().then(() => api(`${base}/stop`, { method: "POST" }).catch(() => undefined));
      }
    },
    [base, stopRecorder],
  );

  // The running clock, and the automatic stop at the time limit.
  const startedAt = state?.started_at ? Date.parse(state.started_at) : null;
  const elapsed = recording && startedAt ? (now - startedAt) / 1000 : 0;
  const limit = state?.max_seconds ?? 0;
  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);
  const overLimit = isDoctor && recording && limit > 0 && elapsed >= limit;
  useEffect(() => {
    if (overLimit) void doctorStop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the limit is reached
  }, [overLimit]);

  // ---- actions

  async function act(fn: () => Promise<ScribeState>) {
    setBusy(true);
    setError(null);
    try {
      setState(await fn());
      notify();
    } catch (e) {
      setError(messageOf(e));
      void refresh();
    } finally {
      setBusy(false);
    }
  }

  const allow = (consent: boolean) =>
    act(() => api<ScribeState>(`${base}/consent`, { method: "PUT", body: { consent } }));
  const remove = () => act(() => api<ScribeState>(base, { method: "DELETE" }));
  const doctorStart = () => {
    if (!recordingSupported()) {
      setError("This browser can't record audio. Use Chrome or Edge on a computer.");
      return;
    }
    return act(() => api<ScribeState>(`${base}/start`, { method: "POST" }));
  };
  async function doctorStop() {
    if (stopping.current) return;
    stopping.current = true;
    setBusy(true);
    try {
      await stopRecorder(); // the last piece is sent before the server is told it's over
      await act(() => api<ScribeState>(`${base}/stop`, { method: "POST" }));
    } finally {
      stopping.current = false;
      setBusy(false);
    }
  }

  if (!state?.available) return null;

  // ---- what each side sees

  const dot = <span aria-hidden className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-red-500" />;
  const btn = full
    ? "rounded-md px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
    : "rounded px-2 py-1 text-xs font-semibold disabled:opacity-50";
  const primary = `${btn} ${full ? "bg-brand-700 text-white hover:bg-brand-800" : "bg-white/15 text-white hover:bg-white/25"}`;
  const quiet = `${btn} ${full ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50" : "text-slate-300 hover:bg-white/10"}`;
  const box = full
    ? "mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700"
    : "flex flex-wrap items-center gap-2 border-t border-white/10 px-3 py-2 text-xs text-slate-200";
  const errorLine = error && <p className={full ? "w-full text-sm text-red-700" : "w-full text-red-300"}>{error}</p>;
  const timeText = `${clock(elapsed)} / ${clock(limit)}`;

  if (!isDoctor) {
    if (!state.consent) {
      if (hidden) return null;
      return (
        <div className={box} role="region" aria-label="AI notes">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Allow your doctor to use AI notes for this consultation?</p>
            {full && (
              <p className="text-slate-600">
                The call is recorded only to write the doctor&apos;s notes. The recording and transcript are deleted
                afterwards; only the notes are kept. You can stop it at any time.
              </p>
            )}
            <p dir="rtl" lang="ur" className={full ? "text-slate-600" : "opacity-80"}>
              کیا آپ ڈاکٹر کو اس مشاورت کے نوٹس بنانے کے لیے ریکارڈنگ کی اجازت دیتے ہیں؟ نوٹس بننے کے بعد ریکارڈنگ حذف کر دی جائے گی۔
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" className={primary} disabled={busy} onClick={() => void allow(true)}>
              Allow
            </button>
            <button type="button" className={quiet} disabled={busy} onClick={() => setHidden(true)}>
              Not now
            </button>
          </div>
          {errorLine}
        </div>
      );
    }
    return (
      <div className={box} role="status" aria-label="AI notes">
        <p className="min-w-0 flex-1">
          {recording ? (
            <>
              {dot}
              <span className="font-semibold">Recording for your doctor&apos;s notes</span>
            </>
          ) : state.status === "consented" ? (
            "You allowed AI notes. Your doctor hasn't started recording."
          ) : (
            "The recording has ended. Only your doctor's notes will be kept."
          )}
        </p>
        <button type="button" className={quiet} disabled={busy} onClick={() => void allow(false)}>
          {recording ? "Stop and delete" : "Withdraw and delete"}
        </button>
        {errorLine}
      </div>
    );
  }

  // The doctor.
  return (
    <div className={box} role="region" aria-label="AI notes">
      <p className="min-w-0 flex-1">
        {!state.consent ? (
          "AI notes: waiting for the patient to allow recording."
        ) : recording ? (
          <>
            {dot}
            <span className="font-semibold">Recording for AI notes</span>{" "}
            <span className="tabular-nums">{timeText}</span>
          </>
        ) : state.status === "consented" ? (
          "The patient allowed AI notes."
        ) : state.status === "failed" ? (
          "The AI notes couldn't be made from this recording."
        ) : (
          "Recording finished. The notes will be ready shortly after the call."
        )}
      </p>
      {state.consent && state.status === "consented" && (
        <button type="button" className={primary} disabled={busy} onClick={() => void doctorStart()}>
          Start recording
        </button>
      )}
      {recording && (
        <button type="button" className={primary} disabled={busy} onClick={() => void doctorStop()}>
          Stop
        </button>
      )}
      {state.consent && state.status !== "consented" && !recording && full && (
        <button type="button" className={quiet} disabled={busy} onClick={() => void remove()}>
          Delete recording
        </button>
      )}
      {errorLine}
    </div>
  );
}
