/*
 * Original flat illustrations in the brand palette. They're inline SVG so they recolour with
 * the tokens, need no network requests and never cause layout shift. All are decorative
 * (aria-hidden); the surrounding text carries the meaning.
 */

const ILLUSTRATIONS = {
  /** Magnifier over a doctor card — searching / no results. */
  search: (
    <svg viewBox="0 0 240 160" fill="none">
      <ellipse cx="120" cy="142" rx="84" ry="8" className="fill-brand-50" />
      <rect x="38" y="28" width="118" height="86" rx="12" className="fill-white stroke-brand-200" strokeWidth="3" />
      <circle cx="68" cy="58" r="14" className="fill-brand-100" />
      <path d="M58 60c3-5 17-5 20 0" className="stroke-brand-700" strokeWidth="3" strokeLinecap="round" />
      <circle cx="64" cy="55" r="1.8" className="fill-brand-800" />
      <circle cx="72" cy="55" r="1.8" className="fill-brand-800" />
      <rect x="92" y="48" width="48" height="7" rx="3.5" className="fill-brand-200" />
      <rect x="92" y="62" width="34" height="6" rx="3" className="fill-slate-200" />
      <rect x="54" y="86" width="86" height="7" rx="3.5" className="fill-slate-200" />
      <circle cx="166" cy="92" r="30" className="fill-brand-50 stroke-brand-600" strokeWidth="6" />
      <path d="M188 114l24 24" className="stroke-brand-700" strokeWidth="10" strokeLinecap="round" />
      <path d="M152 86a16 16 0 0 1 14-10" className="stroke-white" strokeWidth="4" strokeLinecap="round" />
    </svg>
  ),
  /** Calendar with a check — appointments. */
  calendar: (
    <svg viewBox="0 0 240 160" fill="none">
      <ellipse cx="120" cy="144" rx="80" ry="8" className="fill-brand-50" />
      <rect x="56" y="30" width="128" height="104" rx="14" className="fill-white stroke-brand-200" strokeWidth="3" />
      <rect x="56" y="30" width="128" height="30" rx="14" className="fill-brand-700" />
      <rect x="56" y="48" width="128" height="12" className="fill-brand-700" />
      <rect x="82" y="18" width="10" height="26" rx="5" className="fill-brand-900" />
      <rect x="148" y="18" width="10" height="26" rx="5" className="fill-brand-900" />
      {[0, 1, 2, 3].map((c) =>
        [0, 1].map((r) => (
          <rect key={`${c}-${r}`} x={74 + c * 26} y={74 + r * 24} width="16" height="14" rx="4" className={c === 2 && r === 1 ? "fill-accent-500" : "fill-brand-100"} />
        )),
      )}
      <circle cx="172" cy="118" r="22" className="fill-success-500" />
      <path d="M162 118l7 7 13-14" className="stroke-white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  /** Laptop with a video call — online consultation. */
  video: (
    <svg viewBox="0 0 240 160" fill="none">
      <ellipse cx="120" cy="146" rx="90" ry="8" className="fill-brand-50" />
      <rect x="44" y="26" width="152" height="98" rx="12" className="fill-brand-900" />
      <rect x="54" y="36" width="132" height="78" rx="6" className="fill-brand-50" />
      <circle cx="120" cy="66" r="18" className="fill-brand-200" />
      <path d="M108 70c4-6 20-6 24 0" className="stroke-brand-800" strokeWidth="3" strokeLinecap="round" />
      <circle cx="114" cy="63" r="2" className="fill-brand-900" />
      <circle cx="126" cy="63" r="2" className="fill-brand-900" />
      <path d="M90 112c4-16 56-16 60 0" className="fill-brand-600" />
      <rect x="150" y="42" width="28" height="22" rx="4" className="fill-white stroke-brand-300" strokeWidth="2" />
      <circle cx="164" cy="52" r="5" className="fill-accent-400" />
      <rect x="28" y="124" width="184" height="10" rx="5" className="fill-brand-700" />
      <circle cx="60" cy="44" r="4" className="fill-danger-500" />
    </svg>
  ),
  /** Folder of records with a heart pulse — health record. */
  records: (
    <svg viewBox="0 0 240 160" fill="none">
      <ellipse cx="120" cy="144" rx="84" ry="8" className="fill-brand-50" />
      <path d="M48 40h46l12 12h86a10 10 0 0 1 10 10v64a10 10 0 0 1-10 10H48a10 10 0 0 1-10-10V50a10 10 0 0 1 10-10z" className="fill-brand-200" />
      <rect x="62" y="30" width="112" height="90" rx="8" className="fill-white stroke-brand-300" strokeWidth="2" />
      <rect x="76" y="46" width="56" height="7" rx="3.5" className="fill-slate-200" />
      <rect x="76" y="60" width="80" height="6" rx="3" className="fill-slate-200" />
      <path d="M76 90h18l8-16 10 32 10-24 6 8h28" className="stroke-brand-600" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M38 68h164v58a10 10 0 0 1-10 10H48a10 10 0 0 1-10-10z" className="fill-brand-500/90" />
      <path d="M38 76h164" className="stroke-brand-600" strokeWidth="2" />
      <circle cx="176" cy="104" r="16" className="fill-accent-500" />
      <path d="M176 97v14M169 104h14" className="stroke-white" strokeWidth="4" strokeLinecap="round" />
    </svg>
  ),
  /** Three figures — family members. */
  family: (
    <svg viewBox="0 0 240 160" fill="none">
      <ellipse cx="120" cy="146" rx="90" ry="8" className="fill-brand-50" />
      <circle cx="78" cy="58" r="20" className="fill-brand-200" />
      <path d="M44 132c0-26 15-40 34-40s34 14 34 40" className="fill-brand-600" />
      <circle cx="162" cy="58" r="20" className="fill-accent-200" />
      <path d="M128 132c0-26 15-40 34-40s34 14 34 40" className="fill-accent-500" />
      <circle cx="120" cy="88" r="14" className="fill-brand-100" />
      <path d="M96 138c0-18 10-28 24-28s24 10 24 28" className="fill-brand-300" />
      <path d="M70 60c3-4 13-4 16 0M154 60c3-4 13-4 16 0M114 90c2-3 10-3 12 0" className="stroke-ink/70" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  ),
  /** Open box — nothing here yet. */
  empty: (
    <svg viewBox="0 0 240 160" fill="none">
      <ellipse cx="120" cy="140" rx="80" ry="8" className="fill-brand-50" />
      <path d="M56 70l64-24 64 24-64 24z" className="fill-brand-200" />
      <path d="M56 70v48l64 24V94z" className="fill-brand-400" />
      <path d="M184 70v48l-64 24V94z" className="fill-brand-600" />
      <path d="M56 70l-16 18 64 24 16-18z" className="fill-brand-300" />
      <path d="M184 70l16 18-64 24-16-18z" className="fill-brand-500" />
      <circle cx="120" cy="30" r="4" className="fill-accent-400" />
      <circle cx="156" cy="40" r="3" className="fill-brand-300" />
      <circle cx="84" cy="36" r="3" className="fill-brand-300" />
    </svg>
  ),
  /** Compass / signpost — page not found. */
  notFound: (
    <svg viewBox="0 0 240 160" fill="none">
      <ellipse cx="120" cy="146" rx="84" ry="8" className="fill-brand-50" />
      <rect x="114" y="50" width="12" height="90" rx="6" className="fill-brand-800" />
      <path d="M70 58h74l12 12-12 12H70z" className="fill-brand-500" />
      <path d="M170 92H96L84 104l12 12h74z" className="fill-accent-500" />
      <rect x="82" y="66" width="40" height="6" rx="3" className="fill-white/80" />
      <rect x="118" y="100" width="40" height="6" rx="3" className="fill-white/80" />
      <circle cx="120" cy="34" r="12" className="fill-brand-100 stroke-brand-600" strokeWidth="3" />
      <path d="M120 28v7l4 3" className="stroke-brand-700" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
  /** Big check with confetti — success. */
  success: (
    <svg viewBox="0 0 240 160" fill="none">
      <circle cx="120" cy="84" r="52" className="fill-success-100" />
      <circle cx="120" cy="84" r="38" className="fill-success-500" />
      <path d="M102 84l12 12 24-26" className="stroke-white" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="52" cy="48" r="5" className="fill-accent-400" />
      <circle cx="190" cy="40" r="4" className="fill-brand-400" />
      <circle cx="196" cy="118" r="6" className="fill-accent-300" />
      <circle cx="44" cy="118" r="4" className="fill-brand-300" />
      <path d="M72 24l6 6M168 134l6-6M60 92l-8 2M184 76l8-2" className="stroke-brand-500" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
  /** Doctor with clipboard — doctor side / verification. */
  doctor: (
    <svg viewBox="0 0 240 160" fill="none">
      <ellipse cx="120" cy="146" rx="84" ry="8" className="fill-brand-50" />
      <circle cx="120" cy="52" r="24" className="fill-brand-200" />
      <path d="M106 42c4-8 24-8 28 0v10c0 3-3 4-5 2-5-6-13-6-18 0-2 2-5 1-5-2z" className="fill-ink/80" />
      <path d="M72 140c0-32 20-48 48-48s48 16 48 48" className="fill-white stroke-brand-300" strokeWidth="3" />
      <path d="M108 94l12 14 12-14" className="fill-brand-100" />
      <path d="M120 108v32" className="stroke-brand-300" strokeWidth="3" />
      <path d="M104 110c-8 6-10 18-8 30" className="stroke-brand-700" strokeWidth="4" strokeLinecap="round" />
      <circle cx="96" cy="140" r="6" className="fill-brand-700" />
      <rect x="138" y="106" width="34" height="40" rx="5" className="fill-accent-500" />
      <rect x="144" y="114" width="22" height="4" rx="2" className="fill-white/90" />
      <rect x="144" y="124" width="16" height="4" rx="2" className="fill-white/90" />
      <path d="M110 56c3 3 17 3 20 0" className="stroke-ink/70" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  ),
  /** Hospital building with a pin — hospitals / clinics. */
  hospital: (
    <svg viewBox="0 0 240 160" fill="none">
      <ellipse cx="120" cy="146" rx="90" ry="8" className="fill-brand-50" />
      <rect x="56" y="54" width="128" height="86" rx="8" className="fill-white stroke-brand-300" strokeWidth="3" />
      <rect x="96" y="34" width="48" height="24" rx="6" className="fill-brand-700" />
      <path d="M120 38v16M112 46h16" className="stroke-white" strokeWidth="4" strokeLinecap="round" />
      {[0, 1, 2].map((c) =>
        [0, 1].map((r) => <rect key={`${c}-${r}`} x={72 + c * 36} y={70 + r * 26} width="20" height="16" rx="3" className="fill-brand-100" />),
      )}
      <rect x="108" y="110" width="24" height="30" rx="4" className="fill-brand-600" />
      <path d="M192 60c-10 0-18 8-18 18 0 14 18 30 18 30s18-16 18-30c0-10-8-18-18-18z" className="fill-accent-500" />
      <circle cx="192" cy="78" r="7" className="fill-white" />
    </svg>
  ),
  /** Shield with check — privacy / verified. */
  shield: (
    <svg viewBox="0 0 240 160" fill="none">
      <path d="M120 18l56 20v40c0 36-24 60-56 70-32-10-56-34-56-70V38z" className="fill-brand-100" />
      <path d="M120 32l42 15v31c0 28-18 47-42 55-24-8-42-27-42-55V47z" className="fill-brand-600" />
      <path d="M100 82l14 14 26-28" className="stroke-white" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  /** Bell — notifications. */
  bell: (
    <svg viewBox="0 0 240 160" fill="none">
      <ellipse cx="120" cy="146" rx="70" ry="8" className="fill-brand-50" />
      <path d="M120 24c-24 0-40 18-40 42v22l-14 20h108l-14-20V66c0-24-16-42-40-42z" className="fill-brand-500" />
      <path d="M86 108h68" className="stroke-brand-700" strokeWidth="4" strokeLinecap="round" />
      <circle cx="120" cy="124" r="12" className="fill-brand-800" />
      <circle cx="158" cy="40" r="12" className="fill-accent-500" />
      <circle cx="120" cy="18" r="6" className="fill-brand-700" />
    </svg>
  ),
  /** Prescription sheet with Rx. */
  prescription: (
    <svg viewBox="0 0 240 160" fill="none">
      <ellipse cx="120" cy="146" rx="80" ry="8" className="fill-brand-50" />
      <rect x="70" y="22" width="100" height="118" rx="10" className="fill-white stroke-brand-300" strokeWidth="3" />
      <rect x="70" y="22" width="100" height="22" rx="10" className="fill-brand-700" />
      <rect x="70" y="34" width="100" height="10" className="fill-brand-700" />
      <text x="84" y="80" className="fill-brand-700" fontSize="28" fontWeight="800" fontFamily="inherit">
        Rx
      </text>
      <rect x="84" y="92" width="70" height="6" rx="3" className="fill-slate-200" />
      <rect x="84" y="106" width="52" height="6" rx="3" className="fill-slate-200" />
      <rect x="84" y="120" width="60" height="6" rx="3" className="fill-slate-200" />
      <circle cx="162" cy="124" r="16" className="fill-accent-500" />
      <path d="M156 124l4 4 8-9" className="stroke-white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};

export type IllustrationName = keyof typeof ILLUSTRATIONS;

export function Illustration({ name, className = "h-40" }: { name: IllustrationName; className?: string }) {
  return (
    <span className={`inline-block aspect-[3/2] max-w-full ${className}`} aria-hidden>
      <span className="block h-full w-full [&>svg]:h-full [&>svg]:w-full">{ILLUSTRATIONS[name]}</span>
    </span>
  );
}

/** Soft decorative blobs for hero sections. */
export function HeroBlobs({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 800 600" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} aria-hidden preserveAspectRatio="xMidYMid slice">
      <circle cx="680" cy="120" r="220" className="fill-brand-100/70" />
      <circle cx="120" cy="520" r="180" className="fill-accent-100/50" />
      <circle cx="560" cy="520" r="120" className="fill-brand-200/40" />
    </svg>
  );
}
