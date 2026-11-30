import {
  Activity,
  Baby,
  Bone,
  Brain,
  Droplet,
  Ear,
  Eye,
  Flower2,
  HandHeart,
  HeartPulse,
  Microscope,
  PersonStanding,
  Pill,
  ScanLine,
  Scissors,
  Smile,
  Stethoscope,
  Sun,
  Syringe,
  Thermometer,
  Wind,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { createElement } from "react";

/*
 * One consistent icon per specialty (Lucide). Matching is by keyword, so "Cardiologist",
 * "Cardiology" and "Interventional Cardiology" all get the heart; anything unknown gets the
 * stethoscope.
 */
const RULES: [RegExp, LucideIcon][] = [
  [/cardio|heart/i, HeartPulse],
  [/derma|skin|hair/i, Sun],
  [/pediatr|paediatr|child/i, Baby],
  [/gyn|obstet|women|fertil/i, Flower2],
  [/dent|tooth|oral/i, Smile],
  [/ortho|bone|joint|spine|rheumat/i, Bone],
  [/ent\b|ear|nose|throat|audio/i, Ear],
  [/psych|mental|counsel/i, HandHeart],
  [/neuro|brain|headache/i, Brain],
  [/eye|ophthal|optom|vision/i, Eye],
  [/urolog|kidney|nephro|renal/i, Droplet],
  [/gastro|liver|hepat|digest|stomach/i, Pill],
  [/pulmo|chest|lung|asthma|respir/i, Wind],
  [/endocrin|diabet|thyroid|hormone/i, Thermometer],
  [/onco|cancer|tumou?r|haemat|hemat/i, Microscope],
  [/radiol|imaging|x-?ray|sonolog|ultrasound/i, ScanLine],
  [/surg|plastic|cosmetic/i, Scissors],
  [/physio|rehab|sports/i, PersonStanding],
  [/vaccin|immun|allerg/i, Syringe],
  [/general|family|physician|internal|medicine/i, Stethoscope],
  [/fitness|nutrition|diet/i, Activity],
];

export function specialtyIcon(name: string | null | undefined): LucideIcon {
  if (!name) return Stethoscope;
  for (const [re, Icon] of RULES) if (re.test(name)) return Icon;
  return Stethoscope;
}

/** A tinted square with the specialty's icon, for cards and lists. */
export function SpecialtyIcon({ name, size = "md", className = "" }: { name: string | null | undefined; size?: "sm" | "md" | "lg"; className?: string }) {
  const dims = { sm: "size-9 [&_svg]:size-4.5", md: "size-11 [&_svg]:size-5.5", lg: "size-14 [&_svg]:size-7" }[size];
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-card-sm bg-brand-50 text-brand-700 ${dims} ${className}`} aria-hidden>
      {createElement(specialtyIcon(name), { strokeWidth: 1.75 })}
    </span>
  );
}
