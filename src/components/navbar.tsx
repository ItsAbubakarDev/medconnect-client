"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useState } from "react";

import { useAuth } from "@/lib/auth";
import type { Session } from "@/lib/auth";
import { useCall } from "@/lib/call";
import { useHasUnsavedChanges } from "@/lib/leave-guard";
import { useIsClient } from "@/lib/use-is-client";

import { ConfirmDialog } from "./confirm-dialog";
import { Logo } from "./logo";
import { NotificationBell } from "./notifications";
import { Button, ButtonLink, Container } from "./ui";

const linksByRole = {
  anonymous: [
    { href: "/doctors", label: "Find doctors" },
    { href: "/hospitals", label: "Hospitals" },
  ],
  patient: [
    { href: "/doctors", label: "Find doctors" },
    { href: "/patient", label: "My appointments" },
    { href: "/patient/history", label: "Health record" },
    { href: "/patient/prescriptions", label: "Prescriptions" },
    { href: "/patient/family", label: "Family" },
    { href: "/patient/profile", label: "Profile" },
  ],
  doctor: [
    { href: "/doctor", label: "Dashboard" },
    { href: "/doctor/practices", label: "Clinics & fees" },
    { href: "/doctor/availability", label: "Availability" },
    { href: "/doctor/payments", label: "Payments" },
    { href: "/doctor/reviews", label: "Reviews" },
    { href: "/doctor/assistants", label: "Assistants" },
    { href: "/doctor/profile", label: "Profile" },
  ],
};

type NavItem = { href: string; label: string };

function linksFor(session: Session | null): NavItem[] {
  if (!session) return linksByRole.anonymous;
  if (session.view === "assistant") {
    const a = session.assistantFor;
    return [
      { href: "/doctor", label: "Appointments" },
      ...(a?.can_manage_schedule ? [{ href: "/doctor/availability", label: "Availability" }] : []),
      ...(a?.can_manage_payments ? [{ href: "/doctor/payments", label: "Payments" }] : []),
    ];
  }
  return linksByRole[session.role];
}

/** Patient / Doctor (and "Assistant for Dr X") for an account with more than one side. */
function ViewSwitch({ onSwitched }: { onSwitched: () => void }) {
  const { session, account, setView } = useAuth();
  const router = useRouter();
  if (!session) return null;
  const options: { key: string; label: string; go: () => void }[] = [];
  if (session.roles.includes("patient"))
    options.push({ key: "patient", label: "Patient", go: () => { setView("patient"); router.push("/patient"); } });
  if (session.roles.includes("doctor"))
    options.push({ key: "doctor", label: "Doctor", go: () => { setView("doctor"); router.push("/doctor"); } });
  for (const a of account?.assistant_of ?? [])
    options.push({
      key: `assistant:${a.doctor_id}`,
      label: `Assistant · ${a.doctor_name ?? "Doctor"}`,
      go: () => { setView("assistant", a.doctor_id); router.push("/doctor"); },
    });
  if (options.length < 2) return null;
  const current = session.view === "assistant" ? `assistant:${session.assistantFor?.doctor_id}` : session.view;
  return (
    <label className="flex items-center gap-2 text-sm text-slate-600">
      <span className="sr-only md:not-sr-only">View</span>
      <select
        aria-label="Switch view"
        value={current}
        onChange={(e) => {
          options.find((o) => o.key === e.target.value)?.go();
          onSwitched();
        }}
        className="max-w-[12rem] rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm font-medium text-ink"
      >
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** What else logging out ends: a video call in progress, unsaved changes on the page. */
export function LogoutNote() {
  const { call } = useCall();
  const unsaved = useHasUnsavedChanges()();
  return (
    <>
      {call && <p className="font-semibold text-red-700">This also ends your video consultation.</p>}
      {unsaved && <p className="font-semibold text-red-700">Changes you haven&apos;t saved on this page will be lost.</p>}
      <p>You&apos;ll need your email or mobile number and your password to log in again.</p>
    </>
  );
}

function NavLinkList({ links, activePath, onNavigate }: { links: NavItem[]; activePath: string | null; onNavigate: () => void }) {
  return links.map((l) => (
    <Link
      key={l.href}
      href={l.href}
      onClick={onNavigate}
      className={`rounded-md px-3 py-2 text-sm font-medium ${activePath === l.href ? "bg-brand-50 text-brand-800" : "text-slate-700 hover:bg-slate-100"}`}
    >
      {l.label}
    </Link>
  ));
}

function ActiveNavLinks(props: { links: NavItem[]; onNavigate: () => void }) {
  return <NavLinkList {...props} activePath={usePathname()} />;
}

export function Navbar() {
  const { status, session, displayName, logout } = useAuth();
  const router = useRouter();
  const isClient = useIsClient();
  const [open, setOpen] = useState(false);
  const [confirmingLogout, setConfirmingLogout] = useState(false);

  const links = linksFor(session);
  const close = () => setOpen(false);

  async function handleLogout() {
    await logout();
    setConfirmingLogout(false);
    setOpen(false);
    router.push("/");
  }

  // usePathname() is only read after mount, in a freshly mounted subtree. Reading it while
  // hydrating made the navbar suspend under Cache Components, and the auth state arriving
  // during that suspension made React discard the server HTML (React error #418).
  const plainLinks = <NavLinkList links={links} activePath={null} onNavigate={close} />;
  const navLinks = isClient ? (
    <Suspense fallback={plainLinks}>
      <ActiveNavLinks links={links} onNavigate={close} />
    </Suspense>
  ) : (
    plainLinks
  );

  const accountArea =
    status === "loading" ? null : session ? (
      <div className="flex flex-wrap items-center gap-3">
        <ViewSwitch onSwitched={close} />
        <Link href="/account" onClick={close} className="text-sm font-medium text-slate-700 hover:text-brand-700 hover:underline">
          <span className="hidden lg:inline">{displayName ?? (session.role === "doctor" ? "Doctor" : "Patient")} · </span>Account
        </Link>
        <Button variant="secondary" size="sm" onClick={() => setConfirmingLogout(true)}>
          Log out
        </Button>
      </div>
    ) : (
      <div className="flex items-center gap-2">
        <ButtonLink href="/login" variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Log in
        </ButtonLink>
        <ButtonLink href="/register" size="sm" onClick={() => setOpen(false)}>
          Sign up
        </ButtonLink>
      </div>
    );

  return (
    <header className="border-b border-slate-200 bg-white">
      <Container className="flex h-16 items-center justify-between gap-4">
        <Logo />
        <nav className="hidden items-center gap-1 xl:flex">{navLinks}</nav>
        <div className="flex items-center gap-2 md:gap-3">
          {/* Outside the mobile menu, so the unread count is always in view. */}
          {session && <NotificationBell />}
          <div className="hidden xl:block">{accountArea}</div>
          <button
            type="button"
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-ink xl:hidden"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </Container>
      {open && (
        <div className="border-t border-slate-200 xl:hidden">
          <Container className="flex flex-col gap-1 py-3">
            {navLinks}
            <div className="mt-2 border-t border-slate-200 pt-3">{accountArea}</div>
          </Container>
        </div>
      )}
      {confirmingLogout && (
        <ConfirmDialog
          title="Log out?"
          confirmLabel="Log out"
          busyLabel="Logging out…"
          cancelLabel="Stay logged in"
          onConfirm={handleLogout}
          onClose={() => setConfirmingLogout(false)}
        >
          <LogoutNote />
        </ConfirmDialog>
      )}
    </header>
  );
}
