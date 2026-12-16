"use client";

import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import type { FormEvent } from "react";

import { RequireRole } from "@/components/require-role";
import { SignOutEverywhere } from "@/components/sign-out-everywhere";
import { Alert, Button, ButtonLink, Card, Container, ErrorState, Field, Input, PageHeader, PageLoading, Select, Skeleton, SkeletonText } from "@/components/ui";
import { api, messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLeaveGuard } from "@/lib/leave-guard";
import type { PatientProfile } from "@/lib/types";
import { CITIES } from "@/lib/cities";
import { PhotoUpload } from "@/components/photo-upload";

const GENDERS = ["Female", "Male", "Other", "Prefer not to say"];

function ProfileForm({ profile, welcome }: { profile: PatientProfile; welcome: boolean }) {
  const { reloadProfile } = useAuth();
  const [form, setForm] = useState({
    full_name: profile.full_name ?? "",
    gender: profile.gender ?? "",
    date_of_birth: profile.date_of_birth ?? "",
    phone: profile.phone ?? "",
    emergency_contact: profile.emergency_contact ?? "",
    city: profile.city ?? "",
    address: profile.address ?? "",
  });
  const [hasPhoto, setHasPhoto] = useState(Boolean(profile.has_photo));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [hasName, setHasName] = useState(Boolean(profile.full_name));
  const [savedForm, setSavedForm] = useState(form);
  useLeaveGuard(JSON.stringify(form) !== JSON.stringify(savedForm));

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const genderOptions = form.gender && !GENDERS.includes(form.gender) ? [form.gender, ...GENDERS] : GENDERS;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const saved = await api<PatientProfile>("/patients/me", {
        method: "PUT",
        body: {
          full_name: form.full_name,
          gender: form.gender || null,
          date_of_birth: form.date_of_birth || null,
          phone: form.phone.trim() || null,
          emergency_contact: form.emergency_contact.trim() || null,
          city: form.city || null,
          address: form.address.trim() || null,
        },
      });
      const next = { ...form, full_name: saved.full_name ?? "" };
      setForm(next);
      setSavedForm(next);
      setHasName(Boolean(saved.full_name));
      reloadProfile();
      setMessage({ tone: "success", text: "Profile saved." });
    } catch (err) {
      setMessage({ tone: "error", text: messageOf(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {welcome && !hasName && <Alert tone="info">Welcome to Hamara Doctor! Add your name to start booking appointments.</Alert>}
      <Card as="section">
        <h2 className="text-h4 text-ink">Photo</h2>
        <p className="mt-1 text-sm text-slate-600">Seen only by you and your doctors.</p>
        <div className="mt-4">
          <PhotoUpload
            name={form.full_name}
            uploadPath="/patients/me/photo"
            privatePath="/patients/me/photo"
            hasPhoto={hasPhoto}
            onChanged={async () => setHasPhoto(Boolean((await api<PatientProfile>("/patients/me")).has_photo))}
          />
        </div>
      </Card>
      <Card as="section">
        <h2 className="text-h4 text-ink">Your details</h2>
        <form onSubmit={submit} className="mt-4 grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Full name" htmlFor="full_name" required hint="Shown to your doctor. Required to book.">
              <Input id="full_name" required maxLength={255} autoComplete="name" value={form.full_name} onChange={set("full_name")} />
            </Field>
          </div>
          <Field label="Gender" htmlFor="gender">
            <Select id="gender" value={form.gender} onChange={set("gender")}>
              <option value="">Select…</option>
              {genderOptions.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date of birth" htmlFor="date_of_birth">
            <Input id="date_of_birth" type="date" autoComplete="bday" value={form.date_of_birth} onChange={set("date_of_birth")} />
          </Field>
          <Field label="Contact phone" htmlFor="phone" hint="For your doctor. Your sign-in number is on your account page.">
            <Input
              id="phone"
              type="tel"
              maxLength={50}
              autoComplete="tel"
              placeholder="+92 300 1234567"
              value={form.phone}
              onChange={set("phone")}
            />
          </Field>
          <Field label="Emergency contact" htmlFor="emergency_contact">
            <Input
              id="emergency_contact"
              maxLength={255}
              placeholder="Name and phone number"
              value={form.emergency_contact}
              onChange={set("emergency_contact")}
            />
          </Field>
          <Field label="City" htmlFor="city" optional hint="Helps find doctors near you.">
            <Select id="city" value={form.city} onChange={set("city")}>
              <option value="">Select…</option>
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Address" htmlFor="address" optional>
            <Input id="address" maxLength={500} autoComplete="street-address" value={form.address} onChange={set("address")} />
          </Field>
          <div className="space-y-4 sm:col-span-2">
            {message && <Alert tone={message.tone}>{message.text}</Alert>}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" loading={saving}>
                {saving ? "Saving…" : "Save profile"}
              </Button>
              {hasName && (
                <ButtonLink href="/doctors" variant="accent" icon={<Search aria-hidden />}>
                  Find a doctor
                </ButtonLink>
              )}
            </div>
          </div>
        </form>
      </Card>
    </div>
  );
}

/** Placeholder shaped like the two cards while the profile loads. */
function ProfileSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading profile…</span>
      <div className="rounded-card border border-line bg-surface p-5 sm:p-6" aria-hidden>
        <Skeleton className="h-5 w-16" />
        <div className="mt-4 flex items-center gap-4">
          <Skeleton className="size-28 rounded-full" />
          <Skeleton className="h-11 w-36" />
        </div>
      </div>
      <div className="rounded-card border border-line bg-surface p-5 sm:p-6" aria-hidden>
        <Skeleton className="h-5 w-24" />
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={i === 0 ? "sm:col-span-2" : ""}>
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="mt-2 h-11" />
            </div>
          ))}
        </div>
        <SkeletonText lines={1} className="mt-5 w-32" />
      </div>
    </div>
  );
}

function PatientProfilePage() {
  const welcome = useSearchParams().get("welcome") === "1";
  const [state, setState] = useState<{ profile?: PatientProfile; error?: string } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api<PatientProfile>("/patients/me")
      .then((profile) => !cancelled && setState({ profile }))
      .catch((e) => !cancelled && setState({ error: messageOf(e) }));
    return () => {
      cancelled = true;
    };
  }, [version]);

  return (
    <Container size="narrow" className="py-8 lg:py-10">
      <PageHeader title="My profile" subtitle="Keep your details up to date for your doctors." />
      <div className="mt-6">
        {!state && <ProfileSkeleton />}
        {state?.error && (
          <ErrorState
            title="Your profile couldn't be loaded"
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
    <RequireRole role="patient">
      <Suspense fallback={<PageLoading />}>
        <PatientProfilePage />
      </Suspense>
    </RequireRole>
  );
}
