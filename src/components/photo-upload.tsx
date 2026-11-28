"use client";

import { useEffect, useRef, useState } from "react";

import { api, API_URL, messageOf } from "@/lib/api";

import { ConfirmDialog } from "./confirm-dialog";
import { Alert, Avatar, Button } from "./ui";

/**
 * A profile photo: shown, replaced or removed. `src` is a public address (a doctor's photo)
 * or `privatePath` an API path read with the session (a patient's photo).
 */
export function PhotoUpload({
  name,
  uploadPath,
  src,
  privatePath,
  hasPhoto,
  onChanged,
}: {
  name: string;
  uploadPath: string;
  src?: string | null;
  privatePath?: string;
  hasPhoto: boolean;
  onChanged: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    if (!privatePath || !hasPhoto) return;
    let url: string | null = null;
    let cancelled = false;
    api<Blob>(privatePath, { responseType: "blob" })
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setBlobUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [privatePath, hasPhoto, version]);

  const shown = hasPhoto ? (privatePath ? blobUrl : src ? `${API_URL}${src}` : null) : null;

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      await api(uploadPath, { method: "POST", body: form });
      setVersion((v) => v + 1);
      onChanged();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    await api(uploadPath, { method: "DELETE" });
    setBlobUrl(null);
    setConfirmRemove(false);
    onChanged();
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element -- an API image (public, or a private blob URL)
        <img src={shown} alt={`Photo of ${name}`} className="h-20 w-20 rounded-full object-cover ring-1 ring-slate-200" />
      ) : (
        <Avatar text={name || "?"} size="lg" />
      )}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Uploading…" : hasPhoto ? "Change photo" : "Add a photo"}
          </Button>
          {hasPhoto && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmRemove(true)}>
              Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-slate-500">JPG, PNG or WebP, up to 5 MB. Location and other details in the file are removed.</p>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label="Choose a photo"
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
        />
        {error && <Alert tone="error">{error}</Alert>}
      </div>
      {confirmRemove && (
        <ConfirmDialog title="Remove the photo?" confirmLabel="Remove" busyLabel="Removing…" tone="danger" onConfirm={remove} onClose={() => setConfirmRemove(false)}>
          <p>Your initials are shown instead.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
