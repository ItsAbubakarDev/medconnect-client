import Link from "next/link";

/**
 * The Hamaradoctor mark: an "H" whose negative space forms a medical cross.
 * Drawn as a path so it stays sharp at any size and can be recoloured
 * (`fill-current`) for dark backgrounds.
 */
const BAR =
  "M30 0H61a30 30 0 0 1 30 30v63H57a14 14 0 0 0-14 14v20a14 14 0 0 0 14 14h34v64a30 30 0 0 1-30 30H30A30 30 0 0 1 0 205V30A30 30 0 0 1 30 0Z";

export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 237 235" className={className} fill="currentColor" aria-hidden>
      <path d={BAR} />
      <path transform="translate(237 0) scale(-1 1)" d={BAR} />
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`inline-flex shrink-0 items-center gap-2 rounded-field text-lg font-extrabold tracking-tight ${className}`}
      aria-label="Hamaradoctor home"
    >
      <LogoMark className="size-8 text-logo-teal" />
      <span className="text-logo-teal">
        Hamara<span className="text-logo-orange">doctor</span>
      </span>
    </Link>
  );
}
