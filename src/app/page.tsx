
import { DiscoveryRoutes, HomeSectionsView } from "@/components/home-discovery";
import { SearchBar } from "@/components/search-bar";
import { ButtonLink, Container } from "@/components/ui";

const steps = [
  { title: "Find a doctor", text: "Start from a symptom, a condition, a specialty, a hospital or a name, and compare doctors." },
  { title: "Choose how and when", text: "At the clinic, by video or by phone call — pick an open time." },
  { title: "Confirm", text: "Book for yourself or a family member. The doctor confirms and you're reminded before it." },
];

const benefits = [
  { title: "PMDC-verified doctors", text: "MedConnect checks every doctor's registration before patients can find them." },
  { title: "In-clinic or online", text: "Clinic visits, or private video and audio calls in your browser." },
  { title: "Your family's care in one place", text: "Appointments, records and prescriptions for each person you look after." },
];

export default function HomePage() {
  return (
    <>
      <section className="border-b border-slate-200 bg-brand-50">
        <Container className="py-14 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">Book a doctor in Pakistan</p>
            <h1 className="mt-3 text-3xl font-bold leading-tight text-ink sm:text-5xl">
              Find the right doctor, at the clinic or online
            </h1>
            <p className="mt-4 text-lg text-slate-600">
              Search by what you&apos;re feeling, a condition, a specialty, a hospital or a name — in English or Urdu.
            </p>
          </div>
          <div className="mt-8 max-w-2xl">
            <SearchBar />
          </div>
        </Container>
      </section>

      <section>
        <Container className="pt-12">
          <h2 className="text-2xl font-bold text-ink">Find the right doctor</h2>
          <div className="mt-6">
            <DiscoveryRoutes />
          </div>
        </Container>
      </section>

      <HomeSectionsView />

      <section className="border-y border-slate-200 bg-slate-50">
        <Container className="py-12">
          <h2 className="text-2xl font-bold text-ink">How MedConnect works</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-3">
            {steps.map((step, i) => (
              <li key={step.title} className="rounded-xl border border-slate-200 bg-white p-5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-700 font-bold text-white">{i + 1}</span>
                <p className="mt-4 font-semibold text-ink">{step.title}</p>
                <p className="mt-1 text-sm text-slate-600">{step.text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section className="border-t border-slate-200 bg-slate-50">
        <Container className="grid gap-4 py-12 sm:grid-cols-3">
          {benefits.map((b) => (
            <div key={b.title}>
              <p className="font-semibold text-ink">{b.title}</p>
              <p className="mt-1 text-sm text-slate-600">{b.text}</p>
            </div>
          ))}
        </Container>
      </section>

      <section>
        <Container className="py-12">
          <div className="flex flex-col items-start gap-4 rounded-2xl bg-brand-700 px-6 py-8 text-white sm:flex-row sm:items-center sm:justify-between sm:px-10">
            <div>
              <h2 className="text-2xl font-bold">Are you a doctor?</h2>
              <p className="mt-1 text-brand-100">List your clinics and online consultations, and manage bookings in one place.</p>
            </div>
            <ButtonLink href="/register?role=doctor" variant="secondary" size="lg">
              Join as a doctor
            </ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}
