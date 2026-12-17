import {
  Building2,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileHeart,
  LayoutDashboard,
  Search,
  Star,
  Stethoscope,
  UserCog,
  UserRound,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";

import type { Session } from "@/lib/auth";

export type NavItem = { href: string; label: string; icon: ReactNode };

const icon = (I: typeof Search) => <I aria-hidden />;

/** Links everyone sees in the header. */
export const PUBLIC_LINKS: NavItem[] = [
  { href: "/doctors", label: "Find doctors", icon: icon(Search) },
  { href: "/hospitals", label: "Hospitals", icon: icon(Building2) },
  { href: "/specialties", label: "Specialties", icon: icon(Stethoscope) },
];

const linksByRole = {
  patient: [
    { href: "/patient", label: "My appointments", icon: icon(CalendarCheck) },
    { href: "/doctors", label: "Find doctors", icon: icon(Search) },
    { href: "/patient/history", label: "Health record", icon: icon(FileHeart) },
    { href: "/patient/prescriptions", label: "Prescriptions", icon: icon(ClipboardList) },
    { href: "/patient/family", label: "Family", icon: icon(Users) },
    { href: "/patient/profile", label: "Profile", icon: icon(UserRound) },
  ],
  doctor: [
    { href: "/doctor", label: "Dashboard", icon: icon(LayoutDashboard) },
    { href: "/doctor/availability", label: "Availability", icon: icon(CalendarDays) },
    { href: "/doctor/practices", label: "Clinics & fees", icon: icon(Building2) },
    { href: "/doctor/payments", label: "Payments", icon: icon(CreditCard) },
    { href: "/doctor/reviews", label: "Reviews", icon: icon(Star) },
    { href: "/doctor/assistants", label: "Assistants", icon: icon(UserCog) },
    { href: "/doctor/profile", label: "Profile", icon: icon(UserRound) },
  ],
} satisfies Record<string, NavItem[]>;

/** The signed-in area's links for this session (patient, doctor, or assistant with its permissions). */
export function linksFor(session: Session | null): NavItem[] {
  if (!session) return [];
  if (session.view === "assistant") {
    const a = session.assistantFor;
    return [
      { href: "/doctor", label: "Appointments", icon: icon(CalendarCheck) },
      ...(a?.can_manage_schedule ? [{ href: "/doctor/availability", label: "Availability", icon: icon(CalendarDays) }] : []),
      ...(a?.can_manage_payments ? [{ href: "/doctor/payments", label: "Payments", icon: icon(CreditCard) }] : []),
    ];
  }
  return linksByRole[session.role];
}

/**
 * The header's links. Patients get their appointments and the ways to find care; doctors and
 * their assistants get their own work pages, so the two sides look different at a glance. (The
 * public pages stay in the phone menu and the footer.)
 */
export function topLinksFor(session: Session | null): NavItem[] {
  if (!session) return PUBLIC_LINKS;
  if (session.view === "assistant") return linksFor(session);
  if (session.role === "doctor") return linksByRole.doctor.slice(0, 3);
  return [linksByRole.patient[0], ...PUBLIC_LINKS];
}

/** True when `path` is this link's page or a page beneath it (the dashboard root only matches exactly). */
export function isActive(href: string, path: string | null, root: string): boolean {
  if (!path) return false;
  if (href === root) return path === root;
  return path === href || path.startsWith(`${href}/`);
}
