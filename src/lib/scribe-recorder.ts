import { RoomEvent, Track } from "livekit-client";
import type { Room } from "livekit-client";

/** Audio formats the server accepts, in order of preference (Safari only records MP4). */
const FORMATS = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];
const BITRATE = 32_000; // speech: ~120 KB per 30 s piece

export function recordingSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    typeof AudioContext !== "undefined" &&
    FORMATS.some((f) => MediaRecorder.isTypeSupported(f))
  );
}

/**
 * Records the consultation in stereo for the AI scribe: the doctor's own microphone on the
 * left channel and the other person's call audio on the right, so the transcript knows who
 * said what without guessing. Tracks are re-attached as they come and go (a mute, a rejoin,
 * a changed microphone); with no track on a side, that side is silent.
 *
 * Every `chunkSeconds` the recording so far is handed to `onPiece`, numbered from `firstSeq`.
 * In order, the pieces of one run make one audio file (only the first carries the header).
 */
export class StereoRecorder {
  private context: AudioContext | null = null;
  private merger: ChannelMergerNode | null = null;
  private recorder: MediaRecorder | null = null;
  private sources = new Map<string, MediaStreamAudioSourceNode>();
  private seq: number;
  private stopped: Promise<void> | null = null;
  private readonly onTracksChanged = () => this.attach();

  constructor(
    private readonly room: Room,
    private readonly onPiece: (seq: number, piece: Blob) => void,
    private readonly chunkSeconds: number,
    firstSeq: number,
  ) {
    this.seq = firstSeq;
  }

  get recording(): boolean {
    return this.recorder?.state === "recording";
  }

  async start(): Promise<void> {
    const mimeType = FORMATS.find((f) => MediaRecorder.isTypeSupported(f));
    if (!mimeType) throw new Error("This browser can't record audio. Use Chrome or Edge on a computer.");
    this.context = new AudioContext();
    if (this.context.state === "suspended") await this.context.resume();
    this.merger = this.context.createChannelMerger(2);
    const destination = this.context.createMediaStreamDestination();
    this.merger.connect(destination);
    this.attach();
    for (const event of [
      RoomEvent.TrackSubscribed,
      RoomEvent.TrackUnsubscribed,
      RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished,
      RoomEvent.ParticipantDisconnected,
    ] as const) {
      this.room.on(event, this.onTracksChanged);
    }

    const recorder = new MediaRecorder(destination.stream, { mimeType, audioBitsPerSecond: BITRATE });
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.onPiece(this.seq++, e.data);
    };
    this.stopped = new Promise((resolve) => {
      recorder.onstop = () => resolve();
    });
    recorder.start(this.chunkSeconds * 1000);
    this.recorder = recorder;
  }

  /** Stops, after handing over the last (short) piece. Safe to call twice. */
  async stop(): Promise<void> {
    if (this.recorder && this.recorder.state !== "inactive") this.recorder.stop();
    await this.stopped;
    for (const event of [
      RoomEvent.TrackSubscribed,
      RoomEvent.TrackUnsubscribed,
      RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished,
      RoomEvent.ParticipantDisconnected,
    ] as const) {
      this.room.off(event, this.onTracksChanged);
    }
    this.sources.forEach((node) => node.disconnect());
    this.sources.clear();
    await this.context?.close().catch(() => undefined);
    this.context = null;
    this.recorder = null;
  }

  /** (Re)connects the current microphone tracks: ours on the left (0), theirs on the right (1). */
  private attach() {
    const context = this.context;
    const merger = this.merger;
    if (!context || !merger) return;
    const wanted = new Map<string, { track: MediaStreamTrack; side: 0 | 1 }>();
    const mine = this.room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track?.mediaStreamTrack;
    if (mine && mine.readyState === "live") wanted.set(mine.id, { track: mine, side: 0 });
    for (const participant of this.room.remoteParticipants.values()) {
      const theirs = participant.getTrackPublication(Track.Source.Microphone)?.track?.mediaStreamTrack;
      if (theirs && theirs.readyState === "live") wanted.set(theirs.id, { track: theirs, side: 1 });
    }
    for (const [id, node] of this.sources) {
      if (!wanted.has(id)) {
        node.disconnect();
        this.sources.delete(id);
      }
    }
    for (const [id, { track, side }] of wanted) {
      if (this.sources.has(id)) continue;
      const node = context.createMediaStreamSource(new MediaStream([track]));
      node.connect(merger, 0, side); // the merger's inputs are mono: stereo mics are mixed down
      this.sources.set(id, node);
    }
  }
}
