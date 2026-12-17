"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, LogOut, Menu, Stethoscope, UserCog, UserRound } from "lucide-react";
import { Suspense, useEffect, useState } from "react";

import { useAuth } from "@/lib/auth";
import type { Session } from "@/lib/auth";
import { useCall } from "@/lib/call";
import { useHasUnsavedChanges } from "@/lib/leave-guard";
import { useIsClient } from "@/lib/use-is-client";

import { ConfirmDialog } from "./confirm-dialog";
import { Logo } from "./logo";
import { PUBLIC_LINKS, isActive, linksFor, topLinksFor } from "./nav-links";
import type { NavItem } from "./nav-links";
import { NotificationBell } from "./notifications";
import { Button, ButtonLink, Container, Drawer, IconButton, cx, focusRing } from "./ui";

/** Patient / Doctor (and "Assistant for Dr X") for an account with more than one side. */
function ViewSwitch({ onSwitched, className = "" }: { onSwitched: () => void; className?: string }) {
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
    <label className={cx("relative flex items-center text-sm text-slate-600", className)}>
      <span className="sr-only">View</span>
      <select
        aria-label="Switch view"
        value={current}
        onChange={(e) => {
          options.find((o) => o.key === e.target.value)?.go();
          onSwitched();
        }}
        className={cx("min-h-10 max-w-[13rem] appearance-none rounded-field border border-line-strong bg-surface py-1.5 pl-3 pr-8 text-sm font-semibold text-ink hover:border-slate-400", focusRing)}
      >
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 size-4 text-slate-500" aria-hidden />
    </label>
  );
}

const SIDES = {
  patient: { label: "Patient", tone: "bg-brand-100 text-brand-800", icon: UserRound },
  doctor: { label: "Doctor", tone: "bg-brand-900 text-white", icon: Stethoscope },
  assistant: { label: "Assistant", tone: "bg-accent-100 text-accent-800", icon: UserCog },
};

/** Which side of the app this is, beside the logo on every page and screen size. */
function SideBadge({ session }: { session: Session }) {
  const { label, tone, icon: Icon } = SIDES[session.view];
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1 rounded-pill px-2 py-1 text-xs font-bold sm:px-2.5", tone)}>
      {/* On the narrowest phones there's only room for the icon. */}
      <Icon className="size-3.5 min-[375px]:hidden sm:block" aria-hidden />
      <span className="sr-only">You are using the site as: </span>
      <span className="max-[374px]:sr-only">{label}</span>
    </span>
  );
}

/** What else logging out ends: a video call in progress, unsaved changes on the page. */
export function LogoutNote() {
  const { call } = useCall();
  const unsaved = useHasUnsavedChanges()();
  return (
    <>
      {call && <p className="font-semibold text-danger-700">This also ends your video consultation.</p>}
      {unsaved && <p className="font-semibold text-danger-700">Changes you haven&apos;t saved on this page will be lost.</p>}
      <p>You&apos;ll need your email or mobile number and your password to log in again.</p>
    </>
  );
}

function TopLinks({ links, activePath }: { links: NavItem[]; activePath: string | null }) {
  // An account with two sides also has the Patient / Doctor switch up here, which leaves no
  // room for a fourth link on the smallest laptops.
  const crowded = (useAuth().session?.roles.length ?? 0) > 1;
  return links.map((l, i) => {
    const active = isActive(l.href, activePath, l.href);
    return (
      <Link
        key={l.href}
        href={l.href}
        aria-current={active ? "page" : undefined}
        className={cx(
          crowded && i > 2 && "max-[1099px]:hidden",
          "inline-flex min-h-10 items-center whitespace-nowrap rounded-field px-3 text-sm font-semibold transition-colors duration-150",
          active ? "bg-brand-50 text-brand-800" : "text-slate-700 hover:bg-slate-100 hover:text-ink",
          focusRing,
        )}
      >
        {l.label}
      </Link>
    );
  });
}

function DrawerLinks({ links, activePath, onNavigate }: { links: NavItem[]; activePath: string | null; onNavigate: () => void }) {
  return (
    <ul className="space-y-1">
      {links.map((l) => {
        const active = isActive(l.href, activePath, l.href);
        return (
          <li key={l.href}>
            <Link
              href={l.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cx(
                "flex min-h-12 items-center gap-3 rounded-field px-3 text-base font-semibold transition-colors duration-150 [&_svg]:size-5",
                active ? "bg-brand-50 text-brand-800" : "text-ink hover:bg-slate-100",
                focusRing,
              )}
            >
              <span className={active ? "text-brand-700" : "text-slate-500"}>{l.icon}</span>
              {l.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ActiveTopLinks(props: { links: NavItem[] }) {
  return <TopLinks {...props} activePath={usePathname()} />;
}
function ActiveDrawerLinks(props: { links: NavItem[]; onNavigate: () => void }) {
  return <DrawerLinks {...props} activePath={usePathname()} />;
}

export function Navbar() {
  const { status, session, displayName, logout } = useAuth();
  const router = useRouter();
  const isClient = useIsClient();
  const [open, setOpen] = useState(false);
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const roleLinks = linksFor(session);
  // The full role menu lives in the dashboard sidebar and in the phone drawer.
  const topLinks = topLinksFor(session);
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
  const top = isClient ? (
    <Suspense fallback={<TopLinks links={topLinks} activePath={null} />}>
      <ActiveTopLinks links={topLinks} />
    </Suspense>
  ) : (
    <TopLinks links={topLinks} activePath={null} />
  );

  const accountArea =
    status === "loading" ? (
      <div className="skeleton h-10 w-28" aria-hidden />
    ) : session ? (
      <div className="flex items-center gap-2">
        <ViewSwitch onSwitched={close} />
        <ButtonLink href="/account" variant="ghost" size="sm" icon={<UserRound aria-hidden />} className="max-w-[12rem]" aria-label="My account">
          <span className="hidden truncate xl:inline">{displayName ?? (session.role === "doctor" ? "Doctor" : "Patient")}</span>
        </ButtonLink>
        <Button variant="secondary" size="sm" onClick={() => setConfirmingLogout(true)} icon={<LogOut aria-hidden />}>
          Log out
        </Button>
      </div>
    ) : (
      <div className="flex items-center gap-2">
        <ButtonLink href="/login" variant="ghost" size="sm">
          Log in
        </ButtonLink>
        <ButtonLink href="/register" size="sm">
          Sign up
        </ButtonLink>
      </div>
    );

  return (
    <header
      className={cx(
        "sticky top-0 z-(--z-sticky) border-b bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85 transition-shadow duration-200",
        scrolled ? "border-transparent shadow-header" : "border-line",
      )}
    >
      <Container className="flex h-(--header-h) items-center gap-1.5 min-[375px]:gap-3">
        <Logo />
        {session && <SideBadge session={session} />}
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 lg:flex">
          {top}
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {/* Outside the drawer, so the unread count is always in view. */}
          {session && <NotificationBell />}
          <div className="hidden lg:block">{accountArea}</div>
          <IconButton label={open ? "Close menu" : "Open menu"} variant="secondary" className="lg:hidden" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <Menu aria-hidden />
          </IconButton>
        </div>
      </Container>

      {open && (
        <Drawer title="Menu" onClose={close} side="right" widthClassName="sm:max-w-sm">
          <div className="space-y-6">
            {session && (
              <section>
                <p className="text-eyebrow mb-2 px-3 text-slate-500">{session.view === "assistant" ? "Assistant" : session.role === "doctor" ? "Doctor" : "Patient"} area</p>
                <Suspense fallback={<DrawerLinks links={roleLinks} activePath={null} onNavigate={close} />}>
                  <ActiveDrawerLinks links={roleLinks} onNavigate={close} />
                </Suspense>
              </section>
            )}
            <section>
              {session && <p className="text-eyebrow mb-2 px-3 text-slate-500">Explore</p>}
              <Suspense fallback={<DrawerLinks links={PUBLIC_LINKS} activePath={null} onNavigate={close} />}>
                <ActiveDrawerLinks links={PUBLIC_LINKS} onNavigate={close} />
              </Suspense>
            </section>
            <section className="border-t border-line pt-5">
              {session ? (
                <div className="space-y-3">
                  <ViewSwitch onSwitched={close} className="w-full [&>select]:w-full [&>select]:max-w-none" />
                  <ButtonLink href="/account" variant="secondary" className="w-full" icon={<UserRound aria-hidden />} onClick={close}>
                    <span className="truncate">{displayName ?? "My account"}</span>
                  </ButtonLink>
                  <Button variant="danger" className="w-full" onClick={() => setConfirmingLogout(true)} icon={<LogOut aria-hidden />}>
                    Log out
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <ButtonLink href="/login" variant="secondary" onClick={close}>
                    Log in
                  </ButtonLink>
                  <ButtonLink href="/register" onClick={close}>
                    Sign up
                  </ButtonLink>
                </div>
              )}
            </section>
          </div>
        </Drawer>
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
