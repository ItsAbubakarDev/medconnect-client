"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import type { ReactNode } from "react";

import { useAuth } from "@/lib/auth";
import { useIsClient } from "@/lib/use-is-client";

import { isActive, linksFor } from "./nav-links";
import type { NavItem } from "./nav-links";
import { Drawer, cx, focusRing } from "./ui";

/*
 * The signed-in area's frame: a sidebar on laptops and desktops, a bottom tab bar on phones
 * and tablets. Pages keep their own Container and RequireRole; this only adds navigation.
 */

function Sidebar({ links, activePath, root }: { links: NavItem[]; activePath: string | null; root: string }) {
  return (
    <nav aria-label="Dashboard" className="sticky top-[calc(var(--header-h)+1.5rem)] space-y-1">
      {links.map((l) => {
        const active = isActive(l.href, activePath, root);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "flex min-h-11 items-center gap-3 rounded-field px-3 text-sm font-semibold transition-colors duration-150 [&_svg]:size-5",
              active ? "bg-brand-50 text-brand-800 shadow-[inset_3px_0_0_0_var(--color-brand-600)]" : "text-slate-700 hover:bg-slate-100 hover:text-ink",
              focusRing,
            )}
          >
            <span className={active ? "text-brand-700" : "text-slate-500"}>{l.icon}</span>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

function BottomNav({ links, activePath, root }: { links: NavItem[]; activePath: string | null; root: string }) {
  const [more, setMore] = useState(false);
  const shown = links.length > 5 ? links.slice(0, 4) : links;
  const rest = links.length > 5 ? links.slice(4) : [];
  const item = (l: NavItem, active: boolean, onClick?: () => void) => (
    <Link
      key={l.href}
      href={l.href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-field px-1 py-1.5 text-[0.6875rem] font-semibold leading-tight [&_svg]:size-5",
        active ? "text-brand-700" : "text-slate-500 hover:text-ink",
        focusRing,
      )}
    >
      {l.icon}
      <span className="max-w-full truncate">{l.label}</span>
    </Link>
  );
  return (
    <>
      <nav
        aria-label="Dashboard"
        className="fixed inset-x-0 bottom-0 z-(--z-fixed) flex h-[calc(var(--bottom-nav-h)+var(--safe-bottom))] items-stretch border-t border-line bg-white/95 px-1 pb-(--safe-bottom) backdrop-blur lg:hidden"
      >
        {shown.map((l) => item(l, isActive(l.href, activePath, root)))}
        {rest.length > 0 && (
          <button
            type="button"
            onClick={() => setMore(true)}
            aria-haspopup="dialog"
            className={cx(
              "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-field px-1 py-1.5 text-[0.6875rem] font-semibold leading-tight [&_svg]:size-5",
              rest.some((l) => isActive(l.href, activePath, root)) ? "text-brand-700" : "text-slate-500 hover:text-ink",
              focusRing,
            )}
          >
            <MoreHorizontal aria-hidden />
            More
          </button>
        )}
      </nav>
      {more && (
        <Drawer title="More" onClose={() => setMore(false)} side="bottom">
          <ul className="space-y-1">
            {rest.map((l) => {
              const active = isActive(l.href, activePath, root);
              return (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    onClick={() => setMore(false)}
                    aria-current={active ? "page" : undefined}
                    className={cx(
                      "flex min-h-12 items-center gap-3 rounded-field px-3 text-base font-semibold [&_svg]:size-5",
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
        </Drawer>
      )}
    </>
  );
}

function ActiveSidebar(props: { links: NavItem[]; root: string }) {
  return <Sidebar {...props} activePath={usePathname()} />;
}
function ActiveBottomNav(props: { links: NavItem[]; root: string }) {
  return <BottomNav {...props} activePath={usePathname()} />;
}

export function DashboardShell({ area, children }: { area: "patient" | "doctor"; children: ReactNode }) {
  const { session } = useAuth();
  const isClient = useIsClient();
  const show = !!session && (area === "doctor" ? session.role === "doctor" : session.role === "patient");
  const links = show ? linksFor(session) : [];
  const root = area === "doctor" ? "/doctor" : "/patient";

  // Floating layers (assistant button, call dock, toast) move up above the bottom tab bar.
  useEffect(() => {
    if (!show) return;
    document.documentElement.classList.add("has-bottom-nav");
    return () => document.documentElement.classList.remove("has-bottom-nav");
  }, [show]);

  if (!show) return <>{children}</>;

  // usePathname() is only read after mount (see navbar.tsx for why).
  const sidebar = isClient ? (
    <Suspense fallback={<Sidebar links={links} activePath={null} root={root} />}>
      <ActiveSidebar links={links} root={root} />
    </Suspense>
  ) : (
    <Sidebar links={links} activePath={null} root={root} />
  );
  const bottom = isClient ? (
    <Suspense fallback={<BottomNav links={links} activePath={null} root={root} />}>
      <ActiveBottomNav links={links} root={root} />
    </Suspense>
  ) : (
    <BottomNav links={links} activePath={null} root={root} />
  );

  return (
    <div className="pb-[calc(var(--bottom-nav-h)+var(--safe-bottom))] lg:mx-auto lg:grid lg:max-w-[96rem] lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-4 lg:px-6 lg:pb-0">
      <aside className="hidden border-r border-line py-8 pr-4 lg:block">{sidebar}</aside>
      <div className="min-w-0">{children}</div>
      {bottom}
    </div>
  );
}
