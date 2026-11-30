import Link from "next/link";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex shrink-0 items-center gap-2 rounded-field text-lg font-extrabold tracking-tight text-ink ${className}`} aria-label="MedConnect home">
      <span className="flex size-9 items-center justify-center rounded-card-sm bg-gradient-to-br from-brand-600 to-brand-800 text-white shadow-card" aria-hidden>
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 5v14M5 12h14" />
          <path d="M12 5v14M5 12h14" strokeWidth="2.4" />
        </svg>
      </span>
      <span>
        Med<span className="text-brand-700">Connect</span>
      </span>
    </Link>
  );
}
