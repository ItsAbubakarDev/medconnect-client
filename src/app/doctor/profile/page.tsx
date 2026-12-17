"use client";

import { useSearchParams } from "next/navigation";
import { ArrowRight, ExternalLink, FileText, Save, Upload } from "lucide-react";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { SubmitForReview, VerificationBanner, canSubmit, listOf } from "@/components/doctor-verification";
import { MultiPicker } from "@/components/multi-picker";
import { PhotoUpload } from "@/components/photo-upload";
import { RequireRole } from "@/components/require-role";
import { SignOutEverywhere } from "@/components/sign-out-everywhere";
import {
  Alert,
  Button,
  ButtonLink,
  Card,
  Container,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  PageLoading,
  Select,
  Skeleton,
  SkeletonText,
  Textarea,
} from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useDiscovery } from "@/lib/discovery";
import { useLeaveGuard } from "@/lib/leave-guard";
import type { DoctorDocument, DoctorProfile } from "@/lib/types";

const DOC_KINDS = { degree: "Degree", pmdc_certificate: "PMDC certificate", other: "Other" } as const;

function formOf(profile: DoctorProfile) {
  return {
    full_name: profile.full_name ?? "",
    title: profile.title ?? "",
    gender: profile.gender ?? "",
    specialty: profile.specialty ?? "",
    sub_specialty: profile.sub_specialty ?? "",
    qualifications: profile.qualifications ?? "",
    experience_years: profile.experience_years?.toString() ?? "",
    bio: profile.bio ?? "",
    pmdc_number: profile.pmdc_number ?? "",
    pmdc_registration_type: profile.pmdc_registration_type ?? "",
    registration_valid_until: profile.registration_valid_until ?? "",
    expertise: (profile.expertise ?? []).join(", "),
  };
}

/**
 * The doctor's proof (degree, PMDC certificate). `onChanged` re-reads the profile, since a
 * document may have been the last thing missing: then the doctor is asked to send it for review.
 */
function Documents({ profile, onChanged }: { profile: DoctorProfile; onChanged: (uploaded: boolean) => Promise<void> }) {
  const [docs, setDocs] = useState<DoctorDocument[] | null>(null);
  const [kind, setKind] = useState<keyof typeof DOC_KINDS>("degree");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<DoctorDocument | null>(null);
  const [opening, setOpening] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(() => api<DoctorDocument[]>("/doctors/me/documents").then(setDocs).catch((e) => setError(messageOf(e))), []);
  useEffect(() => {
    load();
  }, [load]);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("kind", kind);
      await api("/doctors/me/documents", { method: "POST", body: form });
      await load();
      await onChanged(true);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function open(doc: DoctorDocument) {
    setOpening(doc.id);
    setError(null);
    const tab = window.open("", "_blank"); // now, in the click: opened after the download it would be blocked
    try {
      const blob = await api<Blob>(`/doctors/me/documents/${doc.id}/file`, { responseType: "blob" });
      const url = URL.createObjectURL(blob);
      if (tab) tab.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      tab?.close();
      setError(`Couldn't open ${doc.original_filename}: ${messageOf(e)}`);
    } finally {
      setOpening(null);
    }
  }

  const underReview = profile.verification_status === "pending";
  const unsent = docs !== null && docs.length > 0 && ["draft", "rejected", "expired"].includes(profile.verification_status);

  return (
    <Card as="section">
      <h2 className="text-h3">Verification documents</h2>
      <p className="mt-1 text-sm text-slate-600">
        A copy of your degree or PMDC certificate (PDF or photo). Only you and Hamara Doctor&apos;s reviewers see these.
      </p>
      {docs === null && !error && (
        <div className="mt-4 space-y-3" role="status" aria-label="Loading documents">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
        </div>
      )}
      {docs?.length === 0 && (
        <EmptyState compact illustration={null} title="No documents yet" className="mt-4">
          Upload your degree or PMDC certificate below.
        </EmptyState>
      )}
      {docs && docs.length > 0 && (
        <ul className="mt-3 divide-y divide-line">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="flex min-w-0 flex-1 items-start gap-2">
                <FileText className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />
                <span className="min-w-0">
                  <span className="font-medium text-ink">{DOC_KINDS[d.kind]}</span>{" "}
                  <span className="break-all text-slate-600">· {d.original_filename}</span>
                </span>
              </span>
              <span className="flex shrink-0 gap-2">
                <Button size="sm" variant="outline" loading={opening === d.id} onClick={() => open(d)}>
                  Open
                </Button>
                {!underReview && (
                  <Button size="sm" variant="ghost" onClick={() => setRemoving(d)}>
                    Remove
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {underReview && <p className="mt-3 text-sm text-slate-600">Sent to Hamara Doctor. They can&apos;t be removed while we check them.</p>}
      {unsent && profile.missing_fields.length > 0 && (
        <Alert tone="warning" className="mt-3">
          Saved, but not sent to Hamara Doctor yet. Still needed: {listOf(profile.missing_fields)}.
        </Alert>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,14rem)_auto] sm:items-end">
        <Field label="Document type" htmlFor="doc-kind">
          <Select id="doc-kind" value={kind} onChange={(e) => setKind(e.target.value as keyof typeof DOC_KINDS)}>
            {Object.entries(DOC_KINDS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </Select>
        </Field>
        <Button variant="secondary" loading={busy} icon={<Upload aria-hidden />} onClick={() => input.current?.click()}>
          {busy ? "Uploading…" : "Upload a document"}
        </Button>
        <input ref={input} type="file" className="sr-only" aria-label="Choose a document" accept="application/pdf,image/jpeg,image/png,image/webp"
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </div>
      {error && (
        <div className="mt-3">
          <Alert
            tone="error"
            action={
              docs === null ? (
                <Button variant="secondary" size="sm" onClick={load}>
                  Try again
                </Button>
              ) : undefined
            }
          >
            {error}
          </Alert>
        </div>
      )}
      {removing && (
        <ConfirmDialog title="Remove this document?" confirmLabel="Remove" busyLabel="Removing…" tone="danger"
          onConfirm={async () => {
            try {
              await api(`/doctors/me/documents/${removing.id}`, { method: "DELETE" });
              await load();
              await onChanged(false);
            } catch (e) {
              setError(messageOf(e));
            }
            setRemoving(null);
          }}
          onClose={() => setRemoving(null)}>
          <p>{removing.original_filename} will be deleted.</p>
        </ConfirmDialog>
      )}
    </Card>
  );
}

function ProfileForm({ profile: initial, welcome }: { profile: DoctorProfile; welcome: boolean }) {
  const { reloadProfile } = useAuth();
  const ref = useDiscovery();
  const [profile, setProfile] = useState(initial);
  const [form, setForm] = useState(() => formOf(initial));
  const [languages, setLanguages] = useState<string[]>(initial.languages ?? []);
  const [conditions, setConditions] = useState<string[]>(initial.conditions ?? []);
  const [procedures, setProcedures] = useState<string[]>(initial.procedures ?? []);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const snapshot = JSON.stringify([form, languages, conditions, procedures]);
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot);
  const locked = new Set(profile.locked_fields ?? []);
  const lockedHint = "Verified by Hamara Doctor. To change it, contact Hamara Doctor support.";
  useLeaveGuard(snapshot !== savedSnapshot);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const saved = await api<DoctorProfile>("/doctors/me", {
        method: "PUT",
        body: {
          full_name: form.full_name,
          title: orNull(form.title),
          gender: orNull(form.gender),
          specialty: orNull(form.specialty),
          sub_specialty: orNull(form.sub_specialty),
          qualifications: orNull(form.qualifications),
          experience_years: form.experience_years === "" ? null : Number(form.experience_years),
          bio: orNull(form.bio),
          languages,
          expertise: form.expertise.split(",").map((x) => x.trim()).filter(Boolean),
          conditions,
          procedures,
          pmdc_number: orNull(form.pmdc_number),
          pmdc_registration_type: orNull(form.pmdc_registration_type),
          registration_valid_until: form.registration_valid_until || null,
        },
      });
      setProfile(saved);
      const next = formOf(saved);
      setForm(next);
      setSavedSnapshot(JSON.stringify([next, saved.languages, saved.conditions, saved.procedures]));
      setConditions(saved.conditions);
      setProcedures(saved.procedures);
      reloadProfile();
      const more = saved.missing_fields.length
        ? ` Still needed before you can send it for verification: ${listOf(saved.missing_fields)}.`
        : "";
      setMessage({ tone: "success", text: `Profile saved.${more}` });
      if (canSubmit(saved)) setSending(true);
    } catch (err) {
      setMessage({ tone: "error", text: messageOf(err) });
    } finally {
      setSaving(false);
    }
  }

  const specialtyNames = ref?.specialties.map((s) => s.name) ?? [];
  const needsUpdate = profile.specialty && ref && !specialtyNames.includes(profile.specialty);

  return (
    <div className="space-y-6">
      {welcome && profile.missing_fields.length > 0 && (
        <Alert tone="info">
          Welcome to Hamara Doctor! Fill in your profile, upload a verification document, add where you consult (Clinics &amp; fees)
          and set your hours, then send your profile for verification.
        </Alert>
      )}
      <VerificationBanner profile={profile} onChange={setProfile} onProfilePage />
      <Card as="section">
        <h2 className="mb-3 text-h3">Photo</h2>
        <PhotoUpload
          name={form.full_name}
          uploadPath="/doctors/me/photo"
          src={profile.profile_image_url}
          hasPhoto={Boolean(profile.profile_image_url)}
          onChanged={async () => setProfile(await api<DoctorProfile>("/doctors/me"))}
        />
        <p className="mt-2 text-xs text-slate-500">Shown to patients on your public page and in search results.</p>
      </Card>
      <Card as="section">
        <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
          <h2 className="text-h3 sm:col-span-2">Professional details</h2>
          <Field label="Title" htmlFor="title">
            <Select id="title" value={form.title} onChange={set("title")}>
              <option value="">—</option>
              {(ref?.titles ?? []).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <Field label="Full name" htmlFor="full_name" required hint={locked.has("full_name") ? lockedHint : 'As patients should see it, e.g. "Ayesha Khan".'}>
            <Input id="full_name" required maxLength={255} value={form.full_name} onChange={set("full_name")} readOnly={locked.has("full_name")}
              className={locked.has("full_name") ? "bg-surface-tint text-slate-600" : undefined} />
          </Field>
          <Field label="Gender" htmlFor="gender" hint="Patients can look for a female or male doctor.">
            <Select id="gender" value={form.gender} onChange={set("gender")}>
              <option value="">Prefer not to say</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </Select>
          </Field>
          <Field label="Specialty" htmlFor="specialty" required>
            <Select id="specialty" value={specialtyNames.includes(form.specialty) ? form.specialty : ""} onChange={set("specialty")}>
              <option value="">Choose your specialty</option>
              {specialtyNames.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </Select>
          </Field>
          {needsUpdate && (
            <div className="sm:col-span-2">
              <Alert tone="warning">Your specialty &ldquo;{profile.specialty}&rdquo; isn&apos;t on Hamara Doctor&apos;s list. Please choose the closest one above.</Alert>
            </div>
          )}
          <Field label="Sub-specialty" htmlFor="sub_specialty" hint="Optional, e.g. Interventional cardiology">
            <Input id="sub_specialty" maxLength={255} value={form.sub_specialty} onChange={set("sub_specialty")} />
          </Field>
          <Field label="Qualifications" htmlFor="qualifications">
            <Input id="qualifications" maxLength={255} placeholder="MBBS, FCPS" value={form.qualifications} onChange={set("qualifications")} />
          </Field>
          <Field label="Experience (years)" htmlFor="experience_years">
            <Input id="experience_years" type="number" min={0} max={100} value={form.experience_years} onChange={set("experience_years")} />
          </Field>
          <Field label="Areas of expertise" htmlFor="expertise" hint="Separate with commas, e.g. Laser treatments, Acne scars">
            <Input id="expertise" maxLength={600} value={form.expertise} onChange={set("expertise")} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Languages you speak" htmlFor="languages">
              <MultiPicker id="languages" options={(ref?.languages ?? []).map((l) => ({ value: l, label: l }))} value={languages} onChange={setLanguages} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Conditions you treat" htmlFor="conditions" hint="Patients searching for these conditions find you.">
              <MultiPicker id="conditions" max={30} placeholder="Search conditions, e.g. diabetes"
                options={(ref?.conditions ?? []).map((c) => ({ value: c.slug, label: c.name }))} value={conditions} onChange={setConditions} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Treatments and procedures you offer" htmlFor="procedures">
              <MultiPicker id="procedures" max={30} placeholder="Search treatments, e.g. root canal"
                options={(ref?.treatments ?? []).map((t) => ({ value: t.slug, label: t.name }))} value={procedures} onChange={setProcedures} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="About you" htmlFor="bio" hint={`${form.bio.length}/2000`}>
              <Textarea id="bio" rows={5} maxLength={2000} value={form.bio} onChange={set("bio")} />
            </Field>
          </div>

          <h2 className="border-t border-line pt-5 text-h3 sm:col-span-2">PMDC registration</h2>
          <Field label="PMDC registration number" htmlFor="pmdc_number"
            hint={locked.has("pmdc_number") ? lockedHint : "Hamara Doctor checks it on the PMDC register. Printed on your prescriptions."}>
            <Input id="pmdc_number" maxLength={30} pattern="[A-Za-z0-9/\- ]*" placeholder="e.g. 12345-P" value={form.pmdc_number}
              onChange={set("pmdc_number")} readOnly={locked.has("pmdc_number")} className={locked.has("pmdc_number") ? "bg-surface-tint text-slate-600" : undefined} />
          </Field>
          <Field label="Registration type" htmlFor="pmdc_registration_type">
            <Select id="pmdc_registration_type" value={form.pmdc_registration_type} onChange={set("pmdc_registration_type")}>
              <option value="">Choose…</option>
              {(ref?.registration_types ?? []).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <Field label="Valid until" htmlFor="registration_valid_until" hint="We remind you before it ends; patients can't book you after it.">
            <Input id="registration_valid_until" type="date" value={form.registration_valid_until} onChange={set("registration_valid_until")} />
          </Field>

          <div className="space-y-4 sm:col-span-2">
            {message && <Alert tone={message.tone}>{message.text}</Alert>}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" loading={saving} icon={<Save aria-hidden />}>
                {saving ? "Saving…" : "Save profile"}
              </Button>
              <ButtonLink href={`/doctors/${profile.id}`} variant="secondary" icon={<ExternalLink aria-hidden />}>
                View public page
              </ButtonLink>
              <ButtonLink href="/doctor/practices" variant="ghost" trailingIcon={<ArrowRight aria-hidden />}>
                Clinics &amp; fees
              </ButtonLink>
            </div>
          </div>
        </form>
      </Card>
      <Documents
        profile={profile}
        onChanged={async (uploaded) => {
          const fresh = await api<DoctorProfile>("/doctors/me");
          setProfile(fresh);
          if (uploaded && canSubmit(fresh)) setSending(true);
        }}
      />
      {sending && <SubmitForReview profile={profile} onChange={setProfile} onClose={() => setSending(false)} />}
    </div>
  );
}

function DoctorProfilePage() {
  const welcome = useSearchParams().get("welcome") === "1";
  const [state, setState] = useState<{ profile?: DoctorProfile; error?: string } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api<DoctorProfile>("/doctors/me")
      .then((profile) => !cancelled && setState({ profile }))
      .catch((e) => !cancelled && setState({ error: messageOf(e) }));
    return () => {
      cancelled = true;
    };
  }, [version]);

  return (
    <Container size="narrow" className="py-8 lg:py-10">
      <PageHeader eyebrow="Doctor dashboard" title="My profile" subtitle="Your public profile helps patients choose you." />
      <div className="mt-6">
        {!state && (
          <div className="space-y-6" role="status" aria-label="Loading profile">
            <Card>
              <Skeleton className="h-5 w-24" />
              <div className="mt-4 flex items-center gap-4">
                <Skeleton className="size-20 rounded-full" />
                <Skeleton className="h-11 w-32" />
              </div>
            </Card>
            <Card>
              <Skeleton className="h-5 w-48" />
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="space-y-1.5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-11 w-full" />
                  </div>
                ))}
              </div>
              <SkeletonText lines={3} className="mt-5" />
            </Card>
          </div>
        )}
        {state?.error && (
          <ErrorState
            message={state.error}
            onRetry={() => {
              setState(null);
              setVersion((v) => v + 1);
            }}
          />
        )}
        {state?.profile && <ProfileForm profile={state.profile} welcome={welcome} />}
      </div>
      {state?.profile && (
        <div className="mt-6">
          <SignOutEverywhere />
        </div>
      )}
    </Container>
  );
}

export default function Page() {
  return (
    <RequireRole role="doctor">
      <Suspense fallback={<PageLoading />}>
        <DoctorProfilePage />
      </Suspense>
    </RequireRole>
  );
}
