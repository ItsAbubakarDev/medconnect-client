"use client";

import { useSearchParams } from "next/navigation";
import { Lock, LockOpen, Plus, Upload } from "lucide-react";
import { Suspense, useCallback, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { EntryDialog } from "@/components/health/entry-dialog";
import { FileViewer, patientFileUrls } from "@/components/health/file-viewer";
import { ConsultationCard, DocumentGroups, EntryRow, QuickGlance, Timeline } from "@/components/health/history-views";
import { UploadDialog } from "@/components/health/upload-dialog";
import { RequireRole } from "@/components/require-role";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Container,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  PageLoading,
  Select,
  Skeleton,
  SkeletonCard,
  SkeletonText,
  TabPanel,
  Tabs,
  Textarea,
} from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { clinicToday } from "@/lib/format";
import { BLOOD_GROUPS, DOCUMENT_LABELS, KIND_LABELS, documentTitle } from "@/lib/health";
import type { TimelineItem } from "@/lib/health";
import { PersonSwitcher, firstName, useFamily, usePerson, whose, withPerson } from "@/lib/family";
import { useDiscardConfirm, useLeaveGuard } from "@/lib/leave-guard";
import { useLiveRefresh } from "@/lib/use-live-refresh";
import type {
  BloodGroup,
  DocumentType,
  HealthEntry,
  HealthEntryKind,
  MedicalDocument,
  MedicalHistory,
  PatientProfile,
} from "@/lib/types";

const KINDS: HealthEntryKind[] = [
  "allergy",
  "condition",
  "medication",
  "diagnosis",
  "lab_result",
  "surgery",
  "hospitalization",
  "family_history",
  "note",
];
type Tab = "overview" | "timeline" | "documents";

function PrivacyButton({ isPrivate, onToggle }: { isPrivate: boolean; onToggle: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={busy}
      aria-pressed={isPrivate}
      icon={isPrivate ? <Lock aria-hidden /> : <LockOpen aria-hidden />}
      title={isPrivate ? "Private: never shared automatically" : "Shared with your doctors through appointments"}
      onClick={async () => {
        setBusy(true);
        try {
          await onToggle();
        } finally {
          setBusy(false);
        }
      }}
    >
      {isPrivate ? "Private" : "Make private"}
    </Button>
  );
}

function ProfileCard({ history, personId, onSaved }: { history: MedicalHistory; personId: number | null; onSaved: () => void }) {
  const p = history.profile;
  const [form, setForm] = useState({
    blood_group: (p?.blood_group ?? "") as BloodGroup | "",
    height_cm: p?.height_cm ? String(Number(p.height_cm)) : "",
    weight_kg: p?.weight_kg ? String(Number(p.weight_kg)) : "",
    is_private: p?.is_private ?? false,
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [savedForm, setSavedForm] = useState(form);
  useLeaveGuard(JSON.stringify(form) !== JSON.stringify(savedForm));

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await api(withPerson("/patients/me/medical-profile", personId), {
        method: "PUT",
        body: {
          blood_group: form.blood_group || null,
          height_cm: form.height_cm ? Number(form.height_cm).toFixed(1) : null,
          weight_kg: form.weight_kg ? Number(form.weight_kg).toFixed(1) : null,
          is_private: form.is_private,
        },
      });
      setSavedForm(form);
      setMessage({ tone: "success", text: "Saved." });
      onSaved();
    } catch (err) {
      setMessage({ tone: "error", text: messageOf(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card as="section">
      <h2 className="text-h4 text-ink">Basic medical profile</h2>
      <form onSubmit={save} className="mt-4 grid gap-4 sm:grid-cols-[repeat(3,minmax(0,1fr))_auto] sm:items-end">
        <Field label="Blood group" htmlFor="p-blood">
          <Select
            id="p-blood"
            value={form.blood_group}
            onChange={(e) => setForm((f) => ({ ...f, blood_group: e.target.value as BloodGroup | "" }))}
          >
            <option value="">Not known</option>
            {BLOOD_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Height (cm)" htmlFor="p-height">
          <Input
            id="p-height"
            type="number"
            inputMode="decimal"
            min={30}
            max={260}
            step={0.1}
            value={form.height_cm}
            onChange={(e) => setForm((f) => ({ ...f, height_cm: e.target.value }))}
          />
        </Field>
        <Field label="Weight (kg)" htmlFor="p-weight">
          <Input
            id="p-weight"
            type="number"
            inputMode="decimal"
            min={1}
            max={500}
            step={0.1}
            value={form.weight_kg}
            onChange={(e) => setForm((f) => ({ ...f, weight_kg: e.target.value }))}
          />
        </Field>
        <Button type="submit" loading={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
        <Checkbox
          className="sm:col-span-4"
          label="Keep these private"
          hint="Not shared with doctors automatically."
          checked={form.is_private}
          onChange={(e) => setForm((f) => ({ ...f, is_private: e.target.checked }))}
        />
      </form>
      {message && (
        <div className="mt-3">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      )}
    </Card>
  );
}

function DocumentEditDialog({
  document: d,
  personId,
  onClose,
  onSaved,
}: {
  document: MedicalDocument;
  personId: number | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    document_type: d.document_type,
    report_date: d.report_date,
    title: d.title ?? "",
    provider_name: d.provider_name ?? "",
    description: d.description ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initial] = useState(form);
  const { requestClose, discardDialog, asking } = useDiscardConfirm(JSON.stringify(form) !== JSON.stringify(initial), onClose);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api(withPerson(`/patients/me/documents/${d.id}`, personId), { method: "PATCH", body: { ...form } });
      onSaved();
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  }

  return (
    <>
      <Dialog
        title="Edit document details"
        onClose={requestClose}
        size="lg"
        // While "Discard your changes?" is on top, Escape and the backdrop belong to it.
        busy={saving || asking}
        footer={
          <>
            <Button variant="secondary" onClick={requestClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="doc-edit-form" loading={saving}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </>
        }
      >
        <form id="doc-edit-form" onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type" htmlFor="d-type">
              <Select
                id="d-type"
                data-autofocus
                value={form.document_type}
                onChange={(e) => setForm((f) => ({ ...f, document_type: e.target.value as DocumentType }))}
              >
                {(Object.keys(DOCUMENT_LABELS) as DocumentType[]).map((t) => (
                  <option key={t} value={t}>
                    {DOCUMENT_LABELS[t]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Date of the report" htmlFor="d-date">
              <Input
                id="d-date"
                type="date"
                required
                max={clinicToday()}
                value={form.report_date}
                onChange={(e) => setForm((f) => ({ ...f, report_date: e.target.value }))}
              />
            </Field>
          </div>
          <Field label="Title" htmlFor="d-title">
            <Input
              id="d-title"
              maxLength={200}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            />
          </Field>
          <Field label="Doctor or hospital" htmlFor="d-provider">
            <Input
              id="d-provider"
              maxLength={255}
              value={form.provider_name}
              onChange={(e) => setForm((f) => ({ ...f, provider_name: e.target.value }))}
            />
          </Field>
          <Field label="Description" htmlFor="d-desc">
            <Textarea
              id="d-desc"
              rows={3}
              maxLength={5000}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </Field>
          {error && <Alert tone="error">{error}</Alert>}
        </form>
      </Dialog>
      {discardDialog}
    </>
  );
}

/** Placeholder shaped like the overview while the record loads. */
function RecordSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading health record…</span>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rounded-card border border-line bg-surface p-4" aria-hidden>
            <Skeleton className="h-3 w-20" />
            <SkeletonText lines={2} className="mt-3" />
          </div>
        ))}
      </div>
      <SkeletonCard />
      <SkeletonCard />
    </div>
  );
}

type DialogState =
  | { type: "entry"; kind: HealthEntryKind; entry?: HealthEntry }
  | { type: "upload"; addTo?: MedicalDocument }
  | { type: "edit-document"; document: MedicalDocument }
  | { type: "delete-entry"; entry: HealthEntry }
  | { type: "delete-document"; document: MedicalDocument }
  | { type: "view"; document: MedicalDocument; fileId?: number }
  | { type: "unprivate"; path: string; title: string }
  | { type: "stop-medication"; entry: HealthEntry };

function HealthRecord() {
  const { family, error, reload } = useFamily();
  const { person, personId, setPerson } = usePerson(family);
  if (error && !family) {
    return (
      <Container className="py-16">
        <ErrorState title="Your health record couldn't be opened" message={error} onRetry={reload} />
      </Container>
    );
  }
  if (!person) return <PageLoading />;
  // Keyed by person: switching shows a fresh record (no state carried over from the last one).
  return (
    <PersonRecord
      key={person.id}
      person={person}
      personId={personId}
      switcher={<PersonSwitcher family={family} person={person} onChange={setPerson} />}
    />
  );
}

function PersonRecord({ person, personId, switcher }: { person: PatientProfile; personId: number | null; switcher: ReactNode }) {
  const P = useCallback((path: string) => withPerson(path, personId), [personId]);
  const params = useSearchParams();
  const requested = params.get("tab");
  const [tab, setTab] = useState<Tab>(requested === "timeline" || requested === "documents" ? requested : "overview");
  const [history, setHistory] = useState<{ data?: MedicalHistory; error?: string } | null>(null);
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  // A doctor adding a consultation record (a notification) shows up without a reload.
  const liveTick = useLiveRefresh(60_000);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    api<MedicalHistory>(P("/patients/me/history"))
      .then((data) => !cancelled && setHistory({ data }))
      .catch((e) => !cancelled && setHistory((prev) => (prev?.data ? prev : { error: messageOf(e) })));
    return () => {
      cancelled = true;
    };
  }, [version, liveTick, P]);

  const data = history?.data;
  const close = () => setDialog(null);
  const doneAndReload = () => {
    setDialog(null);
    reload();
  };
  const retry = () => {
    setHistory(null);
    reload();
  };

  // Hiding an item is always safe; showing it to doctors again is asked first.
  async function setPrivate(path: string, isPrivate: boolean, title: string) {
    if (!isPrivate) return setDialog({ type: "unprivate", path, title });
    await api(path, { method: "PATCH", body: { is_private: true } });
    reload();
  }

  function entryActions(e: HealthEntry): ReactNode {
    const doctors = e.source === "consultation";
    return (
      <>
        <PrivacyButton
          isPrivate={e.is_private}
          onToggle={() => setPrivate(P(`/patients/me/health-entries/${e.id}`), !e.is_private, e.title)}
        />
        {!doctors && (
          <>
            <Button variant="secondary" size="sm" onClick={() => setDialog({ type: "entry", kind: e.kind, entry: e })}>
              Edit
            </Button>
            <Button variant="danger" size="sm" onClick={() => setDialog({ type: "delete-entry", entry: e })}>
              Delete
            </Button>
          </>
        )}
        {doctors && e.kind === "medication" && e.status === "active" && (
          <Button variant="secondary" size="sm" onClick={() => setDialog({ type: "stop-medication", entry: e })}>
            I&apos;ve stopped it
          </Button>
        )}
      </>
    );
  }

  function documentActions(d: MedicalDocument): ReactNode {
    return (
      <>
        <PrivacyButton
          isPrivate={d.is_private}
          onToggle={() => setPrivate(P(`/patients/me/documents/${d.id}`), !d.is_private, documentTitle(d))}
        />
        {d.source === "patient" && (
          <>
            <Button variant="secondary" size="sm" onClick={() => setDialog({ type: "upload", addTo: d })}>
              Add files
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setDialog({ type: "edit-document", document: d })}>
              Edit
            </Button>
            <Button variant="danger" size="sm" onClick={() => setDialog({ type: "delete-document", document: d })}>
              Delete
            </Button>
          </>
        )}
      </>
    );
  }

  function timelineActions(item: TimelineItem): ReactNode {
    if (item.entry)
      return (
        <PrivacyButton
          isPrivate={item.isPrivate}
          onToggle={() => setPrivate(P(`/patients/me/health-entries/${item.entry!.id}`), !item.isPrivate, item.entry!.title)}
        />
      );
    if (item.document)
      return (
        <PrivacyButton
          isPrivate={item.isPrivate}
          onToggle={() =>
            setPrivate(P(`/patients/me/documents/${item.document!.id}`), !item.isPrivate, documentTitle(item.document!))
          }
        />
      );
    if (item.consultation)
      return (
        <PrivacyButton
          isPrivate={item.isPrivate}
          onToggle={() =>
            setPrivate(P(`/patients/me/consultations/${item.consultation!.id}`), !item.isPrivate, "this consultation record")
          }
        />
      );
    return null;
  }

  const counts = data && {
    timeline:
      data.entries.filter((e) => e.consultation_id === null).length +
      data.documents.filter((d) => d.consultation_id === null).length +
      data.consultations.length,
    documents: data.documents.length,
  };

  return (
    <Container className="py-8 lg:py-10">
      <PageHeader
        title={person.is_account_holder ? "My health record" : `${firstName(person.full_name)}'s health record`}
        subtitle={
          person.is_account_holder
            ? "Only you can change it. When you book, it's shared with that doctor — except anything you keep private."
            : `Only you can change it. When you book for ${firstName(person.full_name)}, it's shared with that doctor — except anything you keep private.`
        }
        actions={
          <Button onClick={() => setDialog({ type: "upload" })} disabled={!data} icon={<Upload aria-hidden />}>
            Upload document
          </Button>
        }
      />

      {switcher}

      <Tabs
        className="mt-6"
        label="Health record"
        idBase="record"
        value={tab}
        onChange={setTab}
        items={[
          { key: "overview", label: "Overview" },
          { key: "timeline", label: "Timeline", count: counts?.timeline ?? null },
          { key: "documents", label: "Documents", count: counts?.documents ?? null },
        ]}
      />

      <TabPanel idBase="record" value={tab} className="mt-6">
        {!history && <RecordSkeleton />}
        {history?.error && <ErrorState title={`${whose(person, true)} health record couldn't be loaded`} message={history.error} onRetry={retry} />}

        {data && tab === "overview" && (
          <div className="space-y-6">
            <QuickGlance history={data} />
            <ProfileCard history={data} personId={personId} onSaved={reload} />
            {KINDS.map((kind) => {
              const list = data.entries.filter((e) => e.kind === kind);
              return (
                <Card key={kind} as="section">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-h4 text-ink">{KIND_LABELS[kind].many}</h2>
                    <Button variant="secondary" size="sm" icon={<Plus aria-hidden />} onClick={() => setDialog({ type: "entry", kind })}>
                      Add {KIND_LABELS[kind].one.toLowerCase()}
                    </Button>
                  </div>
                  {list.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">Nothing added yet.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-line">
                      {list.map((e) => (
                        <EntryRow key={e.id} entry={e} actions={entryActions(e)} />
                      ))}
                    </ul>
                  )}
                </Card>
              );
            })}
            <section>
              <h2 className="mb-3 text-h3 text-ink">Consultation records</h2>
              {data.consultations.length === 0 ? (
                <EmptyState title="No consultation records yet" illustration="doctor" compact>
                  After a consultation, your doctor&apos;s record appears here.
                </EmptyState>
              ) : (
                <div className="grid gap-3">
                  {data.consultations.map((c) => (
                    <ConsultationCard
                      key={c.id}
                      consultation={c}
                      onOpenDocument={(d, fileId) => setDialog({ type: "view", document: d, fileId })}
                      actions={
                        <PrivacyButton
                          isPrivate={c.is_private}
                          onToggle={() =>
                            setPrivate(P(`/patients/me/consultations/${c.id}`), !c.is_private, "this consultation record")
                          }
                        />
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {data && tab === "timeline" && (
          <Timeline
            history={data}
            onOpenDocument={(d) => setDialog({ type: "view", document: d })}
            actionsFor={timelineActions}
          />
        )}

        {data && tab === "documents" && (
          <DocumentGroups
            documents={data.documents}
            onOpen={(d, fileId) => setDialog({ type: "view", document: d, fileId })}
            actionsFor={documentActions}
            empty={
              <EmptyState
                title="No documents yet"
                illustration="records"
                action={
                  <Button icon={<Upload aria-hidden />} onClick={() => setDialog({ type: "upload" })}>
                    Upload document
                  </Button>
                }
              >
                Upload lab reports, prescriptions, X-rays and scans — including DICOM images from a hospital CD.
              </EmptyState>
            }
          />
        )}
      </TabPanel>

      {dialog?.type === "entry" && (
        <EntryDialog
          kind={dialog.kind}
          entry={dialog.entry}
          personId={personId}
          documents={data?.documents}
          onClose={close}
          onSaved={doneAndReload}
        />
      )}
      {dialog?.type === "upload" && (
        <UploadDialog addTo={dialog.addTo} personId={personId} onClose={close} onDone={doneAndReload} />
      )}
      {dialog?.type === "edit-document" && (
        <DocumentEditDialog document={dialog.document} personId={personId} onClose={close} onSaved={doneAndReload} />
      )}
      {dialog?.type === "view" && (
        <FileViewer
          document={dialog.document}
          startFileId={dialog.fileId}
          urls={patientFileUrls(dialog.document.id, personId)}
          onClose={close}
        />
      )}
      {dialog?.type === "delete-entry" && (
        <ConfirmDialog
          title={`Delete “${dialog.entry.title}”?`}
          confirmLabel="Delete"
          busyLabel="Deleting…"
          tone="danger"
          onConfirm={async () => {
            await api(P(`/patients/me/health-entries/${dialog.entry.id}`), { method: "DELETE" });
            doneAndReload();
          }}
          onClose={close}
        >
          <p>
            It&apos;s removed from your health record, and doctors you share with won&apos;t see it any more. This can&apos;t be
            undone.
          </p>
        </ConfirmDialog>
      )}
      {dialog?.type === "delete-document" && (
        <ConfirmDialog
          title={`Delete “${documentTitle(dialog.document)}”?`}
          confirmLabel="Delete document"
          busyLabel="Deleting…"
          tone="danger"
          onConfirm={async () => {
            await api(P(`/patients/me/documents/${dialog.document.id}`), { method: "DELETE" });
            doneAndReload();
          }}
          onClose={close}
        >
          <p>
            Its {dialog.document.files.length} file{dialog.document.files.length > 1 ? "s are" : " is"} deleted for good, and
            doctors you share with won&apos;t see it any more. This can&apos;t be undone.
          </p>
        </ConfirmDialog>
      )}
      {dialog?.type === "unprivate" && (
        <ConfirmDialog
          title={`Share “${dialog.title}” with your doctors?`}
          confirmLabel="Yes, share it"
          busyLabel="Sharing…"
          cancelLabel="Keep it private"
          onConfirm={async () => {
            await api(dialog.path, { method: "PATCH", body: { is_private: false } });
            doneAndReload();
          }}
          onClose={close}
        >
          <p>
            It stops being private. Doctors you&apos;re sharing your history with through an appointment can see it straight away,
            unless you untick it on that appointment&apos;s sharing page.
          </p>
        </ConfirmDialog>
      )}
      {dialog?.type === "stop-medication" && (
        <ConfirmDialog
          title={`Mark ${dialog.entry.title} as stopped?`}
          confirmLabel="Yes, I've stopped it"
          busyLabel="Saving…"
          onConfirm={async () => {
            await api(P(`/patients/me/health-entries/${dialog.entry.id}`), {
              method: "PATCH",
              body: { status: "stopped", end_date: clinicToday() },
            });
            doneAndReload();
          }}
          onClose={close}
        >
          <p>
            It moves from your current medicines to past ones, with today as the end date. Your doctor prescribed it, so you
            can&apos;t switch it back yourself.
          </p>
        </ConfirmDialog>
      )}
    </Container>
  );
}

export default function HealthRecordPage() {
  return (
    <RequireRole role="patient">
      <Suspense fallback={<PageLoading />}>
        <HealthRecord />
      </Suspense>
    </RequireRole>
  );
}
