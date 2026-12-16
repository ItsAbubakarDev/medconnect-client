"use client";

import Link from "next/link";
import { Check, Eye, EyeOff, Loader2, X } from "lucide-react";
import { useId, useState } from "react";
import type { ComponentProps, ReactNode } from "react";

/*
 * Core primitives of the Hamara Doctor kit. Every colour, radius and shadow comes from the
 * tokens in app/globals.css. Interactive elements are at least 44px tall at md size so
 * they're comfortable to tap; `sm` is for dense rows and is still 40px.
 */

import { cx, focusRing } from "./cx";

/* ------------------------------------------------------------------ Buttons */

const buttonVariants = {
  primary: "bg-brand-700 text-white shadow-card hover:bg-brand-800 active:bg-brand-900",
  accent: "bg-accent-600 text-white shadow-card hover:bg-accent-700 active:bg-accent-800", // booking CTA only
  secondary: "border border-line-strong bg-surface text-ink shadow-card hover:bg-surface-tint hover:border-slate-400 active:bg-slate-100",
  outline: "border border-brand-300 bg-surface text-brand-800 hover:bg-brand-50 active:bg-brand-100",
  danger: "border border-danger-200 bg-surface text-danger-700 hover:bg-danger-50 active:bg-danger-100",
  ghost: "text-brand-700 hover:bg-brand-50 active:bg-brand-100",
  subtle: "bg-slate-100 text-ink hover:bg-slate-200 active:bg-slate-300",
};

const buttonSizes = {
  sm: "min-h-10 px-3 text-sm gap-1.5 [&_svg]:size-4",
  md: "min-h-11 px-4 text-sm gap-2 [&_svg]:size-4.5",
  lg: "min-h-12 px-6 text-base gap-2 [&_svg]:size-5",
};

export type ButtonVariant = keyof typeof buttonVariants;
export type ButtonSize = keyof typeof buttonSizes;

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", extra = "") {
  return cx(
    "inline-flex items-center justify-center rounded-field font-semibold whitespace-nowrap transition-colors duration-150 select-none",
    "disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-progress",
    focusRing,
    buttonVariants[variant],
    buttonSizes[size],
    extra,
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return <Loader2 aria-hidden className={cx("animate-spin", className)} />;
}

type ButtonExtras = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, sets aria-busy and disables the button. */
  loading?: boolean;
  /** Icon before the label (a lucide icon element). */
  icon?: ReactNode;
  /** Icon after the label. */
  trailingIcon?: ReactNode;
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  loading = false,
  icon,
  trailingIcon,
  disabled,
  children,
  ...props
}: ComponentProps<"button"> & ButtonExtras) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner /> : icon}
      {children}
      {!loading && trailingIcon}
    </button>
  );
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className = "",
  icon,
  trailingIcon,
  children,
  ...props
}: ComponentProps<typeof Link> & Omit<ButtonExtras, "loading">) {
  return (
    <Link className={buttonClass(variant, size, className)} {...props}>
      {icon}
      {children}
      {trailingIcon}
    </Link>
  );
}

/** A square button that only shows an icon. `label` is required and read by screen readers. */
export function IconButton({
  label,
  variant = "ghost",
  size = "md",
  className = "",
  type = "button",
  children,
  ...props
}: Omit<ComponentProps<"button">, "children"> & { label: string; variant?: ButtonVariant; size?: "sm" | "md"; children: ReactNode }) {
  const dims = size === "sm" ? "size-10 [&_svg]:size-4.5" : "size-11 [&_svg]:size-5";
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-field transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50",
        focusRing,
        buttonVariants[variant],
        dims,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------- Fields */

export const fieldBase = cx(
  "block w-full min-h-11 rounded-field border border-line-strong bg-surface px-3.5 py-2.5 text-base text-ink shadow-[inset_0_1px_2px_rgb(15_23_42/0.03)]",
  "placeholder:text-slate-400 transition-colors duration-150 hover:border-slate-400",
  "focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/25",
  "disabled:cursor-not-allowed disabled:bg-surface-tint disabled:text-slate-500",
  "aria-invalid:border-danger-500 aria-invalid:ring-2 aria-invalid:ring-danger-500/20",
);

type FieldState = { invalid?: boolean };

export function Input({ invalid, className = "", ...props }: ComponentProps<"input"> & FieldState) {
  return <input aria-invalid={invalid || undefined} {...props} className={cx(fieldBase, className)} />;
}

export function Select({ invalid, className = "", ...props }: ComponentProps<"select"> & FieldState) {
  return (
    <select
      aria-invalid={invalid || undefined}
      {...props}
      className={cx(
        fieldBase,
        "appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%2364748b%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:16px_16px] bg-[position:right_0.75rem_center] bg-no-repeat pr-10",
        className,
      )}
    />
  );
}

export function Textarea({ invalid, className = "", ...props }: ComponentProps<"textarea"> & FieldState) {
  return <textarea aria-invalid={invalid || undefined} {...props} className={cx(fieldBase, "min-h-24 leading-relaxed", className)} />;
}

/** A password field with a show/hide toggle. */
export function PasswordInput({ className = "", invalid, ...props }: Omit<ComponentProps<"input">, "type"> & FieldState) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input type={shown ? "text" : "password"} invalid={invalid} className={cx("pr-12", className)} {...props} />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? "Hide password" : "Show password"}
        aria-pressed={shown}
        className={cx("absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-field text-slate-500 hover:text-ink", focusRing)}
      >
        {shown ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
      </button>
    </div>
  );
}

/** A checkbox with its label as one comfortable tap row. */
export function Checkbox({ label, hint, className = "", id, ...props }: Omit<ComponentProps<"input">, "type"> & { label: ReactNode; hint?: ReactNode }) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <label htmlFor={inputId} className={cx("flex min-h-11 cursor-pointer items-start gap-3 py-1.5 text-sm text-ink has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60", className)}>
      <input id={inputId} type="checkbox" className="mt-0.5 size-5 shrink-0 rounded border-line-strong" {...props} />
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
    </label>
  );
}

export function Radio({ label, hint, className = "", id, ...props }: Omit<ComponentProps<"input">, "type"> & { label: ReactNode; hint?: ReactNode }) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <label htmlFor={inputId} className={cx("flex min-h-11 cursor-pointer items-start gap-3 py-1.5 text-sm text-ink has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60", className)}>
      <input id={inputId} type="radio" className="mt-0.5 size-5 shrink-0" {...props} />
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
    </label>
  );
}

/** Label above the control, optional hint below, and an inline error message. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  optional,
  children,
  className = "",
}: {
  label: ReactNode;
  htmlFor: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  /** Shows "(optional)" next to the label. */
  optional?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-sm font-semibold text-ink">
        {label}
        {required && (
          <span className="text-danger-600" aria-hidden>
            {" "}
            *
          </span>
        )}
        {optional && <span className="font-normal text-slate-500"> (optional)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="flex items-start gap-1.5 text-sm text-danger-700">
          <X className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : (
        hint && <p className="text-xs text-slate-500">{hint}</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Surfaces */

export function Container({ className = "", children, size = "default" }: { className?: string; children: ReactNode; size?: "default" | "narrow" | "wide" }) {
  const max = size === "narrow" ? "max-w-3xl" : size === "wide" ? "max-w-[96rem]" : "max-w-7xl";
  return <div className={cx("mx-auto w-full px-4 sm:px-6 lg:px-8", max, className)}>{children}</div>;
}

export function Card({
  className = "",
  children,
  as: Tag = "div",
  padding = "md",
  interactive = false,
}: {
  className?: string;
  children: ReactNode;
  as?: "div" | "section" | "article" | "li";
  padding?: "none" | "sm" | "md" | "lg";
  /** Hover lift for cards that are links or buttons. */
  interactive?: boolean;
}) {
  const pad = { none: "", sm: "p-4", md: "p-5 sm:p-6", lg: "p-6 sm:p-8" }[padding];
  return (
    <Tag
      className={cx(
        "rounded-card border border-line bg-surface shadow-card",
        interactive && "transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-raised",
        pad,
        className,
      )}
    >
      {children}
    </Tag>
  );
}

const badgeTones = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-200",
  brand: "bg-brand-50 text-brand-800 ring-brand-200",
  accent: "bg-accent-50 text-accent-800 ring-accent-200",
  success: "bg-success-50 text-success-800 ring-success-200",
  warning: "bg-warning-50 text-warning-800 ring-warning-200",
  danger: "bg-danger-50 text-danger-700 ring-danger-200",
  info: "bg-info-50 text-info-800 ring-info-200",
  violet: "bg-violet-50 text-violet-800 ring-violet-200",
  dark: "bg-ink text-white ring-ink",
};

export type BadgeTone = keyof typeof badgeTones;

/** Small status pill. Use `icon` for a lucide icon so the state isn't conveyed by colour alone. */
export function Badge({
  tone = "neutral",
  size = "sm",
  icon,
  className = "",
  children,
  title,
}: {
  tone?: BadgeTone;
  size?: "sm" | "md";
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cx(
        "inline-flex items-center gap-1 rounded-pill font-semibold whitespace-nowrap ring-1 ring-inset",
        size === "sm" ? "px-2.5 py-0.5 text-xs [&_svg]:size-3.5" : "px-3 py-1 text-sm [&_svg]:size-4",
        badgeTones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

/** Removable filter chip (or a link chip when `href` is given). */
export function Chip({
  children,
  onRemove,
  href,
  active = false,
  icon,
  className = "",
  removeLabel = "Remove",
}: {
  children: ReactNode;
  onRemove?: () => void;
  href?: string;
  active?: boolean;
  icon?: ReactNode;
  className?: string;
  removeLabel?: string;
}) {
  const base = cx(
    "inline-flex min-h-10 items-center gap-1.5 rounded-pill border px-3.5 text-sm font-medium transition-colors duration-150",
    active ? "border-brand-600 bg-brand-50 text-brand-900" : "border-line-strong bg-surface text-ink hover:border-brand-400 hover:bg-brand-50",
    "[&_svg]:size-4",
    className,
  );
  if (href) {
    return (
      <Link href={href} className={cx(base, focusRing)}>
        {icon}
        {children}
      </Link>
    );
  }
  return (
    <span className={base}>
      {icon}
      {children}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`${removeLabel}: ${typeof children === "string" ? children : ""}`.trim()}
          className={cx("-mr-2.5 ml-0.5 flex size-9 items-center justify-center rounded-full text-slate-500 hover:bg-brand-100 hover:text-ink", focusRing)}
        >
          <X aria-hidden />
        </button>
      )}
    </span>
  );
}

const avatarSizes = {
  xs: "size-8 text-xs",
  sm: "size-10 text-sm",
  md: "size-12 text-base",
  lg: "size-20 text-2xl",
  xl: "size-28 text-3xl sm:size-32",
};

/** Initials on a tinted circle, or a photo when `src` is given. Decorative by default. */
export function Avatar({
  text,
  src,
  alt = "",
  size = "md",
  className = "",
  tone = "brand",
}: {
  text: string;
  src?: string | null;
  alt?: string;
  size?: keyof typeof avatarSizes;
  className?: string;
  tone?: "brand" | "accent" | "neutral";
}) {
  const tones = { brand: "bg-brand-100 text-brand-800", accent: "bg-accent-100 text-accent-800", neutral: "bg-slate-200 text-slate-700" };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- served by the API proxy, already resized
    return <img src={src} alt={alt} className={cx("shrink-0 rounded-full object-cover ring-2 ring-white shadow-card", avatarSizes[size], className)} />;
  }
  return (
    <div className={cx("flex shrink-0 select-none items-center justify-center rounded-full font-bold ring-2 ring-white shadow-card", tones[tone], avatarSizes[size], className)} aria-hidden>
      {text}
    </div>
  );
}

/* ------------------------------------------------------------ Choice controls */

/** A row of mutually exclusive options (e.g. Any / In-clinic / Video). */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
  className = "",
}: {
  options: { value: T; label: ReactNode; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cx("inline-flex max-w-full flex-wrap gap-1 rounded-field border border-line bg-surface-tint p-1", className)}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={selected}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cx(
              "rounded-[calc(var(--radius-field)-2px)] font-medium transition-colors duration-150 disabled:opacity-50",
              size === "sm" ? "min-h-8 px-3 text-sm" : "min-h-9 px-3.5 text-sm",
              selected ? "bg-brand-700 text-white shadow-card" : "text-slate-700 hover:bg-white hover:text-ink",
              focusRing,
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** A card that is a radio/checkbox: selected state is a brand ring plus a check mark. */
export function SelectableCard({
  selected,
  children,
  className = "",
  input,
  disabled,
}: {
  selected: boolean;
  children: ReactNode;
  className?: string;
  /** The hidden input (radio or checkbox) that makes it accessible. */
  input: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label
      className={cx(
        "relative flex min-h-11 cursor-pointer items-start gap-3 rounded-card-sm border bg-surface p-4 transition-[border-color,box-shadow,background-color] duration-150",
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-600",
        selected ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-line hover:border-brand-300 hover:bg-surface-tint",
        disabled && "cursor-not-allowed opacity-60",
        className,
      )}
    >
      <span className="sr-only">{input}</span>
      <span
        aria-hidden
        className={cx(
          "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
          selected ? "border-brand-600 bg-brand-600 text-white" : "border-line-strong bg-white",
        )}
      >
        {selected && <Check className="size-3.5" strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}
