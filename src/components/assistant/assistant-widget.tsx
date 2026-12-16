"use client";

import { History, MessageCircle, MessageSquare, Mic, Plus, Send, Sparkles, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { FormEvent, KeyboardEvent } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Alert, BlockLoading, Button, Checkbox, IconButton, SegmentedControl, Spinner, Textarea, cx, focusRing, useLockBodyScroll } from "@/components/ui";
import { ApiError, api, apiStream, messageOf, readEvents } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useCall } from "@/lib/call";
import type {
  AssistantCard,
  AssistantConversation,
  AssistantConversationSummary,
  AssistantMessage,
  AssistantProposal,
  AssistantStatus,
} from "@/lib/types";
import { useIsClient } from "@/lib/use-is-client";

import { DoctorsCard, EmergencyCard, HistoryAccessCard, ProposalCard, TimesCard } from "./assistant-cards";
import { VoiceSession, voiceSupported } from "./voice-session";
import type { VoiceLanguage, VoiceState } from "./voice-session";

const MAX_CHARS = 2000;
const OPEN_KEY = "mc_assistant_conversation"; // the open conversation, kept for this tab
const VOICE_LANGUAGE_KEY = "mc_voice_language";

const VOICE_LABELS: Record<VoiceState, string> = {
  off: "",
  starting: "Getting ready…", // asking for the microphone, then (first time) downloading the speech detector
  listening: "Listening…",
  hearing: "Hearing you…",
  thinking: "Thinking…",
  speaking: "Speaking (talk to interrupt)",
  reconnecting: "Connection lost, reconnecting…",
};

function savedVoiceLanguage(): VoiceLanguage {
  try {
    return window.localStorage.getItem(VOICE_LANGUAGE_KEY) === "en" ? "en" : "ur";
  } catch {
    return "ur";
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface VoiceTurn {
  language: VoiceLanguage;
  /** The proposal whose spoken yes/no question was heard to the end, if any. */
  confirming: number | null;
  onText: (text: string) => void;
  signal: AbortSignal;
}

/** What a voice turn needs back: the proposal its reply ends by asking yes/no about. */
interface SendResult {
  voiceConfirm: number | null;
}

const SUGGESTIONS = [
  "Find a cardiologist in Lahore under Rs. 1,500",
  "Show my upcoming appointments",
  "Which doctor did I see last, and what was prescribed?",
  "Move my next appointment to another day",
];

interface Pending {
  text: string; // the patient's message, shown at once
  reply: string; // streamed so far
  status: string | null; // what a tool is doing
}

function remember(id: number | null) {
  try {
    if (id === null) window.sessionStorage.removeItem(OPEN_KEY);
    else window.sessionStorage.setItem(OPEN_KEY, String(id));
  } catch {
    // storage unavailable: the chat just starts fresh after a reload
  }
}

function remembered(): number | null {
  try {
    const value = Number(window.sessionStorage.getItem(OPEN_KEY));
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

// On phones the panel covers the page (a modal); from `sm` it floats beside the content.
const PHONE = "(max-width: 639px)";
function subscribePhone(onChange: () => void) {
  const mq = window.matchMedia(PHONE);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
function useIsPhone(): boolean {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}

/** "2:05 PM" for a message's time. */
function clock(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

const USER_BUBBLE = "max-w-[85%] whitespace-pre-wrap break-words rounded-card-sm rounded-ee-sm bg-brand-700 px-3.5 py-2.5 text-sm text-white";
const ASSISTANT_BUBBLE = "whitespace-pre-wrap break-words rounded-card-sm rounded-es-sm bg-surface-tint px-3.5 py-2.5 text-sm text-ink";

/** The assistant's small brand avatar beside its replies. */
function AssistantAvatar() {
  return (
    <span aria-hidden className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
      <Sparkles className="size-4" />
    </span>
  );
}

function UserMessage({ text, time }: { text: string; time?: string }) {
  return (
    <div className="flex flex-col items-end gap-1">
      <p dir="auto" className={USER_BUBBLE}>
        {text}
      </p>
      {time && <span className="px-1 text-xs text-slate-500">{time}</span>}
    </div>
  );
}

function Cards({
  cards,
  proposals,
  historyAccess,
  busy,
  onPick,
  onProposal,
  onAllowHistory,
  onOpenLink,
}: {
  cards: AssistantCard[];
  proposals: Record<number, AssistantProposal>;
  /** Whether record access is allowed: the account holder's (no id) or a family member's. */
  historyAccess: (personId?: number) => boolean;
  busy: boolean;
  onPick: (text: string) => void;
  onProposal: (p: AssistantProposal) => void;
  onAllowHistory: (person?: { id: number; name: string | null }) => void;
  onOpenLink: () => void;
}) {
  if (!cards.length) return null;
  return (
    <div className="mt-2 space-y-2">
      {cards.map((card, i) => {
        switch (card.type) {
          case "emergency":
            return <EmergencyCard key={i} />;
          case "doctors":
            return <DoctorsCard key={i} items={card.items} onOpen={onOpenLink} />;
          case "times":
            return <TimesCard key={i} card={card} disabled={busy} onPick={onPick} />;
          case "history_access":
            return (
              <HistoryAccessCard
                key={i}
                personName={card.person_name ?? null}
                allowed={historyAccess(card.person_name ? card.person_id : undefined)}
                onAllow={() => onAllowHistory(card.person_name && card.person_id ? { id: card.person_id, name: card.person_name } : undefined)}
              />
            );
          case "proposal":
            return <ProposalCard key={i} proposal={proposals[card.proposal_id]} onChange={onProposal} />;
          default:
            return null;
        }
      })}
    </div>
  );
}

/**
 * The patients' AI assistant: a chat button on every page (patients only, when the server
 * has the assistant switched on), opening a panel that finds doctors, checks free times,
 * answers questions about the patient's appointments and (if they allow it) their health
 * record, and prepares bookings, cancellations and moves as cards they confirm.
 */
export function AssistantWidget() {
  const isClient = useIsClient();
  const { session, needsVerification } = useAuth();
  if (!isClient || session?.role !== "patient" || needsVerification) return null;
  // Keyed by the patient: signing in as someone else starts from a clean slate.
  return <AssistantPanel key={session.userId} />;
}

function AssistantPanel() {
  const { stage, call } = useCall();
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"chat" | "list">("chat");
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [proposals, setProposals] = useState<Record<number, AssistantProposal>>({});
  const [list, setList] = useState<AssistantConversationSummary[] | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<
    | { kind: "allow"; person?: { id: number; name: string | null } }
    | { kind: "voice" }
    | { kind: "delete"; id: number; title: string }
    | null
  >(null);
  // Voice mode (see voice-session.ts).
  const [voiceState, setVoiceState] = useState<VoiceState>("off");
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>(savedVoiceLanguage);
  const [caption, setCaption] = useState("");
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [canTalk] = useState(voiceSupported);
  const voiceRef = useRef<VoiceSession | null>(null);
  const voiceLanguageRef = useRef(voiceLanguage);
  const conversationRef = useRef<number | null>(null);
  const sendRef = useRef<(text: string, voice?: VoiceTurn) => Promise<SendResult>>(async () => ({ voiceConfirm: null }));
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const isPhone = useIsPhone();
  // On phones the open panel is a modal: the page behind it doesn't scroll.
  useLockBodyScroll(open && isPhone);

  // Focus goes into the panel when it opens, and back to the launcher when it closes.
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      panelRef.current?.focus();
    } else if (wasOpen.current) {
      wasOpen.current = false;
      launcherRef.current?.focus();
    }
  }, [open]);

  // The composer grows with the draft, up to a few lines.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [draft, open, view, voiceState]);

  // Whether the assistant is on, and the patient's settings (again whenever the panel opens).
  useEffect(() => {
    let cancelled = false;
    api<AssistantStatus>("/assistant")
      .then((s) => !cancelled && setStatus(s))
      .catch(() => !cancelled && setStatus(null));
    return () => {
      cancelled = true;
    };
  }, [open]);

  const loadConversation = useCallback(async (id: number) => {
    setError(null);
    try {
      const c = await api<AssistantConversation>(`/assistant/conversations/${id}`);
      conversationRef.current = c.id;
      setConversationId(c.id);
      setMessages(c.messages);
      setProposals(Object.fromEntries(c.proposals.map((p) => [p.id, p])));
      remember(c.id);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        remember(null);
        conversationRef.current = null;
        setConversationId(null);
        setMessages([]);
      } else setError(messageOf(e));
    }
  }, []);

  function openPanel() {
    setOpen(true);
    // Brings back this tab's conversation (the panel may have been closed, or the page reloaded).
    const id = remembered();
    if (id !== null && conversationId === null && !messages.length && !pending) void loadConversation(id);
  }

  useEffect(() => {
    if (!open || view !== "list") return;
    let cancelled = false;
    api<AssistantConversationSummary[]>("/assistant/conversations")
      .then((data) => !cancelled && setList(data))
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [open, view]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, pending, open, view]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || confirming) return;
      voiceRef.current?.stop(null, "panel closed (Escape)");
      setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, confirming]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      voiceRef.current?.stop(null, "page closed");
    },
    [],
  );

  // Voice mode never runs alongside a video call (they'd share the microphone), nor in a
  // tab the patient has left.
  useEffect(() => {
    if (call) voiceRef.current?.stop("Voice mode stopped because a video call started.", "video call started");
  }, [call]);
  useEffect(() => {
    if (voiceState === "off") return;
    const onHide = () => document.hidden && voiceRef.current?.stop("Voice mode stopped because you left the page.", "left the page");
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [voiceState]);

  /** Send a message. In voice mode a new turn replaces one still being answered (the patient
   * spoke over it), and the reply's text is also handed to the voice as it arrives. */
  async function send(text: string, voice?: VoiceTurn): Promise<SendResult> {
    const result: SendResult = { voiceConfirm: null };
    const message = text.trim();
    if (!message || (!voice && abortRef.current)) return result;
    setError(null);
    if (!voice) setDraft("");
    setPending({ text: message, reply: "", status: null });
    const controller = new AbortController();
    voice?.signal.addEventListener("abort", () => controller.abort());
    abortRef.current?.abort();
    abortRef.current = controller;
    let id = conversationRef.current;
    const body = {
      text: message,
      conversation_id: id,
      ...(voice ? { voice: true, language: voice.language, confirming_proposal_id: voice.confirming } : {}),
    };
    try {
      let res: Response | null = null;
      for (let attempt = 0; res === null; attempt += 1) {
        try {
          res = await apiStream("/assistant/messages", body, controller.signal);
        } catch (e) {
          // An interrupted reply may still be closing on the server for a moment.
          if (voice && e instanceof ApiError && e.status === 409 && attempt < 10 && !controller.signal.aborted) {
            await wait(400);
            continue;
          }
          throw e;
        }
      }
      for await (const { event, data } of readEvents(res)) {
        const d = data as Record<string, unknown>;
        if (event === "conversation") {
          id = d.id as number;
          conversationRef.current = id;
          setConversationId(id);
          remember(id);
        } else if (event === "delta") {
          voice?.onText(d.text as string);
          setPending((p) => p && { ...p, reply: p.reply + (d.text as string), status: null });
        } else if (event === "status") {
          setPending((p) => p && { ...p, status: d.text as string });
        } else if (event === "done" || event === "error") {
          if (event === "error") setError(typeof d.message === "string" ? d.message : "Something went wrong. Please try again.");
          result.voiceConfirm = typeof d.voice_confirm === "number" ? d.voice_confirm : null;
          const proposalsIn = (d.proposals as AssistantProposal[] | undefined) ?? [];
          setProposals((prev) => ({ ...prev, ...Object.fromEntries(proposalsIn.map((p) => [p.id, p])) }));
        }
      }
      // The saved conversation is the record: reload it (ids, merged reply, cards).
      if (id !== null) await loadConversation(id);
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(messageOf(e));
        if (!voice) setDraft(message); // not sent (e.g. the daily limit): keep it to try again
        if (id !== null) await loadConversation(id);
        if (voice && e instanceof ApiError && (e.status === 429 || e.status === 403)) voiceRef.current?.stop(e.message, `server refused (${e.status})`);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setPending(null);
      }
      void api<AssistantStatus>("/assistant")
        .then(setStatus)
        .catch(() => {});
      if (!voice) inputRef.current?.focus();
    }
    return result;
  }
  useEffect(() => {
    sendRef.current = send;
  });

  async function startVoice() {
    if (voiceRef.current) return;
    setError(null);
    setVoiceNotice(null);
    const session = new VoiceSession(voiceLanguage, {
      onState: setVoiceState,
      onCaption: setCaption,
      onNotice: setVoiceNotice,
      onStopped: (message) => {
        if (voiceRef.current === session) voiceRef.current = null;
        setVoiceNotice(message);
      },
      sendTurn: ({ text, confirming, onText, signal }) =>
        sendRef.current(text, { language: voiceLanguageRef.current, confirming, onText, signal }),
    }, status?.spoken_replies ?? false);
    voiceRef.current = session;
    await session.start();
  }

  function talk() {
    if (status?.voice_consent) void startVoice();
    else setConfirming({ kind: "voice" });
  }

  function endVoice() {
    voiceRef.current?.stop(null, "End pressed");
    setVoiceNotice(null);
  }

  function chooseLanguage(language: VoiceLanguage) {
    setVoiceLanguage(language);
    voiceLanguageRef.current = language;
    voiceRef.current?.setLanguage(language);
    try {
      window.localStorage.setItem(VOICE_LANGUAGE_KEY, language);
    } catch {
      // not remembered
    }
  }

  function closePanel() {
    voiceRef.current?.stop(null, "panel closed");
    setOpen(false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void send(draft);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(draft);
    }
  }

  function newChat() {
    if (pending) return;
    conversationRef.current = null;
    setConversationId(null);
    setMessages([]);
    setProposals({});
    setError(null);
    setView("chat");
    remember(null);
    inputRef.current?.focus();
  }

  /** The account holder's record, or a family member's (`personId`): each is allowed separately. */
  async function setHistoryAccess(allowed: boolean, personId?: number) {
    setStatus(
      await api<AssistantStatus>("/assistant/settings", {
        method: "PUT",
        body: { history_access: allowed, ...(personId ? { person_id: personId } : {}) },
      }),
    );
  }

  async function setVoiceConsent(agreed: boolean) {
    setStatus(await api<AssistantStatus>("/assistant/settings", { method: "PUT", body: { voice_consent: agreed } }));
  }

  async function deleteConversation(id: number) {
    await api(`/assistant/conversations/${id}`, { method: "DELETE" });
    setList((l) => l?.filter((c) => c.id !== id) ?? null);
    if (id === conversationId) newChat();
    setConfirming(null);
  }

  // Following a link from the chat on a phone (where the panel covers the page) closes it.
  const closeOnSmallScreens = () => window.matchMedia("(max-width: 639px)").matches && closePanel();

  if (!status?.available || stage !== null) return null;

  const busy = pending !== null;
  const left = Math.max(0, status.daily_limit - status.used_today);

  return (
    <>
      {!open && (
        <button
          ref={launcherRef}
          type="button"
          onClick={openPanel}
          aria-label="Open the Hamara Doctor assistant"
          className="fixed right-4 bottom-(--float-bottom) z-(--z-fixed) flex min-h-12 items-center gap-2 rounded-full bg-brand-700 px-4 py-3 font-semibold text-white shadow-raised transition-[background-color,transform] duration-150 hover:bg-brand-800 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        >
          <MessageCircle className="size-6" aria-hidden />
          <span className="hidden sm:inline">Ask Hamara Doctor</span>
        </button>
      )}

      {open && (
        <section
          ref={panelRef}
          tabIndex={-1}
          role="dialog"
          aria-modal={isPhone ? "true" : undefined}
          aria-label="Hamara Doctor assistant"
          className="fixed inset-0 z-(--z-overlay) flex flex-col bg-white outline-none sm:inset-auto sm:right-4 sm:bottom-(--float-bottom) sm:h-[min(42rem,calc(100dvh-6rem))] sm:w-[25rem] sm:rounded-card sm:border sm:border-line sm:shadow-overlay"
        >
          <header className="flex items-center gap-1 border-b border-line ps-4 pe-2 py-2.5">
            <AssistantAvatar />
            <div className="ms-1 min-w-0 flex-1">
              <h2 className="truncate font-bold text-ink">Hamara Doctor assistant</h2>
              <p className="truncate text-xs text-slate-500">Finds doctors and manages your appointments</p>
            </div>
            <IconButton
              label={view === "list" ? "Back to the chat" : "Your chats"}
              size="sm"
              onClick={() => setView(view === "list" ? "chat" : "list")}
              disabled={busy}
              aria-pressed={view === "list"}
              className="text-slate-600"
            >
              {view === "list" ? <MessageSquare aria-hidden /> : <History aria-hidden />}
            </IconButton>
            <IconButton label="New chat" size="sm" onClick={newChat} disabled={busy} className="text-slate-600">
              <Plus aria-hidden />
            </IconButton>
            <IconButton label="Close the assistant" size="sm" onClick={closePanel} className="text-slate-600">
              <X aria-hidden />
            </IconButton>
          </header>

          {view === "list" ? (
            <div className="flex-1 overflow-y-auto p-4">
              <div className="mb-4 rounded-card-sm border border-line p-3">
                <Checkbox
                  label="Let the assistant read my health record"
                  hint="To answer questions about your medicines, diagnoses and visits. Items you marked private are never included. You can switch this off any time: it applies from your next message. What the assistant already wrote stays in your saved chats until you delete them."
                  checked={status.history_access}
                  onChange={(e) =>
                    e.target.checked
                      ? setConfirming({ kind: "allow" })
                      : void setHistoryAccess(false).catch((x) => setError(messageOf(x)))
                  }
                />
                {(status.family_history_access ?? []).map((f) => (
                  <div key={f.person_id} className="mt-2 border-t border-line pt-1">
                    <Checkbox
                      label={`… and ${f.full_name ?? "this family member"}'s record`}
                      hint="Allowed separately for each family member."
                      checked={f.history_access}
                      onChange={(e) =>
                        e.target.checked
                          ? setConfirming({ kind: "allow", person: { id: f.person_id, name: f.full_name } })
                          : void setHistoryAccess(false, f.person_id).catch((x) => setError(messageOf(x)))
                      }
                    />
                  </div>
                ))}
              </div>
              {status.voice_consent && (
                <div className="mb-4 rounded-card-sm border border-line p-3">
                  <Checkbox
                    label="Voice mode allowed"
                    hint={`Your speech is turned into text by your browser's speech service (Google in Chrome, Microsoft in Edge).${status.spoken_replies ? " Replies are read aloud by ElevenLabs." : ""} Untick to withdraw; you'll be asked again next time.`}
                    checked
                    onChange={() => {
                      voiceRef.current?.stop(null, "voice mode permission withdrawn");
                      void setVoiceConsent(false).catch((x) => setError(messageOf(x)));
                    }}
                  />
                </div>
              )}
              <h3 className="text-h4">Your conversations</h3>
              {error && (
                <Alert tone="error" className="mt-2">
                  {error}
                </Alert>
              )}
              {list === null && <BlockLoading label="Loading your conversations…" className="mt-3" />}
              {list?.length === 0 && (
                <p className="mt-2 text-sm text-slate-500">No conversations yet. Ask something and it will be saved here.</p>
              )}
              <ul className="mt-2 space-y-1">
                {list?.map((c) => (
                  <li key={c.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        void loadConversation(c.id);
                        setView("chat");
                      }}
                      aria-current={c.id === conversationId ? "true" : undefined}
                      className={cx(
                        "min-h-11 min-w-0 flex-1 truncate rounded-field px-3 py-2 text-start text-sm transition-colors duration-150 hover:bg-surface-tint",
                        c.id === conversationId ? "bg-brand-50 font-semibold text-brand-800" : "text-ink",
                        focusRing,
                      )}
                    >
                      {c.title}
                    </button>
                    <IconButton
                      label={`Delete conversation: ${c.title}`}
                      size="sm"
                      onClick={() => setConfirming({ kind: "delete", id: c.id, title: c.title })}
                      className="text-slate-500 hover:text-danger-700"
                    >
                      <Trash2 aria-hidden />
                    </IconButton>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-slate-500">Conversations are deleted after 90 days without use.</p>
            </div>
          ) : (
            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
              {messages.length === 0 && !pending && (
                <div className="flex items-start gap-2">
                  <AssistantAvatar />
                  <div className="min-w-0 flex-1">
                    <p className={ASSISTANT_BUBBLE}>
                      Hi! I can find doctors, check free times, and book, cancel or move your appointments. Ask in English or Urdu.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {SUGGESTIONS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => void send(s)}
                          className={cx(
                            "inline-flex min-h-10 items-center rounded-pill border border-line-strong bg-surface px-3.5 py-1.5 text-start text-sm font-medium text-ink transition-colors duration-150 hover:border-brand-400 hover:bg-brand-50",
                            focusRing,
                          )}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {messages.map((m) =>
                m.role === "user" ? (
                  <UserMessage key={m.id} text={m.content} time={clock(m.created_at)} />
                ) : (
                  <div key={m.id} className="flex items-start gap-2" data-testid="assistant-reply">
                    <AssistantAvatar />
                    <div className="min-w-0 flex-1">
                      {m.content && (
                        <p dir="auto" className={ASSISTANT_BUBBLE}>
                          {m.content}
                        </p>
                      )}
                      <Cards
                        cards={m.cards}
                        proposals={proposals}
                        historyAccess={(personId) =>
                          personId
                            ? (status.family_history_access ?? []).some((f) => f.person_id === personId && f.history_access)
                            : status.history_access
                        }
                        busy={busy}
                        onPick={(t) => void send(t)}
                        onProposal={(p) => setProposals((prev) => ({ ...prev, [p.id]: p }))}
                        onAllowHistory={(person) => setConfirming({ kind: "allow", person })}
                        onOpenLink={closeOnSmallScreens}
                      />
                      {clock(m.created_at) && <span className="mt-1 block px-1 text-xs text-slate-500">{clock(m.created_at)}</span>}
                    </div>
                  </div>
                ),
              )}
              {pending && (
                <>
                  <UserMessage text={pending.text} />
                  <div className="flex items-start gap-2">
                    <AssistantAvatar />
                    <div className="min-w-0 flex-1">
                      {pending.reply && (
                        <p dir="auto" className={ASSISTANT_BUBBLE}>
                          {pending.reply}
                        </p>
                      )}
                      <p className="mt-1 flex items-center gap-1.5 px-1 text-xs text-slate-500" role="status">
                        {(pending.status || !pending.reply) && <Spinner className="size-3.5" />}
                        {pending.status ?? (pending.reply ? "" : "Thinking…")}
                      </p>
                    </div>
                  </div>
                </>
              )}
              {error && <Alert tone="error">{error}</Alert>}
            </div>
          )}

          {view === "chat" && voiceState !== "off" && (
            <div className="border-t border-line p-3" data-testid="voice-bar">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  aria-hidden="true"
                  className={cx(
                    "size-3 shrink-0 rounded-full",
                    voiceState === "hearing"
                      ? "bg-danger-600"
                      : voiceState === "speaking"
                        ? "bg-brand-600"
                        : voiceState === "listening"
                          ? "animate-pulse bg-success-500"
                          : "bg-slate-400",
                  )}
                />
                <p role="status" className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                  {VOICE_LABELS[voiceState]}
                </p>
                <SegmentedControl
                  size="sm"
                  label="Voice language"
                  value={voiceLanguage}
                  onChange={chooseLanguage}
                  options={[
                    { value: "ur", label: "اردو" },
                    { value: "en", label: "English" },
                  ]}
                />
                {(voiceState === "speaking" || voiceState === "thinking") && (
                  <Button size="sm" variant="secondary" onClick={() => voiceRef.current?.stopSpeaking()}>
                    Stop speaking
                  </Button>
                )}
                <Button size="sm" variant="danger" onClick={endVoice}>
                  End
                </Button>
              </div>
              {caption && (
                <p dir="auto" className="mt-2 text-sm text-slate-700" data-testid="voice-caption">
                  {caption}
                </p>
              )}
              {voiceNotice && <p className="mt-2 text-xs text-warning-800">{voiceNotice}</p>}
              <p className="mt-2 text-xs leading-snug text-slate-500">
                Speak naturally; pause when you&apos;re done. To interrupt, just talk (or say &quot;ruko&quot;), or press Stop
                speaking. Say &quot;yes&quot; (ہاں) to confirm what it asks. Your speech is turned into text by your
                browser&apos;s speech service (Google in Chrome, Microsoft in Edge).
                {status?.spoken_replies && " Replies are read aloud by ElevenLabs."}
              </p>
            </div>
          )}
          {view === "chat" && voiceState === "off" && (
            <form onSubmit={submit} className="border-t border-line p-3">
              <div className="flex items-end gap-2">
                <label htmlFor="assistant-input" className="sr-only">
                  Message the assistant
                </label>
                <Textarea
                  id="assistant-input"
                  ref={inputRef}
                  rows={1}
                  maxLength={MAX_CHARS}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={onKeyDown}
                  disabled={left === 0}
                  placeholder={left === 0 ? "Daily message limit reached" : "Ask about doctors or appointments…"}
                  className="max-h-32 min-w-0 flex-1 resize-none py-2.5"
                  style={{ minHeight: "2.75rem" }}
                />
                <IconButton label="Send" type="submit" variant="primary" disabled={busy || !draft.trim() || left === 0}>
                  <Send aria-hidden />
                </IconButton>
                {canTalk && (
                  <IconButton
                    label="Start a voice conversation"
                    variant="secondary"
                    onClick={talk}
                    disabled={busy || left === 0}
                    title="Talk to the assistant"
                  >
                    <Mic aria-hidden />
                  </IconButton>
                )}
              </div>
              {voiceNotice && <p className="mt-2 text-xs text-warning-800">{voiceNotice}</p>}
              <p className="mt-2 text-xs leading-snug text-slate-500">
                AI assistant: it can make mistakes and doesn&apos;t give medical advice. In an emergency call 1122.
                {left <= 10 && ` ${left} message${left === 1 ? "" : "s"} left today.`}
              </p>
            </form>
          )}
        </section>
      )}

      {confirming?.kind === "voice" && (
        <ConfirmDialog
          title="Talk to the assistant?"
          confirmLabel="Agree and start"
          busyLabel="Starting…"
          cancelLabel="Not now"
          onConfirm={async () => {
            await setVoiceConsent(true);
            setConfirming(null);
            void startVoice();
          }}
          onClose={() => setConfirming(null)}
        >
          <p>
            In voice mode the microphone stays on until you press End. What you say is turned into text by your browser&apos;s
            speech service — <span className="font-semibold text-ink">in Chrome, that&apos;s Google; in Edge, Microsoft</span> — so your words,
            including any health details you mention, are sent to it for that. The text is then handled like a typed message.
          </p>
          {status?.spoken_replies && (
            <p>
              Replies are read aloud by <span className="font-semibold text-ink">ElevenLabs</span>: the text of each reply,
              which may include health details, is sent to it to be turned into speech.
            </p>
          )}
          <p>
            Replies are read aloud, and you can talk over them. When the assistant prepares a booking, cancellation or new time,
            it asks you to confirm: a clear &quot;yes&quot; (ہاں) carries it out, &quot;no&quot; (نہیں) doesn&apos;t.
          </p>
          <p>You can withdraw this agreement any time under Chats.</p>
        </ConfirmDialog>
      )}
      {confirming?.kind === "allow" && (
        <ConfirmDialog
          title={`Let the assistant read ${confirming.person ? `${confirming.person.name}'s` : "your"} health record?`}
          confirmLabel="Allow"
          busyLabel="Saving…"
          cancelLabel="Not now"
          onConfirm={async () => {
            await setHistoryAccess(true, confirming.person?.id);
            setConfirming(null);
          }}
          onClose={() => setConfirming(null)}
        >
          <p>
            The assistant will be able to read {confirming.person ? `${confirming.person.name}'s` : "your"} allergies, conditions,
            medicines, diagnoses and visit records to answer your questions. Items marked private are never included.
          </p>
          <p>
            Your questions and the parts of your record needed to answer them are sent to an AI service that doesn&apos;t keep
            them. Your record is read again for each new message, so switching this off (under Chats) or marking an item private
            applies from your next message. What the assistant has already written stays part of that chat until you delete it.
          </p>
        </ConfirmDialog>
      )}
      {confirming?.kind === "delete" && (
        <ConfirmDialog
          title="Delete this conversation?"
          confirmLabel="Delete conversation"
          busyLabel="Deleting…"
          cancelLabel="Keep it"
          tone="danger"
          onConfirm={() => deleteConversation(confirming.id)}
          onClose={() => setConfirming(null)}
        >
          <p>
            <span className="font-semibold text-ink">{confirming.title}</span> will be deleted. Appointments you booked or changed
            through it aren&apos;t affected.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
