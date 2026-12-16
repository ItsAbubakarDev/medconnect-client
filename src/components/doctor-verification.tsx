"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Alert, Button, ButtonLink, Card, Illustration, Stepper } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { DoctorProfile } from "@/lib/types";

const FIELD_LABELS: Record<string, string> = {
  full_name: "your full name",
  specialty: "your specialty",
  qualifications: "your qualifications",
  pmdc_number: "your PMDC registration number",
  city: "your city (or offer online consultations)",
};

function listOf(fields: string[]): string {
  const names = fields.map((f) => FIELD_LABELS[f] ?? f.replace(/_/g, " "));
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const STEPS = ["Draft", "Submitted", "Verified"];

/**
 * Where the doctor's profile stands with Hamara Doctor's check: patients can find and book a
 * doctor only once an admin has verified their PMDC registration. Shows what to do next —
 * complete the profile, submit it, wait, fix and resubmit — and nothing once verified.
 */
export function VerificationBanner({ profile, onChange }: { profile: DoctorProfile; onChange: (p: DoctorProfile) => void }) {
  const [confirming, setConfirming] = useState(false);
  const status = profile.verification_status;
  if (status === "verified") return null;
  const complete = profile.missing_fields.length === 0;

  const submit = (
    <Button size="sm" icon={<ShieldCheck aria-hidden />} onClick={() => setConfirming(true)}>
      {status === "rejected" ? "Submit again" : "Submit for review"}
    </Button>
  );
  const editLink = (
    <Link href="/doctor/profile" className="font-semibold underline">
      Edit profile
    </Link>
  );
  const editButton = (
    <ButtonLink href="/doctor/profile" variant="secondary" size="sm">
      Edit profile
    </ButtonLink>
  );

  // Draft (complete or not, or sent back) → Submitted (under review) → Verified.
  const step = status === "pending" ? 1 : 0;

  let body;
  let actions = null;
  if (status === "suspended") {
    body = (
      <Alert tone="error" title="Your profile is suspended.">
        {profile.verification_note && <p>Reason: {profile.verification_note}</p>}
        <p className="mt-1">Patients can&apos;t find or book you. Contact Hamara Doctor support to resolve this.</p>
      </Alert>
    );
  } else if (status === "pending") {
    body = (
      <Alert tone="info" title="Your profile is under review.">
        <p>
          Hamara Doctor is checking your PMDC registration
          {profile.verification_submitted_at ? ` (submitted ${formatDate(profile.verification_submitted_at.slice(0, 10))})` : ""}.
          Patients can find and book you once it&apos;s verified — you&apos;ll get a notification.
        </p>
      </Alert>
    );
  } else if (status === "rejected") {
    body = (
      <Alert tone="error" title="Your profile wasn't verified.">
        {profile.verification_note && <p>Reason: {profile.verification_note}</p>}
        <p className="mt-1">
          {complete ? "Fix what's needed in your profile, then submit it again. " : `Add ${listOf(profile.missing_fields)}, then submit it again. `}
          {editLink}
        </p>
      </Alert>
    );
    actions = (
      <>
        {complete && submit}
        {editButton}
      </>
    );
  } else if (!complete) {
    body = (
      <Alert tone="warning" title="Patients can't find you yet.">
        <p>
          Add {listOf(profile.missing_fields)}, then submit your profile for review. {editLink}
        </p>
      </Alert>
    );
    actions = editButton;
  } else {
    body = (
      <Alert tone="info" title="Your profile is ready to submit.">
        <p>Hamara Doctor checks your PMDC registration before patients can find and book you.</p>
      </Alert>
    );
    actions = (
      <>
        {submit}
        {editButton}
      </>
    );
  }

  return (
    <Card as="section" className="mt-6">
      <div className="flex gap-6">
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-h4 text-ink">Profile verification</h2>
            {status !== "suspended" && <Stepper steps={STEPS} current={step} className="w-full sm:w-auto sm:min-w-72" />}
          </div>
          {body}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
        <Illustration name="shield" className="hidden h-28 shrink-0 self-center md:block" />
      </div>
      {confirming && (
        <ConfirmDialog
          title="Submit your profile for review?"
          confirmLabel="Submit for review"
          busyLabel="Submitting…"
          onConfirm={async () => {
            onChange(await api<DoctorProfile>("/doctors/me/verification", { method: "POST" }));
            setConfirming(false);
          }}
          onClose={() => setConfirming(false)}
        >
          <p>
            Hamara Doctor checks your name and PMDC registration number ({profile.pmdc_number}) on the PMDC register. Until
            then, patients can&apos;t find or book you.
          </p>
          <p>Once verified, your name and PMDC number can only be changed by contacting Hamara Doctor support.</p>
        </ConfirmDialog>
      )}
    </Card>
  );
}
