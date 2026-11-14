"use client";

import Link from "next/link";
import { useState } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Alert, Button } from "@/components/ui";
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

/**
 * Where the doctor's profile stands with MedConnect's check: patients can find and book a
 * doctor only once an admin has verified their PMDC registration. Shows what to do next —
 * complete the profile, submit it, wait, fix and resubmit — and nothing once verified.
 */
export function VerificationBanner({ profile, onChange }: { profile: DoctorProfile; onChange: (p: DoctorProfile) => void }) {
  const [confirming, setConfirming] = useState(false);
  const status = profile.verification_status;
  if (status === "verified") return null;
  const complete = profile.missing_fields.length === 0;

  const submit = (
    <Button size="sm" onClick={() => setConfirming(true)}>
      {status === "rejected" ? "Submit again" : "Submit for review"}
    </Button>
  );
  const editLink = (
    <Link href="/doctor/profile" className="font-semibold underline">
      Edit profile
    </Link>
  );

  let body;
  if (status === "suspended") {
    body = (
      <Alert tone="error">
        <p className="font-semibold">Your profile is suspended.</p>
        {profile.verification_note && <p className="mt-1">Reason: {profile.verification_note}</p>}
        <p className="mt-1">Patients can&apos;t find or book you. Contact MedConnect support to resolve this.</p>
      </Alert>
    );
  } else if (status === "pending") {
    body = (
      <Alert tone="info">
        <p className="font-semibold">Your profile is under review.</p>
        <p className="mt-1">
          MedConnect is checking your PMDC registration
          {profile.verification_submitted_at ? ` (submitted ${formatDate(profile.verification_submitted_at.slice(0, 10))})` : ""}.
          Patients can find and book you once it&apos;s verified — you&apos;ll get a notification.
        </p>
      </Alert>
    );
  } else if (status === "rejected") {
    body = (
      <Alert tone="error">
        <p className="font-semibold">Your profile wasn&apos;t verified.</p>
        {profile.verification_note && <p className="mt-1">Reason: {profile.verification_note}</p>}
        <p className="mt-1">
          {complete ? "Fix what's needed in your profile, then submit it again. " : `Add ${listOf(profile.missing_fields)}, then submit it again. `}
          {editLink}
        </p>
        {complete && <div className="mt-3">{submit}</div>}
      </Alert>
    );
  } else if (!complete) {
    body = (
      <Alert tone="warning">
        <p className="font-semibold">Patients can&apos;t find you yet.</p>
        <p className="mt-1">
          Add {listOf(profile.missing_fields)}, then submit your profile for review. {editLink}
        </p>
      </Alert>
    );
  } else {
    body = (
      <Alert tone="info">
        <p className="font-semibold">Your profile is ready to submit.</p>
        <p className="mt-1">
          MedConnect checks your PMDC registration before patients can find and book you.
        </p>
        <div className="mt-3">{submit}</div>
      </Alert>
    );
  }

  return (
    <div className="mt-6">
      {body}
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
            MedConnect checks your name and PMDC registration number ({profile.pmdc_number}) on the PMDC register. Until
            then, patients can&apos;t find or book you.
          </p>
          <p>Once verified, your name and PMDC number can only be changed by contacting MedConnect support.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
