"use client";

import Link from "next/link";
import { Briefcase, CalendarX, Clock, GraduationCap, MapPin, Navigation, ShieldCheck, Video } from "lucide-react";
import type { ReactNode } from "react";

import { API_URL } from "@/lib/api";
import { VISIT_LABELS } from "@/lib/discovery";
import { clinicNow, formatFee, formatNextAvailable, initials, windowText, doctorName } from "@/lib/format";
import type { DoctorPublic } from "@/lib/types";
import { useNow } from "@/lib/use-now";

import { RatingBadge } from "./rating";
import { TypeBadge } from "./status-badge";
import { Avatar, Badge, ButtonLink, Card, cx } from "./ui";

/** "Next available: Tomorrow, 10:00 AM" or "No availability in the next 4 weeks". */
export function NextAvailableLine({ doctor, className = "" }: { doctor: DoctorPublic; className?: string }) {
  const now = useNow();
  if (now === null) return null;
  if (!doctor.next_available) {
    return (
      <p className={cx("flex items-center gap-1.5 text-sm text-slate-500", className)}>
        <CalendarX className="size-4 shrink-0" aria-hidden />
        <span>No availability in the next {windowText(doctor.booking_window_days)}</span>
      </p>
    );
  }
  return (
    <p className={cx("flex items-center gap-1.5 text-sm text-success-700", className)}>
      <Clock className="size-4 shrink-0" aria-hidden />
      <span>
        <span className="font-semibold">Next available:</span> {formatNextAvailable(doctor.next_available, clinicNow(now).date)}
      </span>
    </p>
  );
}

export function OnlineBadge() {
  return (
    <Badge tone="info" icon={<Video aria-hidden />}>
      Online consultation
    </Badge>
  );
}

/** Hamara Doctor checked this doctor's registration on the PMDC register before listing them. */
export function VerifiedBadge() {
  return (
    <Badge tone="success" icon={<ShieldCheck aria-hidden />} title="Hamara Doctor checked this doctor's registration with the Pakistan Medical & Dental Council">
      PMDC verified
    </Badge>
  );
}

const photoSizes = { md: "size-12", lg: "size-20", xl: "size-28 sm:size-32" };

/** The doctor's photo (public), or their initials. Sizes match the kit's Avatar. */
export function DoctorPhoto({ doctor, size = "md" }: { doctor: Pick<DoctorPublic, "full_name" | "profile_image_url">; size?: "md" | "lg" | "xl" }) {
  if (doctor.profile_image_url) {
    // eslint-disable-next-line @next/next/no-img-element -- served by the API proxy, already resized
    return <img src={`${API_URL}${doctor.profile_image_url}`} alt="" className={cx("shrink-0 rounded-full object-cover shadow-card ring-2 ring-white", photoSizes[size])} />;
  }
  return <Avatar text={initials(doctor.full_name)} size={size} />;
}

function Meta({ icon, children, className = "" }: { icon: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cx("flex min-w-0 items-start gap-1.5 text-sm text-slate-600 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-slate-400", className)}>
      {icon}
      <span className="min-w-0 break-words">{children}</span>
    </span>
  );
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
  const profileHref = `/doctors/${doctor.id}`;
  const bookHref = matched ? `${profileHref}?practice=${matched.practice_id}&type=${matched.type}#book` : `${profileHref}#book`;
  const videoOption = doctor.options?.find((o) => o.type === "video") ?? null;
  const offersVideo = types.includes("video");
  const videoHref = videoOption ? `${profileHref}?practice=${videoOption.practice_id}&type=video#book` : `${profileHref}?type=video#book`;
  const distance = doctor.distance_km != null ? (doctor.distance_km < 1 ? "Under 1 km away" : `${doctor.distance_km.toFixed(1)} km away`) : null;

  return (
    <Card as="article" interactive padding="sm" className="sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {/* avatar | details */}
        <div className="flex min-w-0 flex-1 gap-4">
          <DoctorPhoto doctor={doctor} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Link href={profileHref} className="text-h4 min-w-0 break-words text-ink hover:text-brand-700">
                {name}
              </Link>
              {doctor.pmdc_verified && <VerifiedBadge />}
            </div>
            {doctor.specialty && (
              <p className="mt-0.5 break-words font-medium text-brand-700">
                {doctor.specialty}
                {doctor.sub_specialty && <span className="font-normal text-slate-600"> · {doctor.sub_specialty}</span>}
              </p>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="whitespace-nowrap">
                <RatingBadge average={doctor.rating_average} count={doctor.review_count} />
              </span>
              {doctor.experience_years !== null && (
                <Meta icon={<Briefcase aria-hidden />}>{doctor.experience_years} years experience</Meta>
              )}
            </div>

            <div className="mt-3 grid gap-1.5">
              {doctor.qualifications && <Meta icon={<GraduationCap aria-hidden />}>{doctor.qualifications}</Meta>}
              {place && <Meta icon={<MapPin aria-hidden />}>{place}</Meta>}
              {distance && <Meta icon={<Navigation aria-hidden />}>{distance}</Meta>}
            </div>

            {types.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {types.map((t) => (
                  <TypeBadge key={t} type={t} />
                ))}
              </div>
            )}

            <NextAvailableLine doctor={doctor} className="mt-3" />
          </div>
        </div>

        {/* fee + actions */}
        <div className="flex shrink-0 flex-col gap-3 border-t border-line pt-4 sm:w-48 sm:border-t-0 sm:border-s sm:ps-5 sm:pt-0">
          {fee && (
            <p className="min-w-0">
              <span className="block text-xl font-bold leading-tight text-ink">{fee}</span>
              <span className="block text-xs text-slate-500">{matched ? VISIT_LABELS[matched.type] : "Consultation fee"}</span>
            </p>
          )}
          <div className="flex flex-col gap-2">
            <ButtonLink href={bookHref} variant="accent" className="w-full">
              Book appointment
            </ButtonLink>
            {offersVideo ? (
              <ButtonLink href={videoHref} variant="secondary" className="w-full" icon={<Video aria-hidden />}>
                Video consultation
              </ButtonLink>
            ) : (
              <ButtonLink href={profileHref} variant="secondary" className="w-full">
                View profile
              </ButtonLink>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
