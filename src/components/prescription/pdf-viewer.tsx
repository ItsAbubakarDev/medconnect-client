"use client";

import { Download, ExternalLink, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { api, messageOf } from "@/lib/api";
import { useFocusTrap } from "@/lib/use-focus-trap";

import { Alert, Button, IconButton, Spinner, buttonClass, useLockBodyScroll } from "../ui";

/**
 * A prescription's PDF in a full-screen panel (the doctor's preview of a draft, or an issued
 * one), with Download and Open in a new tab. Fetched with the access token, so not a plain
 * link. Phones often can't show a PDF inside a page: there, Open/Download are what work.
 */
export function PdfViewer({
  prescriptionId,
  number,
  title,
  onClose,
}: {
  prescriptionId: number;
  number: string;
  title: string;
  onClose: () => void;
}) {
  const trapRef = useRef<HTMLDivElement>(null);
  useFocusTrap(trapRef);
  useLockBodyScroll();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    let created: string | null = null;
    let cancelled = false;
    api<Blob>(`/prescriptions/${prescriptionId}/pdf`, { responseType: "blob" })
      .then((blob) => {
        if (cancelled) return;
        created = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
        setUrl(created);
      })
      .catch((e) => !cancelled && setError(messageOf(e)));
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [prescriptionId, retry]);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  const filename = `Prescription-${number}.pdf`;
  return (
    <div
      ref={trapRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-(--z-modal) flex flex-col bg-ink/80 backdrop-blur-[2px] animate-fade-in"
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-4 py-3 shadow-card sm:px-6">
        <p className="min-w-0 flex-1 basis-48 truncate font-semibold text-ink">{title}</p>
        {url && (
          <>
            <a href={url} target="_blank" rel="noopener" className={buttonClass("secondary", "sm")}>
              <ExternalLink aria-hidden />
              <span className="hidden sm:inline">Open in new tab</span>
              <span className="sm:hidden">Open</span>
            </a>
            <a href={url} download={filename} className={buttonClass("primary", "sm")}>
              <Download aria-hidden />
              <span className="hidden sm:inline">Download PDF</span>
              <span className="sm:hidden">Download</span>
            </a>
          </>
        )}
        <IconButton ref={closeRef} label="Close" variant="secondary" size="sm" onClick={onClose}>
          <X aria-hidden />
        </IconButton>
      </div>
      <div className="flex-1 overflow-hidden p-2 sm:p-4">
        {error ? (
          <div className="mx-auto max-w-md pt-10">
            <Alert
              tone="error"
              action={
                <Button size="sm" variant="secondary" onClick={() => {
                    setError(null);
                    setRetry((n) => n + 1);
                  }}>
                  Try again
                </Button>
              }
            >
              {error}
            </Alert>
          </div>
        ) : url ? (
          <iframe title={title} src={url} className="h-full w-full rounded-card-sm bg-white" />
        ) : (
          <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 pt-16 text-sm text-white">
            <Spinner className="size-7" />
            Preparing the PDF…
          </div>
        )}
      </div>
    </div>
  );
}
