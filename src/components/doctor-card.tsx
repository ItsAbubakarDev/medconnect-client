"use client";

import Link from "next/link";

import { API_URL } from "@/lib/api";
import { VISIT_LABELS } from "@/lib/discovery";
import { clinicNow, formatFee, formatNextAvailable, initials, windowText, doctorName } from "@/lib/format";
import type { DoctorPublic } from "@/lib/types";

import { TypeBadge } from "./status-badge";
import { useNow } from "@/lib/use-now";

import { RatingBadge } from "./rating";
import { Avatar, ButtonLink } from "./ui";

/** "Next available: Tomorrow, 10:00 AM" or "No availability in the next 4 weeks". */
export function NextAvailableLine({ doctor }: { doctor: DoctorPublic }) {
  const now = useNow();
  if (now === null) return null;
  if (!doctor.next_available) {
    return <p className="text-sm text-slate-500">No availability in the next {windowText(doctor.booking_window_days)}</p>;
  }
  return (
    <p className="text-sm text-emerald-800">
      <span className="font-semibold">Next available:</span> {formatNextAvailable(doctor.next_available, clinicNow(now).date)}
    </p>
  );
}

export function OnlineBadge() {
  return (
    <span className="inline-flex items-center rounded-full bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-800">
      Online consultation
    </span>
  );
}

/** MedConnect checked this doctor's registration on the PMDC register before listing them. */
export function VerifiedBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800"
      title="MedConnect checked this doctor's registration with the Pakistan Medical & Dental Council"
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" className="h-3.5 w-3.5 fill-current">
        <path d="M10 1.5 3.5 4v5.2c0 4 2.8 7.6 6.5 8.8 3.7-1.2 6.5-4.8 6.5-8.8V4L10 1.5Zm-1 11.1-3-3 1.2-1.2L9 10.2l3.8-3.8L14 7.6l-5 5Z" />
      </svg>
      PMDC verified
    </span>
  );
}

/** The doctor's photo (public), or their initials. */
export function DoctorPhoto({ doctor, size = "md" }: { doctor: Pick<DoctorPublic, "full_name" | "profile_image_url">; size?: "md" | "lg" }) {
  if (doctor.profile_image_url) {
    const box = size === "lg" ? "h-20 w-20" : "h-14 w-14";
    // eslint-disable-next-line @next/next/no-img-element -- served by the API proxy, already resized
    return <img src={`${API_URL}${doctor.profile_image_url}`} alt="" className={`${box} shrink-0 rounded-full object-cover ring-1 ring-slate-200`} />;
  }
  return <Avatar text={initials(doctor.full_name)} size={size} />;
}

export function DoctorCard({ doctor }: { doctor: DoctorPublic }) {
  const name = doctorName(doctor) || "Doctor (profile incomplete)";
  const fee = formatFee(doctor.display_fee ?? doctor.consultation_fee);
  const matched = doctor.matched;
  const facility = matched?.facility ?? null;
  const place = facility
    ? [facility.name, [facility.area, facility.city].filter(Boolean).join(", ")].filter(Boolean).join(" · ")
    : [doctor.clinic_name, doctor.area, doctor.city].filter(Boolean).join(" · ");
  const types = doctor.consultation_types ?? (doctor.offers_online ? ["video"] : []);
  const bookHref = matched ? `/doctors/${doctor.id}?practice=${matched.practice_id}&type=${matched.type}#book` : `/doctors/${doctor.id}#book`;
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
      <DoctorPhoto doctor={doctor} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link href={`/doctors/${doctor.id}`} className="truncate text-lg font-semibold text-ink hover:text-brand-700">
            {name}
          </Link>
          {doctor.pmdc_verified && <VerifiedBadge />}
          <RatingBadge average={doctor.rating_average} count={doctor.review_count} />
        </div>
        {doctor.specialty && (
          <p className="truncate font-medium text-brand-700">
            {doctor.specialty}
            {doctor.sub_specialty && <span className="font-normal text-slate-600"> · {doctor.sub_specialty}</span>}
          </p>
        )}
        {doctor.qualifications && <p className="truncate text-sm text-slate-600">{doctor.qualifications}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
          {place && <span className="truncate">{place}</span>}
          {doctor.distance_km != null && <span>{doctor.distance_km < 1 ? "under 1 km away" : `${doctor.distance_km.toFixed(1)} km away`}</span>}
          {doctor.experience_years !== null && <span>{doctor.experience_years} years experience</span>}
          {fee && (
            <span className="font-semibold text-ink">
              {fee}
              {matched && <span className="font-normal text-slate-500"> · {VISIT_LABELS[matched.type].toLowerCase()}</span>}
            </span>
          )}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {types.map((t) => (
            <TypeBadge key={t} type={t} />
          ))}
        </div>
        <div className="mt-2">
          <NextAvailableLine doctor={doctor} />
        </div>
      </div>
      <div className="flex shrink-0 flex-row gap-2 sm:flex-col">
        <ButtonLink href={bookHref} variant="accent">
          Book appointment
        </ButtonLink>
        <ButtonLink href={`/doctors/${doctor.id}`} variant="secondary">
          View profile
        </ButtonLink>
      </div>
    </div>
  );
}
