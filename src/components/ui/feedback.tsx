"use client";

import Link from "next/link";
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, Info, RefreshCw, XCircle } from "lucide-react";
import type { ReactNode } from "react";

import { Illustration } from "../illustrations";
import type { IllustrationName } from "../illustrations";
import { cx } from "./cx";
import { Button, Container } from "./primitives";

/* ------------------------------------------------------------------ Alerts */

const alertTones = {
  success: { box: "border-success-200 bg-success-50 text-success-800", icon: CheckCircle2, iconClass: "text-success-600" },
  error: { box: "border-danger-200 bg-danger-50 text-danger-800", icon: XCircle, iconClass: "text-danger-600" },
  info: { box: "border-brand-200 bg-brand-50 text-brand-900", icon: Info, iconClass: "text-brand-700" },
  warning: { box: "border-warning-200 bg-warning-50 text-warning-800", icon: AlertTriangle, iconClass: "text-warning-600" },
};

export function Alert({
  tone = "info",
  title,
  children,
  action,
  className = "",
}: {
  tone?: keyof typeof alertTones;
  title?: ReactNode;
  children?: ReactNode;
  /** A button or link shown under the message. */
  action?: ReactNode;
  className?: string;
}) {
  const { box, icon: Icon, iconClass } = alertTones[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cx("flex gap-3 rounded-card-sm border px-4 py-3 text-sm", box, className)}>
      <Icon className={cx("mt-0.5 size-5 shrink-0", iconClass)} aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="[&_a]:font-semibold [&_a]:underline">{children}</div>}
        {action && <div className="pt-1">{action}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Page headings */

export function BackLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={cx("inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800 hover:underline", className)}>
      <ArrowLeft className="size-4" aria-hidden />
      {children}
    </Link>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
  back,
  className = "",
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
  back?: { href: string; label: string };
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        {back && (
          <div className="mb-2">
            <BackLink href={back.href}>{back.label}</BackLink>
          </div>
        )}
        {eyebrow && <p className="text-eyebrow mb-1 text-brand-700">{eyebrow}</p>}
        <h1 className="text-h2">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Section title with an optional "See all" link on the right. */
export function SectionHeading({
  title,
  subtitle,
  more,
  as: Tag = "h2",
  size = "md",
  className = "",
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  more?: { href: string; label: string };
  as?: "h2" | "h3";
  size?: "md" | "lg";
  className?: string;
}) {
  return (
    <div className={cx("flex items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        <Tag className={size === "lg" ? "text-h2" : "text-h3"}>{title}</Tag>
        {subtitle && <p className="mt-1 text-slate-600">{subtitle}</p>}
      </div>
      {more && (
        <Link href={more.href} className="inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-field text-sm font-semibold text-brand-700 hover:underline">
          {more.label}
        </Link>
      )}
    </div>
  );
}

/* ----------------------------------------------------------- Empty / error */

export function EmptyState({
  title,
  children,
  illustration = "empty",
  action,
  compact = false,
  className = "",
}: {
  title: ReactNode;
  children?: ReactNode;
  /** An illustration name from the kit, a custom node, or `null` for none. */
  illustration?: IllustrationName | ReactNode | null;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  const art = typeof illustration === "string" ? <Illustration name={illustration as IllustrationName} className={compact ? "h-24" : "h-36 sm:h-44"} /> : illustration;
  return (
    <div className={cx("flex flex-col items-center rounded-card border border-dashed border-line-strong bg-surface-tint px-6 text-center", compact ? "py-8" : "py-12", className)}>
      {art && <div className="mb-4">{art}</div>}
      <p className="text-h4 text-ink">{title}</p>
      {children && <div className="mt-1.5 max-w-md text-sm text-slate-600">{children}</div>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Something went wrong, with a retry button. */
export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  retrying = false,
  className = "",
}: {
  title?: ReactNode;
  message?: ReactNode;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}) {
  return (
    <div role="alert" className={cx("flex flex-col items-center rounded-card border border-danger-200 bg-danger-50 px-6 py-10 text-center", className)}>
      <XCircle className="size-10 text-danger-600" aria-hidden />
      <p className="mt-3 text-h4 text-danger-800">{title}</p>
      {message && <p className="mt-1 max-w-md text-sm text-danger-800/80">{message}</p>}
      {onRetry && (
        <Button variant="secondary" className="mt-5" onClick={onRetry} loading={retrying} icon={<RefreshCw aria-hidden />}>
          Try again
        </Button>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- Skeletons */

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={cx("skeleton", className)} aria-hidden />;
}

export function SkeletonText({ lines = 3, className = "" }: { lines?: number; className?: string }) {
  return (
    <div className={cx("space-y-2", className)} aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton h-3.5" style={{ width: `${i === lines - 1 ? 55 : 85 + ((i * 7) % 15)}%` }} />
      ))}
    </div>
  );
}

/** A card-shaped placeholder: avatar, title lines and two buttons. Matches DoctorCard's shape. */
export function SkeletonCard({ className = "" }: { className?: string }) {
  return (
    <div className={cx("flex gap-4 rounded-card border border-line bg-surface p-5", className)} aria-hidden>
      <div className="skeleton size-14 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="skeleton h-4 w-2/5" />
        <div className="skeleton h-3.5 w-1/4" />
        <div className="skeleton h-3.5 w-3/5" />
        <div className="flex gap-2 pt-1">
          <div className="skeleton h-6 w-20 rounded-pill" />
          <div className="skeleton h-6 w-16 rounded-pill" />
        </div>
      </div>
      <div className="hidden w-36 shrink-0 space-y-2 sm:block">
        <div className="skeleton h-11" />
        <div className="skeleton h-11" />
      </div>
    </div>
  );
}

export function SkeletonList({ count = 3, className = "" }: { count?: number; className?: string }) {
  return (
    <div className={cx("grid gap-4", className)} role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

/** Whole-page placeholder while the first data loads. */
export function PageLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <Container className="py-10" >
      <div role="status" aria-live="polite">
        <span className="sr-only">{label}</span>
        <div className="skeleton h-8 w-56" />
        <div className="skeleton mt-3 h-4 w-80 max-w-full" />
        <div className="mt-8 grid gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    </Container>
  );
}

/** Inline placeholder for a block that's loading inside an already rendered page. */
export function BlockLoading({ label = "Loading…", lines = 3, className = "" }: { label?: string; lines?: number; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={className}>
      <span className="sr-only">{label}</span>
      <SkeletonText lines={lines} />
    </div>
  );
}

/* ------------------------------------------------------------------ Stepper */

/** "Select slot → Patient details → Confirm". `current` is 0-based; earlier steps show a check. */
export function Stepper({ steps, current, className = "" }: { steps: string[]; current: number; className?: string }) {
  return (
    <ol className={cx("grid", className)} style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }} aria-label="Progress">
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className="flex min-w-0 flex-col items-center" aria-current={active ? "step" : undefined}>
            <span className="flex w-full items-center">
              <span aria-hidden className={cx("h-0.5 flex-1 rounded", i === 0 ? "invisible" : done || active ? "bg-brand-600" : "bg-line")} />
              <span
                className={cx(
                  "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-2 ring-inset transition-colors duration-150",
                  done ? "bg-brand-700 text-white ring-brand-700" : active ? "bg-brand-50 text-brand-800 ring-brand-600" : "bg-white text-slate-500 ring-line-strong",
                )}
              >
                {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : i + 1}
              </span>
              <span aria-hidden className={cx("h-0.5 flex-1 rounded", i === steps.length - 1 ? "invisible" : done ? "bg-brand-600" : "bg-line")} />
            </span>
            <span className={cx("mt-1.5 max-w-full truncate px-0.5 text-center text-xs font-semibold [overflow-wrap:normal] sm:text-sm", active || done ? "text-ink" : "text-slate-500")}>
              {label}
              {done && <span className="sr-only"> (done)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------------------------------------------------------------- Stat card */

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "brand",
  href,
  loading = false,
  className = "",
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: "brand" | "accent" | "success" | "warning" | "info" | "neutral";
  href?: string;
  loading?: boolean;
  className?: string;
}) {
  const tones = {
    brand: "bg-brand-50 text-brand-700",
    accent: "bg-accent-50 text-accent-700",
    success: "bg-success-50 text-success-700",
    warning: "bg-warning-50 text-warning-700",
    info: "bg-info-50 text-info-700",
    neutral: "bg-slate-100 text-slate-600",
  };
  const body = (
    <>
      {icon && <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-card-sm [&_svg]:size-5", tones[tone])}>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-slate-600">{label}</span>
        {loading ? <span className="skeleton mt-1.5 block h-7 w-16" /> : <span className="block text-2xl font-bold leading-tight text-ink">{value}</span>}
        {hint && <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>}
      </span>
    </>
  );
  const base = cx("flex items-start gap-3 rounded-card border border-line bg-surface p-4 shadow-card", className);
  if (href) {
    return (
      <Link href={href} className={cx(base, "transition-[box-shadow,border-color] duration-200 hover:border-brand-300 hover:shadow-raised")}>
        {body}
      </Link>
    );
  }
  return <div className={base}>{body}</div>;
}
