import Image from "next/image";
import Link from "next/link";

import { cx, focusRing } from "./ui/cx";

/*
 * Pictures for the home page's specialty and condition circles.
 * Specialties use 3D icons centred on a transparent square (public/images/specialties; the circle's
 * teal gradient shows behind them), conditions use illustrations on a transparent background
 * (public/images/conditions); sources are listed in public/images/CREDITS.md.
 * Matching is by keyword, so specialties or conditions an admin adds later still get a picture;
 * anything unknown falls back to the stethoscope icon or the "feeling unwell" illustration.
 */
type Art = string;

const SPECIALTY_ART: [RegExp, Art][] = [
  [/cardio|heart/i, "cardiology-icon"],
  [/derma|skin|hair|cosmetolog/i, "dermatology-acne-girl"],
  [/pediatr|paediatr|child|neonat/i, "pediatrics-icon"],
  [/gyn|obstet|women|fertil|matern/i, "gynecology-icon"],
  [/dent|tooth|oral|orthodont/i, "dentistry-icon"],
  [/ortho|bone|joint|spine|rheumat|physio|sports/i, "orthopedics-icon"],
  [/\bent\b|ear|nose|throat|audio/i, "ent-icon"],
  [/psych|mental|counsel/i, "psychiatry-meditation"],
  [/neuro|brain/i, "neurology-icon"],
  [/eye|ophthal|optom|vision/i, "eye-icon"],
  [/gastro|liver|hepat|digest|stomach/i, "gastroenterology-icon"],
];

const CONDITION_ART: [RegExp, Art][] = [
  [/diabet|sugar|glucose/i, "diabetes"],
  [/hypertens|blood pressure|\bbp\b|heart|cardiac|cholesterol/i, "blood-pressure"],
  [/asthma|lung|copd|breath|wheez/i, "asthma"],
  [/migraine|headache/i, "headache"],
  [/dengue|malaria|mosquito|chikungunya/i, "dengue"],
  [/depress|anxi|stress|panic|mental|sleep|insomnia/i, "mental-health"],
];

function pick(rules: [RegExp, Art][], name: string | null | undefined, fallback: Art): Art {
  return (name && rules.find(([re]) => re.test(name))?.[1]) || fallback;
}

export const specialtyArt = (name: string | null | undefined) => `/images/specialties/${pick(SPECIALTY_ART, name, "general-icon")}.webp`;
export const conditionArt = (name: string | null | undefined) => `/images/conditions/${pick(CONDITION_ART, name, "fever")}.webp`;

/*
 * Long medical words ("Gastroenterologist") don't fit a phone-width circle label. Soft hyphens at
 * the natural joins let the browser break them cleanly ("Gastro-enter-ologist") only when needed.
 */
const PREFIX = /^(gastro|hyper|hypo|neuro|cardio|derma|nephro|pulmo|ortho|psych|gyneco|ophthalmo|rheumato|hemato|haemato|endo|onco|uro|radio|immuno|hepato|physio)(?=[a-z]{5,})/i;
const SUFFIX = /([a-z]{4,})(ologists?|icians?|iatrists?|ology|itis)$/i;
export function softBreaks(text: string): string {
  return text.replace(/[A-Za-z]{11,}/g, (w) => w.replace(PREFIX, "$1\u00AD").replace(SUFFIX, "$1\u00AD$2"));
}

/**
 * A round picture with a centred label underneath, the way specialty and condition
 * shortcuts are shown on the home page. `tone="brand"` is the ringed photo used for
 * specialties; `tone="soft"` is the flat grey disc behind condition illustrations.
 */
export function TopicCircle({
  href,
  label,
  fullLabel,
  image,
  tone = "brand",
}: {
  href: string;
  label: string;
  /** Spoken and shown on hover when the visible label is shortened. */
  fullLabel?: string;
  image: string;
  tone?: "brand" | "soft";
}) {
  const extra = fullLabel && fullLabel !== label ? fullLabel.slice(label.length).trim() : "";
  return (
    <Link
      href={href}
      title={fullLabel}
      className={cx("group relative flex h-full flex-col items-center gap-3 rounded-card px-1 py-2 text-center", focusRing)}
    >
      <span
        aria-hidden
        className={cx(
          "relative block size-20 shrink-0 overflow-hidden rounded-full transition-[transform,box-shadow] duration-200 group-hover:-translate-y-1 sm:size-24 lg:size-28",
          tone === "brand"
            ? "bg-gradient-to-b from-brand-100 via-brand-50 to-white shadow-card ring-4 ring-slate-100 group-hover:shadow-raised group-hover:ring-brand-200"
            : "bg-slate-100 ring-4 ring-transparent group-hover:bg-brand-50 group-hover:shadow-card group-hover:ring-brand-100",
        )}
      >
        <Image
          src={image}
          alt=""
          width={320}
          height={320}
          sizes="(min-width: 1024px) 112px, (min-width: 640px) 96px, 80px"
          className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </span>
      <span className="max-w-full text-sm font-medium leading-snug text-ink transition-colors [overflow-wrap:break-word] group-hover:text-brand-700 lg:text-base">
        {softBreaks(label)}
        {extra && <span className="sr-only"> {extra}</span>}
      </span>
    </Link>
  );
}
