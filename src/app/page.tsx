import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Building2, CalendarCheck, Lock, Phone, ShieldCheck, Stethoscope, Users, Video } from "lucide-react";

import { DiscoveryRoutes, HomeSectionsView } from "@/components/home-discovery";
import { HomeStats } from "@/components/home-stats";
import { SearchBar } from "@/components/search-bar";
import { Accordion, AccordionItem, ButtonLink, Chip, Container, HeroBlobs, Illustration, SectionHeading, cx, focusRing } from "@/components/ui";
import type { IllustrationName } from "@/components/ui";

const quickActions = [
  { href: "/doctors?type=clinic", title: "In-clinic visit", text: "Book a slot at a clinic or hospital near you.", icon: Building2, tone: "bg-brand-50 text-brand-700" },
  { href: "/doctors?type=video", title: "Video consultation", text: "See a doctor from home, in your browser.", icon: Video, tone: "bg-info-50 text-info-700" },
  { href: "/doctors?type=audio", title: "Audio call", text: "A private call when video isn't needed.", icon: Phone, tone: "bg-success-50 text-success-700" },
  { href: "/hospitals", title: "Hospitals & clinics", text: "Browse doctors by where they practise.", icon: Stethoscope, tone: "bg-accent-50 text-accent-700" },
];

const steps: { title: string; text: string; art: IllustrationName }[] = [
  { title: "Search", text: "Type a symptom, a condition, a specialty, a hospital or a doctor's name — in English or Urdu.", art: "search" },
  { title: "Choose a doctor", text: "Compare PMDC-verified doctors by fee, experience, patient ratings and next free slot.", art: "doctor" },
  { title: "Book a time", text: "Pick a clinic visit, a video or an audio call, and a time that suits you.", art: "calendar" },
  { title: "Consult", text: "Get a confirmation and reminders, then meet the doctor at the clinic or join the call.", art: "video" },
];

const benefits = [
  { icon: ShieldCheck, title: "PMDC-verified doctors", text: "Hamara Doctor checks every doctor's registration with the Pakistan Medical & Dental Council before patients can find them." },
  { icon: Lock, title: "Your records stay private", text: "You choose what a doctor can see of your health record, appointment by appointment, and you can stop sharing at any time." },
  { icon: Users, title: "Your family's care in one place", text: "Book for your parents or children, and keep everyone's appointments, records and prescriptions together." },
];

const faqs = [
  {
    q: "How do I book an appointment?",
    a: "Search for a doctor, open their profile, choose a clinic visit, video or audio call, pick a date and time, and confirm. You'll get a notification when the doctor confirms, and a reminder the day before.",
  },
  {
    q: "Are the doctors verified?",
    a: "Yes. A doctor is listed only after Hamara Doctor checks their registration with the Pakistan Medical & Dental Council (PMDC). Verified doctors carry the green \"PMDC verified\" badge.",
  },
  {
    q: "How do online consultations work?",
    a: "Video and audio consultations run in your browser — there is nothing to install. When the appointment starts, open it from My appointments and join the call. You can also send documents to the doctor during the call.",
  },
  {
    q: "How do I pay?",
    a: "Each doctor chooses the payment methods they accept: cash at the clinic, JazzCash, Easypaisa, bank transfer or card. The options and the fee are shown before you confirm the booking.",
  },
  {
    q: "Can I book for a family member?",
    a: "Yes. Add family members from your dashboard and choose who the appointment is for when you book. Their records and prescriptions are kept separately under their name.",
  },
  {
    q: "What if I need to cancel or move the appointment?",
    a: "Open the appointment in My appointments to cancel it or ask for a new time. The doctor's cancellation terms are shown on the appointment before you decide.",
  },
];

export default function HomePage() {
  return (
    <>
      {/* ------------------------------------------------------------- Hero */}
      <section className="relative overflow-hidden border-b border-line bg-surface-brand">
        <HeroBlobs />
        <Container className="relative grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.1fr_0.9fr] lg:py-20">
          <div className="max-w-2xl">
            <p className="text-eyebrow text-brand-700">Book a doctor in Pakistan</p>
            <h1 className="text-h1 mt-3">
              Find and book the best doctors <span className="text-brand-700">near you</span>
            </h1>
            <p className="text-body-lg mt-4 max-w-xl text-slate-600">
              Clinic visits, video and audio consultations with PMDC-verified doctors. Search by what you&apos;re feeling, a condition, a specialty, a hospital or a name.
            </p>
            <div className="mt-7">
              <SearchBar />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-sm text-slate-500">Popular:</span>
              {[
                { label: "Fever", href: "/doctors?symptom=fever" },
                { label: "Skin specialist", href: "/doctors?specialty=Dermat" },
                { label: "Child specialist", href: "/doctors?specialty=Pediatric" },
                { label: "Gynecologist", href: "/doctors?specialty=Gyn" },
                { label: "Video consultation", href: "/doctors?type=video" },
              ].map((c) => (
                <Chip key={c.label} href={c.href} className="min-h-9 bg-white/70 text-sm">
                  {c.label}
                </Chip>
              ))}
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
              <li className="flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-brand-700" aria-hidden /> PMDC-verified doctors
              </li>
              <li className="flex items-center gap-1.5">
                <CalendarCheck className="size-4 text-brand-700" aria-hidden /> Instant booking
              </li>
              <li className="flex items-center gap-1.5">
                <Lock className="size-4 text-brand-700" aria-hidden /> Private records
              </li>
            </ul>
          </div>

          <div className="relative mx-auto hidden w-full max-w-md lg:block">
            <div className="relative aspect-[4/3] overflow-hidden rounded-card shadow-overlay">
              <Image src="/images/hero/doctor-welcome.webp" alt="" fill priority sizes="(min-width: 1024px) 480px, 100vw" className="object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-brand-950/40 via-transparent to-transparent" aria-hidden />
            </div>
            {/* Floating reassurance cards */}
            <div className="absolute -left-6 bottom-8 flex items-center gap-3 rounded-card border border-line bg-white p-3 shadow-raised animate-pop-in">
              <span className="flex size-10 items-center justify-center rounded-full bg-success-50 text-success-600" aria-hidden>
                <ShieldCheck className="size-5" />
              </span>
              <span>
                <span className="block text-sm font-bold text-ink">PMDC verified</span>
                <span className="block text-xs text-slate-500">Registration checked</span>
              </span>
            </div>
            <div className="absolute -right-4 top-8 flex items-center gap-3 rounded-card border border-line bg-white p-3 shadow-raised animate-pop-in">
              <span className="flex size-10 items-center justify-center rounded-full bg-info-50 text-info-600" aria-hidden>
                <Video className="size-5" />
              </span>
              <span>
                <span className="block text-sm font-bold text-ink">Video consultations</span>
                <span className="block text-xs text-slate-500">From home, in your browser</span>
              </span>
            </div>
          </div>
        </Container>
      </section>

      {/* ---------------------------------------------------- Quick actions */}
      <section className="relative -mt-6">
        <Container>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {quickActions.map((a) => {
              const Icon = a.icon;
              return (
                <li key={a.title}>
                  <Link
                    href={a.href}
                    className={cx(
                      "group flex h-full items-center gap-4 rounded-card border border-line bg-surface p-4 shadow-raised transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-overlay",
                      focusRing,
                    )}
                  >
                    <span className={cx("flex size-12 shrink-0 items-center justify-center rounded-card-sm", a.tone)} aria-hidden>
                      <Icon className="size-6" strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink">{a.title}</span>
                      <span className="block text-sm text-slate-600">{a.text}</span>
                    </span>
                    <ArrowRight className="size-5 shrink-0 text-slate-300 transition-[color,transform] duration-200 group-hover:translate-x-0.5 group-hover:text-brand-600" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Container>
      </section>

      {/* ----------------------------------------------- Eight ways to search */}
      <section>
        <Container className="pt-14 lg:pt-20">
          <SectionHeading title="Find the right doctor" subtitle="Eight ways into the same search — start wherever is easiest." size="lg" />
          <div className="mt-6">
            <DiscoveryRoutes />
          </div>
        </Container>
      </section>

      <HomeSectionsView />

      {/* ------------------------------------------------------ How it works */}
      <section className="border-y border-line bg-surface-tint">
        <Container className="section-y">
          <SectionHeading title="How Hamara Doctor works" subtitle="From search to consultation in four steps." size="lg" />
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, i) => (
              <li key={step.title} className="relative flex flex-col rounded-card border border-line bg-surface p-5 shadow-card">
                <Illustration name={step.art} className="h-28 w-full" />
                <span className="mt-4 flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white" aria-hidden>
                    {i + 1}
                  </span>
                  <span className="text-h4 text-ink">
                    <span className="sr-only">Step {i + 1}: </span>
                    {step.title}
                  </span>
                </span>
                <p className="mt-2 text-sm text-slate-600">{step.text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* ------------------------------------------------------------ Trust */}
      <section className="relative overflow-hidden bg-brand-800 text-white">
        <Container className="section-y relative grid items-center gap-10 lg:grid-cols-[1fr_0.8fr]">
          <div>
            <p className="text-eyebrow text-brand-200">Trusted care</p>
            <h2 className="text-h2 mt-2 text-white">Care you can check, from doctors you can trust</h2>
            <p className="mt-3 max-w-xl text-brand-100">
              Every doctor on Hamara Doctor is checked against the PMDC register. Ratings come only from patients who completed a visit. Your health record is shared only when you say so.
            </p>
            <div className="mt-8">
              <HomeStats />
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-md">
            <div className="relative aspect-[3/2] overflow-hidden rounded-card shadow-overlay ring-1 ring-white/20">
              <Image src="/images/services/family-care.webp" alt="" fill sizes="(min-width: 1024px) 420px, 100vw" className="object-cover" />
            </div>
            <ul className="mt-4 grid gap-2 text-sm">
              {benefits.map((b) => {
                const Icon = b.icon;
                return (
                  <li key={b.title} className="flex items-center gap-2 text-brand-50">
                    <Icon className="size-4 shrink-0 text-brand-200" aria-hidden />
                    {b.title}
                  </li>
                );
              })}
            </ul>
          </div>
        </Container>
      </section>

      {/* --------------------------------------------------------- Benefits */}
      <section>
        <Container className="section-y">
          <SectionHeading title="Why patients choose Hamara Doctor" size="lg" />
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {benefits.map((b) => {
              const Icon = b.icon;
              return (
                <li key={b.title} className="rounded-card border border-line bg-surface p-6 shadow-card">
                  <span className="flex size-12 items-center justify-center rounded-card-sm bg-brand-50 text-brand-700" aria-hidden>
                    <Icon className="size-6" strokeWidth={1.75} />
                  </span>
                  <h3 className="text-h4 mt-4">{b.title}</h3>
                  <p className="mt-2 text-sm text-slate-600">{b.text}</p>
                </li>
              );
            })}
          </ul>
        </Container>
      </section>

      {/* -------------------------------------------------------------- FAQ */}
      <section className="border-t border-line bg-surface-tint">
        <Container className="section-y grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <SectionHeading title="Questions patients ask" size="lg" />
            <p className="mt-3 text-slate-600">Short answers to the things people want to know before their first booking.</p>
            <ButtonLink href="/doctors" variant="accent" size="lg" className="mt-6" trailingIcon={<ArrowRight aria-hidden />}>
              Find a doctor
            </ButtonLink>
          </div>
          <Accordion>
            {faqs.map((f, i) => (
              <AccordionItem key={f.q} title={f.q} defaultOpen={i === 0}>
                <p className="text-sm leading-relaxed sm:text-base">{f.a}</p>
              </AccordionItem>
            ))}
          </Accordion>
        </Container>
      </section>

      {/* ----------------------------------------------------- Doctor CTA */}
      <section>
        <Container className="section-y-sm pt-12 lg:pt-16">
          <div className="relative overflow-hidden rounded-card bg-gradient-to-br from-brand-700 to-brand-900 text-white shadow-overlay">
            <div className="grid items-center gap-6 p-6 sm:p-10 lg:grid-cols-[1fr_auto]">
              <div className="max-w-2xl">
                <p className="text-eyebrow text-brand-200">For doctors</p>
                <h2 className="text-h2 mt-2 text-white">Are you a doctor?</h2>
                <p className="mt-2 text-brand-100">List your clinics and online consultations, manage bookings, payments and e-prescriptions in one place — with an assistant if you want one.</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <ButtonLink href="/register?role=doctor" variant="secondary" size="lg" trailingIcon={<ArrowRight aria-hidden />}>
                  Join as a doctor
                </ButtonLink>
                <ButtonLink href="/login" variant="ghost" size="lg" className="text-white hover:bg-white/10">
                  Doctor login
                </ButtonLink>
              </div>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
