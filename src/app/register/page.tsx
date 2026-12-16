"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Stethoscope, UserRound } from "lucide-react";
import { Suspense, useState } from "react";
import type { FormEvent } from "react";

import { AuthCard } from "@/components/auth-card";
import { Alert, Button, Field, Input, PageLoading, PasswordInput } from "@/components/ui";
import { messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatCountdown, useRetryCooldown } from "@/lib/use-retry-cooldown";
import type { Role } from "@/lib/types";

const roles: { value: Role; label: string; icon: typeof UserRound }[] = [
  { value: "patient", label: "I'm a patient", icon: UserRound },
  { value: "doctor", label: "I'm a doctor", icon: Stethoscope },
];

/**
 * Registrations vary — medical and dental, provisional, older series — so the shape is not
 * enforced here or on the server. Upper case only, which is how the PMDC register prints
 * them; an admin checks the number against that register before the profile is verified.
 */
function cleanPmdc(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9/\- ]/g, "").slice(0, 30);
}

function RegisterForm() {
  const { register } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [role, setRole] = useState<Role>(params.get("role") === "doctor" ? "doctor" : "patient");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pmdc, setPmdc] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const cooldown = useRetryCooldown(() => setError(null));

  const isDoctor = role === "doctor";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    if (!email.trim()) {
      setError("Enter your email address. We send your confirmation code there.");
      return;
    }
    if (isDoctor && pmdc.trim().length < 3) {
      setError("Enter your PMDC registration number.");
      return;
    }
    if (!fullName.trim()) {
      setError("Enter your full name.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await register(
        { email: email.trim(), phone: phone.trim() || undefined },
        password,
        role,
        isDoctor ? pmdc.trim() : undefined,
        fullName.trim(),
      );
      // First the emailed code; then the profile, which needs finishing before booking
      // (patients) and before being found (doctors).
      const profile = isDoctor ? "/doctor/profile?welcome=1" : "/patient/profile?welcome=1";
      router.replace(`/verify?next=${encodeURIComponent(profile)}`);
    } catch (err) {
      setError(messageOf(err));
      cooldown.noteError(err);
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Create your account"
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-brand-700 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-3.5">
        {/* Two tabs with a thumb that slides between them, rather than two radio cards: it
            says "one of two" in a third of the height, which keeps the form off the scroll. */}
        <div role="radiogroup" aria-label="I am registering as" className="relative grid grid-cols-2 gap-1 rounded-card-sm bg-slate-100 p-1">
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-[inherit] bg-surface shadow-sm transition-transform duration-300 ease-out motion-reduce:transition-none"
            style={{ transform: isDoctor ? "translateX(calc(100% + 0.25rem))" : "translateX(0)" }}
          />
          {roles.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={role === value}
              onClick={() => setRole(value)}
              className={`relative z-10 flex items-center justify-center gap-2 rounded-[inherit] px-3 py-2.5 text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none ${
                role === value ? "text-brand-700" : "text-slate-600 hover:text-ink"
              }`}
            >
              <Icon className="size-4.5 shrink-0" aria-hidden />
              {label}
            </button>
          ))}
        </div>

        {/* The registration number sits beside the name for doctors rather than on a row of
            its own: it is part of who they are, and it keeps the form off the scroll. */}
        <div className={`grid gap-3.5 ${isDoctor ? "sm:grid-cols-2" : "sm:grid-cols-1"}`}>
          <Field label="Full name" htmlFor="fullName" required>
            <Input
              id="fullName"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={isDoctor ? "Dr Adnan Hashmi" : "Ayesha Khan"}
            />
          </Field>
          {/* Opens and closes on its own row rather than appearing all at once: 0fr → 1fr is the
              one way to animate to a height the content decides. */}
          <div
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
              isDoctor ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="overflow-hidden">
              <Field
                label="PMDC number"
                htmlFor="pmdc"
                required
                hint="We check it before you go live."
              >
                <Input
                  id="pmdc"
                  value={pmdc}
                  onChange={(e) => setPmdc(cleanPmdc(e.target.value))}
                  placeholder="949515-01-M"
                  autoComplete="off"
                  spellCheck={false}
                  // Off the tab order and out of the a11y tree while collapsed, so patients
                  // never land on a field they cannot see.
                  tabIndex={isDoctor ? undefined : -1}
                  aria-hidden={!isDoctor}
                  required={isDoctor}
                />
              </Field>
            </div>
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Email" htmlFor="email" required hint="We'll send a code here.">
            <Input id="email" type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Mobile number" htmlFor="phone" optional>
            <Input id="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="0300 1234567" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
        </div>


        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Password" htmlFor="password" hint="At least 8 characters.">
            <PasswordInput id="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Confirm password" htmlFor="confirm">
            <PasswordInput id="confirm" autoComplete="new-password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
        </div>

        {error && <Alert tone={cooldown.secondsLeft ? "warning" : "error"}>{error}</Alert>}
        <Button type="submit" className="w-full" size="lg" loading={submitting} disabled={cooldown.secondsLeft > 0}>
          {cooldown.secondsLeft
            ? `Try again in ${formatCountdown(cooldown.secondsLeft)}`
            : submitting
              ? "Creating account…"
              : `Create ${role} account`}
        </Button>
      </form>
    </AuthCard>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <RegisterForm />
    </Suspense>
  );
}
