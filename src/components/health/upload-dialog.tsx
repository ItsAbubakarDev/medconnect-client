"use client";

import { FolderOpen, Paperclip, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { ApiError, api, messageOf } from "@/lib/api";
import { withPerson } from "@/lib/family";
import { clinicToday } from "@/lib/format";
import { DOCUMENT_LABELS, documentTitle } from "@/lib/health";
import { useDiscardConfirm } from "@/lib/leave-guard";
import type { DocumentType, MedicalDocument } from "@/lib/types";
import { useFocusTrap } from "@/lib/use-focus-trap";

import { Alert, Button, Checkbox, DialogShell, Field, IconButton, Input, Select, Textarea, buttonClass, cx, useLockBodyScroll } from "../ui";

// Files a CD export carries besides the images; never worth uploading.
const SKIP = /^(DICOMDIR|\..*|thumbs\.db|desktop\.ini|autorun\.inf|.*\.(exe|dll|inf|ini|htm|html|txt|xml|js|css|jar))$/i;

type Progress = { done: number; total: number; failed: { name: string; error: string }[] };

/** A file input dressed as a secondary button; the label is the tap target. */
const pickerClass = (disabled: boolean) =>
  cx(
    buttonClass("secondary", "md", "cursor-pointer"),
    "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-600",
    disabled && "cursor-not-allowed opacity-50",
  );

/** Upload a new record (or, with `addTo`, more files to an existing one). Several files can
 * be picked at once, or a whole folder — e.g. a hospital CD with a CT study's images. They
 * go up one at a time: the first creates the record, the rest join it. */
export function UploadDialog({
  addTo,
  personId = null,
  onClose,
  onDone,
}: {
  addTo?: MedicalDocument;
  /** Whose record: a family member's profile id, or null for the account holder. */
  personId?: number | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const trapRef = useRef<HTMLDivElement>(null);
  useFocusTrap(trapRef);
  useLockBodyScroll();
  const [type, setType] = useState<DocumentType>("lab_report");
  // Scans usually carry their own date (DICOM): blank means "take it from the files".
  const [reportDate, setReportDate] = useState(clinicToday());
  const [dateTouched, setDateTouched] = useState(false);
  const [title, setTitle] = useState("");
  const [provider, setProvider] = useState("");
  const [description, setDescription] = useState("");
  const [isPrivate, setPrivate] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = progress !== null && progress.done < progress.total;
  const finished = progress !== null && progress.done === progress.total;
  const imaging = type === "xray" || type === "scan";
  const folderInput = useRef<HTMLInputElement>(null);

  // Files picked or details typed (or an upload running): closing or leaving asks first.
  const dirty =
    !finished && (busy || files.length > 0 || title.trim() !== "" || provider.trim() !== "" || description.trim() !== "");
  const { requestClose, discardDialog, asking } = useDiscardConfirm(dirty, onClose);
  const onCloseRef = useRef(requestClose);
  const askingRef = useRef(asking);
  const busyRef = useRef(busy);
  useEffect(() => {
    onCloseRef.current = requestClose;
    askingRef.current = asking;
    busyRef.current = busy;
  });
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    trapRef.current?.querySelector<HTMLElement>("select, input:not([type=file])")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busyRef.current && !askingRef.current && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  useEffect(() => {
    // webkitdirectory isn't in React's typings; set it directly.
    folderInput.current?.setAttribute("webkitdirectory", "");
  }, []);

  function pick(list: FileList | null) {
    const picked = [...(list ?? [])].filter((f) => !SKIP.test(f.name) && f.size > 0);
    setFiles((prev) => [...prev, ...picked]);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (files.length === 0) return;
    setError(null);
    const state: Progress = { done: 0, total: files.length, failed: [] };
    setProgress({ ...state });
    let documentId = addTo?.id ?? null;
    for (const file of files) {
      const form = new FormData();
      form.append("file", file, file.name);
      try {
        if (documentId === null) {
          form.append("document_type", type);
          if (reportDate) form.append("report_date", reportDate);
          if (title.trim()) form.append("title", title.trim());
          if (provider.trim()) form.append("provider_name", provider.trim());
          if (description.trim()) form.append("description", description.trim());
          form.append("is_private", String(isPrivate));
          const created = await api<MedicalDocument>(withPerson("/patients/me/documents", personId), { method: "POST", body: form });
          documentId = created.id;
        } else {
          await api<MedicalDocument>(withPerson(`/patients/me/documents/${documentId}/files`, personId), { method: "POST", body: form });
        }
      } catch (err) {
        state.failed.push({ name: file.name, error: messageOf(err) });
        if (err instanceof ApiError && err.status === 0) {
          setError(messageOf(err));
          break; // offline: no point trying the rest
        }
      }
      state.done += 1;
      setProgress({ ...state, failed: [...state.failed] });
    }
    if (state.failed.length === 0) onDone();
  }

  const totalMb = files.reduce((n, f) => n + f.size, 0) / (1024 * 1024);
  return (
    <>
      <DialogShell panelRef={trapRef} size="lg" labelledBy="upload-title" padded={false} onBackdrop={() => !busy && requestClose()}>
        <div className="flex items-start gap-3 border-b border-line px-5 py-4 sm:px-6">
          <h2 id="upload-title" className="min-w-0 flex-1 break-words text-h4 text-ink">
            {addTo ? `Add files to “${documentTitle(addTo)}”` : "Upload a medical document"}
          </h2>
          <IconButton label="Close" size="sm" onClick={requestClose} disabled={busy} className="-mr-2 -mt-1 text-slate-500">
            <X aria-hidden />
          </IconButton>
        </div>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
            {!addTo && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Type" htmlFor="u-type" required>
                    <Select
                      id="u-type"
                      value={type}
                      onChange={(e) => {
                        const next = e.target.value as DocumentType;
                        setType(next);
                        if (!dateTouched) setReportDate(next === "xray" || next === "scan" ? "" : clinicToday());
                      }}
                      disabled={busy}
                    >
                      {(Object.keys(DOCUMENT_LABELS) as DocumentType[]).map((t) => (
                        <option key={t} value={t}>
                          {DOCUMENT_LABELS[t]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field
                    label={imaging ? "Date of the scan" : "Date of the report"}
                    htmlFor="u-date"
                    required={!imaging}
                    hint={imaging ? "Leave blank to use the date inside the scan files (DICOM)" : undefined}
                  >
                    <Input
                      id="u-date"
                      type="date"
                      required={!imaging}
                      max={clinicToday()}
                      value={reportDate}
                      onChange={(e) => {
                        setDateTouched(true);
                        setReportDate(e.target.value);
                      }}
                      disabled={busy}
                    />
                  </Field>
                </div>
                <Field
                  label="Title"
                  htmlFor="u-title"
                  optional
                  hint={imaging ? "Left blank, it's taken from the scan (e.g. “CT scan · Chest”)" : undefined}
                >
                  <Input
                    id="u-title"
                    maxLength={200}
                    value={title}
                    placeholder="e.g. Complete blood count"
                    onChange={(e) => setTitle(e.target.value)}
                    disabled={busy}
                  />
                </Field>
                <Field label="Doctor or hospital" htmlFor="u-provider" optional>
                  <Input
                    id="u-provider"
                    maxLength={255}
                    value={provider}
                    placeholder="e.g. Chughtai Lab"
                    onChange={(e) => setProvider(e.target.value)}
                    disabled={busy}
                  />
                </Field>
                <Field label="Description" htmlFor="u-desc" optional>
                  <Textarea
                    id="u-desc"
                    rows={2}
                    maxLength={5000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    disabled={busy}
                  />
                </Field>
                <Checkbox
                  label="Keep private"
                  hint="Never shared with a doctor automatically."
                  className="rounded-card-sm border border-line px-3"
                  checked={isPrivate}
                  onChange={(e) => setPrivate(e.target.checked)}
                  disabled={busy}
                />
              </>
            )}

            <div className="space-y-2">
              <p className="text-sm font-semibold text-ink">
                Files{" "}
                <span className="text-danger-600" aria-hidden>
                  *
                </span>
              </p>
              <p className="text-xs text-slate-500">
                PDF, JPEG, PNG or WebP up to 10 MB each, or DICOM images from X-ray / CT / MRI machines up to 100 MB each.
              </p>
              <div className="flex flex-wrap gap-2">
                <label className={pickerClass(busy)}>
                  <Paperclip aria-hidden />
                  Choose files
                  <input type="file" multiple className="sr-only" disabled={busy} onChange={(e) => pick(e.target.files)} />
                </label>
                <label className={pickerClass(busy)}>
                  <FolderOpen aria-hidden />
                  Choose a folder (e.g. a scan CD)
                  <input
                    ref={folderInput}
                    type="file"
                    multiple
                    className="sr-only"
                    disabled={busy}
                    onChange={(e) => pick(e.target.files)}
                  />
                </label>
                {files.length > 0 && !busy && (
                  <Button variant="ghost" onClick={() => setFiles([])}>
                    Clear
                  </Button>
                )}
              </div>
              {files.length > 0 && (
                <p className="break-words text-sm text-slate-700">
                  {files.length === 1 ? files[0].name : `${files.length} files`} · {totalMb.toFixed(1)} MB
                </p>
              )}
            </div>

            {progress && (
              <div role="status" className="space-y-2">
                <div className="h-2 overflow-hidden rounded-pill bg-slate-100">
                  <div className="h-full rounded-pill bg-brand-700 transition-[width] duration-300" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
                </div>
                <p className="text-sm text-slate-600">
                  {busy
                    ? `Uploading ${progress.done + 1} of ${progress.total}…`
                    : `Uploaded ${progress.total - progress.failed.length} of ${progress.total}.`}
                </p>
              </div>
            )}
            {finished && progress.failed.length > 0 && (
              <Alert tone="warning">
                {progress.failed.length} file{progress.failed.length > 1 ? "s" : ""} couldn&apos;t be added:
                <ul className="mt-1 list-disc ps-5">
                  {progress.failed.slice(0, 5).map((f, i) => (
                    <li key={i} className="break-words">
                      {f.name}: {f.error}
                    </li>
                  ))}
                </ul>
                {progress.failed.length > 5 && <p className="mt-1">…and {progress.failed.length - 5} more.</p>}
              </Alert>
            )}
            {error && <Alert tone="error">{error}</Alert>}
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-line bg-surface-tint px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            {finished ? (
              <Button onClick={onDone}>Done</Button>
            ) : (
              <>
                <Button variant="secondary" onClick={requestClose} disabled={busy}>
                  Cancel
                </Button>
                <Button type="submit" loading={busy} disabled={files.length === 0}>
                  {busy ? "Uploading…" : `Upload${files.length > 1 ? ` ${files.length} files` : ""}`}
                </Button>
              </>
            )}
          </div>
        </form>
      </DialogShell>
      {discardDialog}
    </>
  );
}
