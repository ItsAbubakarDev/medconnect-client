import Link from "next/link";
import { ShieldCheck } from "lucide-react";

import { CITIES } from "@/lib/cities";
import { SPECIALTIES } from "@/lib/specialties";

import { Logo } from "./logo";
import { Container } from "./ui";

const columns: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "For patients",
    links: [
      { href: "/doctors", label: "Find a doctor" },
      { href: "/doctors?type=video", label: "Video consultation" },
      { href: "/hospitals", label: "Hospitals & clinics" },
      { href: "/symptoms", label: "Search by symptom" },
      { href: "/conditions", label: "Search by condition" },
      { href: "/register", label: "Create an account" },
    ],
  },
  {
    title: "For doctors",
    links: [
      { href: "/register?role=doctor", label: "Join Hamara Doctor" },
      { href: "/login", label: "Doctor login" },
      { href: "/doctor/availability", label: "Manage availability" },
      { href: "/doctor/assistants", label: "Add an assistant" },
    ],
  },
  {
    title: "Popular specialties",
    links: SPECIALTIES.slice(0, 6).map((s) => ({ href: `/doctors?specialty=${encodeURIComponent(s.query)}`, label: s.label })),
  },
  {
    title: "Popular cities",
    links: CITIES.slice(0, 6).map((c) => ({ href: `/doctors?city=${encodeURIComponent(c)}`, label: `Doctors in ${c}` })),
  },
];

export function Footer() {
  return (
    <footer className="mt-16 border-t border-line bg-surface-tint">
      <Container className="py-12 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_repeat(4,1fr)] lg:gap-8">
          <div className="max-w-sm space-y-4">
            <Logo />
            <p className="text-sm text-slate-600">
              Find the right doctor in Pakistan and book a clinic visit, a video or an audio consultation in a couple of taps.
            </p>
            <p className="flex items-start gap-2 text-sm text-slate-600">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />
              Doctors are listed only after Hamara Doctor checks their PMDC registration.
            </p>
          </div>

          {/* Columns: open lists on desktop, accordions on phones. */}
          {columns.map((col) => (
            <details key={col.title} className="group border-b border-line pb-3 lg:border-b-0 lg:pb-0 lg:[&>summary]:pointer-events-none" open>
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-bold text-ink [&::-webkit-details-marker]:hidden lg:min-h-0 lg:cursor-default">
                {col.title}
                <svg viewBox="0 0 20 20" className="size-4 text-slate-500 transition-transform duration-200 group-open:rotate-180 lg:hidden" fill="currentColor" aria-hidden>
                  <path d="M5.5 7.5 10 12l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <ul className="mt-1 space-y-1 lg:mt-4 lg:space-y-2.5">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="inline-flex min-h-9 items-center text-sm text-slate-600 hover:text-brand-700 hover:underline lg:min-h-0">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </Container>
      <div className="border-t border-line">
        <Container className="flex flex-col items-center justify-between gap-2 py-4 text-xs text-slate-500 sm:flex-row">
          <p>© Hamara Doctor · Final Year Project</p>
          <p>Hamara Doctor helps you find and book doctors. It does not give medical advice. In an emergency, call 1122.</p>
        </Container>
      </div>
    </footer>
  );
}
