"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Stethoscope, UserRound } from "lucide-react";
import { Suspense, useState } from "react";
import type { FormEvent } from "react";

import { AuthCard } from "@/components/auth-card";
import { Alert, Button, Field, Input, PageLoading, PasswordInput, SelectableCard } from "@/components/ui";
import { messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatCountdown, useRetryCooldown } from "@/lib/use-retry-cooldown";
import type { Role } from "@/lib/types";

const roles: { value: Role; title: string; text: string; icon: typeof UserRound }[] = [
  { value: "patient", title: "I'm a patient", text: "Find doctors and book consultations", icon: UserRound },
  { value: "doctor", title: "I'm a doctor", text: "See patients — and book care for yourself too", icon: Stethoscope },
];

function RegisterForm() {
  const { register } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [role, setRole] = useState<Role>(params.get("role") === "doctor" ? "doctor" : "patient");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const cooldown = useRetryCooldown(() => setError(null));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    if (!email.trim() && !phone.trim()) {
      setError("Enter an email address or a mobile number (or both).");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await register({ email: email.trim() || undefined, phone: phone.trim() || undefined }, password, role);
      // A name is required before booking (patients) and before being found (doctors).
      router.replace(role === "doctor" ? "/doctor/profile?welcome=1" : "/patient/profile?welcome=1");
    } catch (err) {
      setError(messageOf(err));
      cooldown.noteError(err);
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Create your account"
      subtitle="Sign up as a patient or as a doctor."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-brand-700 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink">I am registering as</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {roles.map(({ value, title, text, icon: Icon }) => (
              <SelectableCard
                key={value}
                selected={role === value}
                input={<input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} />}
              >
                <span className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-card-sm bg-brand-50 text-brand-700">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink">{title}</span>
                    <span className="mt-0.5 block text-sm text-slate-600">{text}</span>
                  </span>
                </span>
              </SelectableCard>
            ))}
          </div>
        </fieldset>
        <p className="text-sm text-slate-600">Sign up with your email, your mobile number, or both. You can sign in with either.</p>
        <Field label="Email" htmlFor="email" hint="Optional if you give a mobile number.">
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Mobile number" htmlFor="phone" hint="Optional if you give an email. e.g. 0300 1234567">
          <Input id="phone" type="tel" autoComplete="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label="Password" htmlFor="password" hint="At least 8 characters.">
          <PasswordInput id="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Confirm password" htmlFor="confirm">
          <PasswordInput id="confirm" autoComplete="new-password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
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
