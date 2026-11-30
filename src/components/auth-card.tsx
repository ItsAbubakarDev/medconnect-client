import Image from "next/image";
import { Lock, ShieldCheck, Video } from "lucide-react";
import type { ReactNode } from "react";

import { Logo } from "./logo";
import { Container } from "./ui";

const reassurance = [
  { icon: ShieldCheck, text: "PMDC-verified doctors" },
  { icon: Lock, text: "Your records stay private" },
  { icon: Video, text: "Video and audio consultations" },
];

/**
 * Shared frame for the auth pages: the form card on the left and, from lg up, a reassuring
 * photo panel on the right. Below lg only the card shows.
 */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <Container className="py-8 sm:py-12 lg:py-16">
      <div className="grid gap-8 lg:grid-cols-2 lg:items-stretch lg:gap-12">
        <div className="mx-auto w-full max-w-md">
          <div className="rounded-card border border-line bg-surface p-6 shadow-card sm:p-8">
            <Logo />
            <h1 className="text-h2 mt-6">{title}</h1>
            {subtitle && <p className="mt-1.5 text-slate-600">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {footer && <div className="mt-6 text-center text-sm text-slate-600">{footer}</div>}
        </div>

        <aside className="relative hidden min-h-128 overflow-hidden rounded-card lg:block">
          <Image
            src="/images/auth/doctor-stethoscope.webp"
            alt=""
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-brand-950/85 via-brand-900/30 to-brand-700/10" aria-hidden />
          <ul className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-8 text-white">
            {reassurance.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-base font-medium">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25">
                  <Icon className="size-4.5" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </Container>
  );
}
