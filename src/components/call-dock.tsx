"use client";

import "@livekit/components-styles";

import {
  LiveKitRoom,
  VideoTrack,
  isTrackReference,
  useConnectionState,
  useRemoteParticipants,
  useTrackToggle,
  useTracks,
} from "@livekit/components-react";
import { ConnectionState, DisconnectReason, Track } from "livekit-client";
import { ChevronDown, ChevronUp, Maximize2, Mic, MicOff, PhoneOff, Video, VideoOff } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { Alert, IconButton, cx, focusRing } from "@/components/ui";
import { useAuth } from "@/lib/auth";

import { CallConference } from "./call-conference";
import { CallAlertBanner } from "./clinical/call-alert-banner";
import { CallScribe } from "./call-scribe";

/** Why the call ended (and whether rejoining makes sense), or null if we hung up ourselves. */
function ended(reason?: DisconnectReason): { text: string; canRejoin: boolean } | null {
  switch (reason) {
    case DisconnectReason.CLIENT_INITIATED:
      return null;
    case DisconnectReason.DUPLICATE_IDENTITY:
      return { text: "You joined this call in another tab or on another device, so it ended here.", canRejoin: true };
    case DisconnectReason.ROOM_DELETED:
      // The server closes the room when the appointment is completed, cancelled or expires.
      return { text: "The consultation has ended, so its video call was closed.", canRejoin: false };
    case DisconnectReason.PARTICIPANT_REMOVED:
      return { text: "You were removed from the video call.", canRejoin: false };
    default:
      return { text: "The connection to the video call was lost.", canRejoin: true };
  }
}

/** The small window shown on other pages: the other person's video and the basic controls. */
function MiniCall({ appointmentId, onLeaveRequest }: { appointmentId: number; onLeaveRequest: () => void }) {
  const [collapsed, setCollapsed] = useState(false);
  const state = useConnectionState();
  const remotes = useRemoteParticipants();
  const mic = useTrackToggle({ source: Track.Source.Microphone });
  const camera = useTrackToggle({ source: Track.Source.Camera });
  const tracks = useTracks(
    [
      { source: Track.Source.ScreenShare, withPlaceholder: false },
      { source: Track.Source.Camera, withPlaceholder: true },
    ],
    { onlySubscribed: false },
  ).filter((t) => !t.participant.isLocal);
  const shown = tracks.find((t) => t.source === Track.Source.ScreenShare && isTrackReference(t)) ?? tracks[0];
  const other = remotes[0]?.name || remotes[0]?.identity || null;
  const reconnecting = state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting;

  return (
    <div className="text-white">
      <div className="flex items-center gap-1 ps-3 pe-1 py-1">
        <p className="flex min-w-0 flex-1 items-center gap-1.5 text-xs font-semibold">
          <span
            aria-hidden
            className={cx("size-2 shrink-0 rounded-full", reconnecting ? "animate-pulse bg-warning-500" : "bg-success-500")}
          />
          <span className="min-w-0 truncate">
            {reconnecting ? "Reconnecting…" : other ? `In call with ${other}` : "In your video call"}
          </span>
        </p>
        <button
          type="button"
          aria-label={collapsed ? "Show video" : "Hide video"}
          title={collapsed ? "Show video" : "Hide video"}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((c) => !c)}
          className={cx(
            "inline-flex size-10 shrink-0 items-center justify-center rounded-field text-slate-300 transition-colors duration-150 hover:bg-white/10 hover:text-white",
            focusRing,
          )}
        >
          {collapsed ? <ChevronUp className="size-5" aria-hidden /> : <ChevronDown className="size-5" aria-hidden />}
        </button>
      </div>
      {!collapsed && (
        <div className="relative aspect-video bg-slate-800">
          {shown && isTrackReference(shown) && !shown.publication.isMuted ? (
            <VideoTrack trackRef={shown} className="h-full w-full object-cover" />
          ) : (
            <p className="flex h-full items-center justify-center px-4 text-center text-xs text-slate-300">
              {other ? `${other}'s camera is off` : "Waiting for the other person to join…"}
            </p>
          )}
        </div>
      )}
      <div className="flex items-center gap-1.5 px-2 py-2">
        <IconButton
          label={mic.enabled ? "Mute" : "Unmute"}
          variant="subtle"
          disabled={mic.pending}
          onClick={() => void mic.toggle()}
        >
          {mic.enabled ? <Mic aria-hidden /> : <MicOff aria-hidden />}
        </IconButton>
        <IconButton
          label={camera.enabled ? "Turn camera off" : "Turn camera on"}
          variant="subtle"
          disabled={camera.pending}
          onClick={() => void camera.toggle()}
        >
          {camera.enabled ? <Video aria-hidden /> : <VideoOff aria-hidden />}
        </IconButton>
        <Link
          href={`/appointments/${appointmentId}/call`}
          aria-label="Return to call"
          title="Return to call"
          className={cx(
            "ms-auto inline-flex size-11 shrink-0 items-center justify-center rounded-field bg-white/10 text-white transition-colors duration-150 hover:bg-white/20",
            focusRing,
          )}
        >
          <Maximize2 className="size-5" aria-hidden />
        </Link>
        <IconButton label="Leave call" variant="danger" onClick={onLeaveRequest}>
          <PhoneOff aria-hidden />
        </IconButton>
      </div>
    </div>
  );
}

/**
 * The live consultation (LiveKit). One instance for the whole call: on the call page it's
 * the full conference (video grid, controls, screen share, chat); anywhere else the same
 * connection is shown as a small window, so browsing never hangs up. A click on Leave asks
 * first (`onLeaveRequest`); `onEnded` reports a call that ended without the user leaving.
 */
export default function CallDock({
  appointmentId,
  token,
  serverUrl,
  full,
  onLeaveRequest,
  onEnded,
  audioOnly = false,
}: {
  audioOnly?: boolean;
  appointmentId: number;
  token: string;
  serverUrl: string;
  full: boolean;
  onLeaveRequest: () => void;
  onEnded: (text: string, canRejoin: boolean) => void;
}) {
  const [deviceProblem, setDeviceProblem] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const connected = useRef(false);
  // The doctor's open clinical alerts stay in view on every page while the call lasts.
  const isDoctor = useAuth().session?.role === "doctor";

  return (
    <div
      data-call-dock={full ? "full" : "mini"}
      className={
        full
          ? "mx-auto w-full max-w-6xl space-y-3 px-4 pb-8 sm:px-6"
          : "fixed bottom-(--float-bottom) left-4 z-(--z-fixed) w-60 overflow-hidden rounded-card border border-slate-700 bg-slate-900 shadow-overlay sm:w-80"
      }
    >
      {isDoctor && <CallAlertBanner appointmentId={appointmentId} full={full} />}
      {full && deviceProblem && <Alert tone="warning">{deviceProblem}</Alert>}
      {full && error && <Alert tone="error">{error}</Alert>}
      <LiveKitRoom
        token={token}
        serverUrl={serverUrl}
        connect
        video={!audioOnly}
        audio
        data-lk-theme="default"
        onConnected={() => {
          connected.current = true;
        }}
        onDisconnected={(reason) => {
          const why = ended(reason);
          if (why) onEnded(why.text, why.canRejoin);
        }}
        onError={(e) => {
          // Before connecting, an error means there's no call; after, it's shown and the call goes on.
          if (!connected.current) onEnded(`Couldn't connect to the video call: ${e.message}`, true);
          else setError(`Connection problem: ${e.message}`);
        }}
        onMediaDeviceFailure={(_failure, kind) =>
          setDeviceProblem(
            `Your ${kind === "videoinput" ? "camera" : kind === "audioinput" ? "microphone" : "camera or microphone"} isn't available. Check your browser's permissions — you can still join and hear the other person.`,
          )
        }
        style={full ? { height: "auto", background: "transparent" } : { height: "auto" }}
      >
        {/* AI notes: the same element in both sizes, so a recording isn't cut by minimising. */}
        <CallScribe appointmentId={appointmentId} full={full} />
        {/* Kept mounted while minimised, so the chat and layout survive. It's moved off-screen
            at a normal size rather than display:none — a zero-size grid confuses LiveKit's layout. */}
        <div
          aria-hidden={!full}
          inert={!full}
          className={
            full
              ? "h-[calc(100dvh-var(--header-h)-7rem)] min-h-[360px] overflow-hidden rounded-card border border-line bg-slate-900 shadow-card"
              : "pointer-events-none invisible fixed top-0 left-[-200vw] h-[540px] w-[960px]"
          }
          onClickCapture={(e) => {
            // Caught on the way down, before LiveKit's own handler hangs up.
            if (e.target instanceof Element && e.target.closest(".lk-disconnect-button")) {
              e.preventDefault();
              e.stopPropagation();
              onLeaveRequest();
            }
          }}
        >
          <CallConference appointmentId={appointmentId} />
        </div>
        {!full && <MiniCall appointmentId={appointmentId} onLeaveRequest={onLeaveRequest} />}
        {!full && deviceProblem && (
          <p role="status" className="px-3 pb-2 text-xs text-warning-200">
            {deviceProblem}
          </p>
        )}
      </LiveKitRoom>
    </div>
  );
}
