import { Search } from "lucide-react";

import { ButtonLink, Container, Illustration } from "@/components/ui";

export default function NotFound() {
  return (
    <Container className="py-16 lg:py-24">
      <div className="mx-auto flex max-w-lg flex-col items-center text-center">
        <Illustration name="notFound" className="h-40 sm:h-48" />
        <p className="text-eyebrow mt-8 text-brand-700">Error 404</p>
        <h1 className="text-h2 mt-2">We can&apos;t find that page</h1>
        <p className="mt-3 text-slate-600">It may have moved, or the link might be out of date. Let&apos;s get you back on track.</p>
        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <ButtonLink href="/" size="lg">
            Go home
          </ButtonLink>
          <ButtonLink href="/doctors" variant="secondary" size="lg" icon={<Search aria-hidden />}>
            Find a doctor
          </ButtonLink>
        </div>
      </div>
    </Container>
  );
}
