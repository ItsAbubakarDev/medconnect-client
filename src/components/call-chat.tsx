"use client";

import { useChat, useMaybeLayoutContext, useRemoteParticipants } from "@livekit/components-react";
import type { ReceivedChatMessage } from "@livekit/components-react";
import { FolderOpen, Lock, MessageSquare, Paperclip, Send, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { Dialog, EmptyState, ErrorState, IconButton, Input, SkeletonText, Spinner, cx, focusRing } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { withPerson } from "@/lib/family";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { documentTitle, formatSize } from "@/lib/health";
import type { CallDocument, MedicalDocument, PatientAppointment } from "@/lib/types";

import { ConfirmDialog } from "./confirm-dialog";
import { FileViewer, WORD_TYPE, callFileUrls } from "./health/file-viewer";

// A chat message announcing a shared document: "[[doc:<share id>]] <title>". The document
// itself is fetched from the server (only the two people on the appointment can open it).
const DOC_MESSAGE = /^\[\[doc:(\d+)\]\]\s?([\s\S]*)$/;

function kindOf(d: MedicalDocument): string {
  const f = d.files[0];
  if (!f) return "Document";
  if (f.is_dicom) return d.files.length > 1 ? `Scan · ${d.files.length} images` : "Scan";
  if (f.content_type === "application/pdf") return "PDF";
  if (f.content_type === WORD_TYPE) return "Word";
  if (f.content_type.startsWith("image/")) return "Photo";
  return "File";
}

/** "2:05 PM" for a message's timestamp. */
function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** A shared document as an attachment chip; pressing it opens the file. */
function DocChip({ share, onOpen }: { share: CallDocument; onOpen: () => void }) {
  const d = share.document;
  const size = d.files.reduce((n, f) => n + f.size_bytes, 0);
  const title = documentTitle(d);
  return (
    <button
      type="button"
      onClick={onOpen}
      title={`Open ${title}`}
      className={cx(
        "inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-pill border border-line-strong bg-surface ps-3 pe-3.5 text-start text-sm font-medium text-ink transition-colors duration-150 hover:border-brand-400 hover:bg-brand-50",
        focusRing,
      )}
    >
      <Paperclip className="size-4 shrink-0 text-brand-700" aria-hidden />
      <span className="min-w-0 truncate">{title}</span>
      <span className="shrink-0 text-xs font-normal text-slate-500">
        {kindOf(d)} · {formatSize(size)}
      </span>
    </button>
  );
}

/** Pick a document from the patient's own health record to share in the call. */
function RecordPicker({
  appointmentId,
  onPick,
  onClose,
}: {
  /** Lists the record of the person this appointment is for (the account holder or a family member). */
  appointmentId: number;
  onPick: (d: MedicalDocument) => void;
  onClose: () => void;
}) {
  const [docs, setDocs] = useState<MedicalDocument[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    api<PatientAppointment[]>("/appointments/me")
      .then((all) => {
        const patient = all.find((a) => a.id === appointmentId)?.patient;
        return api<MedicalDocument[]>(withPerson("/patients/me/documents", patient && !patient.is_account_holder ? patient.id : null));
      })
      .then((list) => !cancelled && setDocs(list))
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
    };
  }, [appointmentId, attempt]);

  return (
    <Dialog title="Share from your health record" onClose={onClose}>
      {error ? (
        <ErrorState
          title="Couldn't load your documents"
          message={error}
          onRetry={() => {
            setDocs(null);
            setError(null);
            setAttempt((a) => a + 1);
          }}
        />
      ) : docs === null ? (
        <div role="status" aria-live="polite" className="p-2">
          <span className="sr-only">Loading your documents…</span>
          <SkeletonText lines={4} />
        </div>
      ) : docs.length === 0 ? (
        <EmptyState compact illustration="records" title="No documents yet">
          There are no documents in your health record yet.
        </EmptyState>
      ) : (
        <ul className="space-y-1">
          {docs.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                onClick={() => onPick(d)}
                className={cx(
                  "flex min-h-11 w-full items-center gap-3 rounded-card-sm px-3 py-2 text-start transition-colors duration-150 hover:bg-surface-tint",
                  focusRing,
                )}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-card-sm bg-brand-50 text-brand-700">
                  <Paperclip className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{documentTitle(d)}</span>
                  <span className="flex items-center gap-1 truncate text-xs text-slate-600">
                    {kindOf(d)} · {formatDate(d.report_date)}
                    {d.is_private && (
                      <>
                        {" · "}
                        <Lock className="size-3" aria-hidden />
                        private
                      </>
                    )}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

type Pending = { kind: "upload"; file: File } | { kind: "record"; doc: MedicalDocument };

/**
 * The in-call chat: LiveKit's messages (same data and behaviour as its own chat panel, drawn
 * in our kit), plus sharing documents. A shared file is uploaded to the server — kept with
 * the appointment and in the patient's health record — and announced in the chat; everything
 * shared in this appointment's calls is listed at the top, also for someone who joins later.
 */
export function CallChat({ appointmentId, open, className = "" }: { appointmentId: number; open: boolean; className?: string }) {
  const { session } = useAuth();
  const isPatient = session?.role === "patient";
  const { chatMessages, send, isSending } = useChat();
  const layout = useMaybeLayoutContext();
  const remote = useRemoteParticipants()[0];
  const otherName = remote?.name || (isPatient ? "your doctor" : "the patient");
  const ulRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastReadAt = useRef(0);
  const [docs, setDocs] = useState<CallDocument[]>([]);
  const [docsVersion, setDocsVersion] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // "Sharing report.pdf…"
  const [viewing, setViewing] = useState<CallDocument | null>(null);
  const [showAllDocs, setShowAllDocs] = useState(false);

  // Everything shared so far; refreshed whenever a "document shared" message comes in.
  const docMessages = chatMessages.filter((m) => DOC_MESSAGE.test(m.message)).length;
  useEffect(() => {
    let cancelled = false;
    api<CallDocument[]>(`/appointments/${appointmentId}/call-documents`)
      .then((list) => !cancelled && setDocs(list))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [appointmentId, docMessages, docsVersion]);

  useEffect(() => {
    ulRef.current?.scrollTo({ top: ulRef.current.scrollHeight });
  }, [chatMessages, docs, open]);

  // The unread badge on the chat button (as LiveKit's own chat does it).
  useEffect(() => {
    if (!layout || chatMessages.length === 0) return;
    const latest = chatMessages[chatMessages.length - 1].timestamp;
    if (layout.widget.state?.showChat) {
      lastReadAt.current = latest;
      return;
    }
    const unread = chatMessages.filter((m) => m.timestamp > lastReadAt.current).length;
    if (unread > 0 && layout.widget.state?.unreadMessages !== unread)
      layout.widget.dispatch?.({ msg: "unread_msg", count: unread });
  }, [chatMessages, layout, layout?.widget]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = inputRef.current?.value.trim();
    if (!text || !inputRef.current) return;
    await send(text);
    inputRef.current.value = "";
    inputRef.current.focus();
  }

  async function share(p: Pending) {
    setBusy(`Sharing ${p.kind === "upload" ? p.file.name : documentTitle(p.doc)}…`);
    let shared: CallDocument;
    if (p.kind === "upload") {
      const form = new FormData();
      form.append("file", p.file, p.file.name);
      shared = await api<CallDocument>(`/appointments/${appointmentId}/call-documents`, { method: "POST", body: form });
    } else {
      shared = await api<CallDocument>(`/appointments/${appointmentId}/call-documents/from-record`, {
        method: "POST",
        body: { document_id: p.doc.id },
      });
    }
    setPending(null);
    setBusy(null);
    setDocs((list) => (list.some((d) => d.id === shared.id) ? list : [...list, shared])); // shown at once, then refreshed
    setDocsVersion((v) => v + 1);
    await send(`[[doc:${shared.id}]] ${documentTitle(shared.document)}`).catch(() => {});
  }

  const byId = new Map(docs.map((d) => [d.id, d]));
  const shownDocs = showAllDocs ? docs : docs.slice(-3);
  const sharedBy = (s: CallDocument) => (s.shared_by === session?.role ? "shared by you" : `from ${s.shared_by_name ?? s.shared_by}`);

  /** The bubble's tone follows who wrote it: the patient (brand) or the doctor (neutral). */
  function bubbleTone(local: boolean): string {
    const role = local ? session?.role : isPatient ? "doctor" : "patient";
    return role === "patient" ? "bg-brand-50 text-ink" : "bg-slate-100 text-ink";
  }

  function entry(msg: ReceivedChatMessage, idx: number, all: ReceivedChatMessage[]) {
    const local = !!msg.from?.isLocal;
    const hideName = idx >= 1 && all[idx - 1].from === msg.from;
    const hideTimestamp = hideName && msg.timestamp - all[idx - 1].timestamp < 60_000;
    const doc = DOC_MESSAGE.exec(msg.message);
    const share = doc ? byId.get(Number(doc[1])) : undefined;
    return (
      <li key={msg.id ?? idx} className={cx("flex flex-col gap-1", local ? "items-end" : "items-start")}>
        {!hideName && (
          <span className="px-1 text-xs font-semibold text-slate-600">{local ? "You" : (msg.from?.name ?? msg.from?.identity)}</span>
        )}
        <div
          className={cx(
            "max-w-[85%] min-w-0 rounded-card-sm px-3 py-2 text-sm break-words",
            local ? "rounded-ee-sm" : "rounded-es-sm",
            bubbleTone(local),
          )}
        >
          {doc ? (
            <>
              <span className="mb-1.5 block text-xs text-slate-600">{local ? "You shared a document" : "Shared a document"}</span>
              {share ? <DocChip share={share} onOpen={() => setViewing(share)} /> : <span className="block">{doc[2] || "Document"}</span>}
            </>
          ) : (
            <span className="whitespace-pre-wrap">{msg.message}</span>
          )}
        </div>
        {!hideTimestamp && (
          <time dateTime={new Date(msg.timestamp).toISOString()} className="px-1 text-xs text-slate-500">
            {clock(msg.timestamp)}
          </time>
        )}
      </li>
    );
  }

  return (
    <aside aria-label="Messages" className={cx("min-h-0 flex-col border-line bg-surface text-ink [color-scheme:light]", open ? "flex" : "hidden", className)}>
      <div className="flex shrink-0 items-center gap-2 border-b border-line ps-4 pe-2 py-2">
        <MessageSquare className="size-4 shrink-0 text-brand-700" aria-hidden />
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">Messages</h2>
        {layout && (
          <IconButton label="Close messages" size="sm" className="text-slate-500" onClick={() => layout.widget.dispatch?.({ msg: "hide_chat" })}>
            <X aria-hidden />
          </IconButton>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {docs.length > 0 && (
          <div className="border-b border-line bg-surface-tint px-3 py-2" data-testid="shared-documents">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="text-eyebrow text-slate-600">Shared documents ({docs.length})</p>
              {docs.length > 3 && (
                <button
                  type="button"
                  className={cx("min-h-8 rounded-field px-1.5 text-xs font-semibold text-brand-700 hover:underline", focusRing)}
                  onClick={() => setShowAllDocs((v) => !v)}
                >
                  {showAllDocs ? "Show fewer" : "Show all"}
                </button>
              )}
            </div>
            <ul className="max-h-40 space-y-1.5 overflow-y-auto">
              {shownDocs.map((s) => (
                <li key={s.id} className="flex min-w-0 flex-col items-start gap-0.5">
                  <DocChip share={s} onOpen={() => setViewing(s)} />
                  <span className="px-1 text-xs text-slate-500">{sharedBy(s)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-3" ref={ulRef}>
          {chatMessages.length === 0 && (
            <li className="m-auto max-w-xs text-center text-sm text-slate-500">
              Messages are only seen during this call. You can also share a document here.
            </li>
          )}
          {chatMessages.map(entry)}
        </ul>
        {busy && (
          <p role="status" className="flex items-center gap-2 px-3 py-1.5 text-xs text-slate-600">
            <Spinner className="size-3.5" />
            {busy}
          </p>
        )}
      </div>

      <form className="relative flex shrink-0 items-center gap-2 border-t border-line p-2 sm:p-3" onSubmit={submit}>
        <IconButton
          label="Share a document"
          variant="secondary"
          aria-haspopup={isPatient ? "menu" : undefined}
          aria-expanded={isPatient ? menuOpen : undefined}
          title="Share a document (PDF, photo, scan or Word file)"
          disabled={busy !== null}
          onClick={() => (isPatient ? setMenuOpen((o) => !o) : fileRef.current?.click())}
        >
          <Paperclip aria-hidden />
        </IconButton>
        {menuOpen && (
          <div
            role="menu"
            className="absolute bottom-full start-2 z-(--z-dropdown) mb-2 w-64 overflow-hidden rounded-card-sm border border-line bg-surface p-1 shadow-raised sm:start-3"
          >
            <button
              type="button"
              role="menuitem"
              className={cx("flex min-h-11 w-full items-center gap-3 rounded-field px-3 py-2 text-start text-sm hover:bg-surface-tint", focusRing)}
              onClick={() => {
                setMenuOpen(false);
                fileRef.current?.click();
              }}
            >
              <Upload className="size-4 shrink-0 text-brand-700" aria-hidden />
              <span>
                <span className="block font-semibold text-ink">Upload a file</span>
                <span className="block text-xs text-slate-600">PDF, photo, scan or Word document</span>
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={cx("flex min-h-11 w-full items-center gap-3 rounded-field px-3 py-2 text-start text-sm hover:bg-surface-tint", focusRing)}
              onClick={() => {
                setMenuOpen(false);
                setPicking(true);
              }}
            >
              <FolderOpen className="size-4 shrink-0 text-brand-700" aria-hidden />
              <span className="font-semibold text-ink">From my health record</span>
            </button>
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose a document to share"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) setPending({ kind: "upload", file });
          }}
        />
        <Input
          disabled={isSending}
          ref={inputRef}
          type="text"
          placeholder="Write a message…"
          aria-label="Message"
          className="min-w-0 flex-1"
          onInput={(ev) => ev.stopPropagation()}
          onKeyDown={(ev) => ev.stopPropagation()}
          onKeyUp={(ev) => ev.stopPropagation()}
        />
        <IconButton label="Send" type="submit" variant="primary" disabled={isSending}>
          <Send aria-hidden />
        </IconButton>
      </form>

      {picking && (
        <RecordPicker
          appointmentId={appointmentId}
          onClose={() => setPicking(false)}
          onPick={(doc) => {
            setPicking(false);
            setPending({ kind: "record", doc });
          }}
        />
      )}
      {pending && (
        <ConfirmDialog
          title={`Share “${pending.kind === "upload" ? pending.file.name : documentTitle(pending.doc)}” in the call?`}
          confirmLabel="Share"
          busyLabel="Sharing…"
          onConfirm={async () => {
            try {
              await share(pending);
            } catch (e) {
              setBusy(null);
              throw e; // shown in the dialog, which stays open
            }
          }}
          onClose={() => setPending(null)}
        >
          {pending.kind === "upload" && (
            <p>
              {pending.file.name} · {formatSize(pending.file.size)}
            </p>
          )}
          <p>
            {isPatient
              ? pending.kind === "upload"
                ? `${otherName} can open it straight away. It's also saved to your health record, linked to this visit.`
                : `${otherName} can open it from this call${pending.doc.is_private ? ", even though it's private in your record" : ""}.`
              : `${otherName} can open it straight away. It's also added to their health record as a document from you.`}
          </p>
          {isPatient && (
            <p className="text-sm text-slate-600">
              {`${otherName} can keep opening it from this appointment later. Changing your sharing settings doesn't take it back`}
              {pending.kind === "upload" || pending.doc.source === "patient"
                ? " — deleting it from your health record does."
                : "."}
            </p>
          )}
        </ConfirmDialog>
      )}
      {viewing && (
        <FileViewer document={viewing.document} urls={callFileUrls(appointmentId, viewing.id)} onClose={() => setViewing(null)} />
      )}
    </aside>
  );
}
