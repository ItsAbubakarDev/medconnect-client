"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import type { MouseEvent, ReactNode, RefObject } from "react";

import { useFocusTrap } from "@/lib/use-focus-trap";

import { cx } from "./cx";
import { IconButton } from "./primitives";

/*
 * One modal shell for the whole app (confirmations, forms, viewers, drawers), so every
 * overlay fits a phone, traps focus, closes on Escape and gives focus back where it was.
 *
 * `DialogShell` is the visual layer only — for components that already manage their own
 * keyboard behaviour (ConfirmDialog, EntryDialog …). `Dialog` and `Drawer` add the behaviour.
 *
 * They render at the end of <body>, wherever they're used: `fixed` means "fixed to the screen"
 * only until some ancestor has a backdrop-filter or transform, and then it means "fixed to that
 * ancestor". The header is blurred, so a dialog opened from it was squeezed into the header.
 */

/** Puts an overlay at the end of <body>. (Overlays only ever open in the browser.) */
function toBody(overlay: ReactNode) {
  return typeof document === "undefined" ? null : createPortal(overlay, document.body);
}

let locks = 0;
/** The page's own overflow, from before the first of the open overlays locked it. */
let unlocked = "";
/**
 * Stops the page behind an overlay from scrolling. Works with stacked overlays, whichever
 * order they close in: logging out from the phone menu closes the menu and the question over
 * it together.
 */
export function useLockBodyScroll(active = true) {
  useEffect(() => {
    if (!active) return;
    if (locks === 0) unlocked = document.body.style.overflow;
    locks += 1;
    document.body.style.overflow = "hidden";
    return () => {
      locks -= 1;
      if (locks === 0) document.body.style.overflow = unlocked;
    };
  }, [active]);
}

/** Escape closes (unless busy); on unmount focus returns to whatever opened the overlay. */
export function useOverlayBehaviour({
  panel,
  onClose,
  busy = false,
  initialFocus,
}: {
  panel: RefObject<HTMLElement | null>;
  onClose: () => void;
  busy?: boolean;
  initialFocus?: RefObject<HTMLElement | null>;
}) {
  useFocusTrap(panel);
  useLockBodyScroll();
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    onCloseRef.current = onClose;
    busyRef.current = busy;
  });
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const target = initialFocus?.current ?? panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current;
    target?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busyRef.current) {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once when the overlay opens
  }, []);
}

const panelSizes = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-md",
  lg: "sm:max-w-lg",
  xl: "sm:max-w-2xl",
  "2xl": "sm:max-w-4xl",
  full: "sm:max-w-[calc(100vw-3rem)]",
};

export type DialogSize = keyof typeof panelSizes;

/**
 * Backdrop + centred panel. On phones the panel is a bottom sheet with rounded top corners;
 * from `sm` it's centred. The panel scrolls inside itself, so it never overflows the screen.
 */
export function DialogShell({
  panelRef,
  children,
  size = "md",
  role = "dialog",
  labelledBy,
  describedBy,
  onBackdrop,
  className = "",
  panelClassName = "",
  padded = true,
}: {
  panelRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
  size?: DialogSize;
  role?: "dialog" | "alertdialog";
  labelledBy?: string;
  describedBy?: string;
  /** Called on a press on the backdrop (not on the panel). */
  onBackdrop?: (e: MouseEvent<HTMLDivElement>) => void;
  className?: string;
  panelClassName?: string;
  padded?: boolean;
}) {
  return toBody(
    <div
      className={cx("fixed inset-0 z-(--z-modal) flex items-end justify-center bg-ink/50 backdrop-blur-[2px] animate-fade-in sm:items-center sm:p-4", className)}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onBackdrop?.(e);
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        className={cx(
          "relative flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-t-card bg-surface shadow-overlay outline-none animate-slide-in-up sm:max-h-[calc(100dvh-2rem)] sm:rounded-card sm:animate-pop-in",
          panelSizes[size],
          padded && "p-5 sm:p-6",
          panelClassName,
        )}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
  );
}

/** A complete modal: title bar with close button, scrolling body, optional footer. */
export function Dialog({
  title,
  description,
  children,
  footer,
  onClose,
  size = "md",
  role = "dialog",
  busy = false,
  closeOnBackdrop = true,
  hideClose = false,
  initialFocus,
  bodyClassName = "",
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  size?: DialogSize;
  role?: "dialog" | "alertdialog";
  /** While true, Escape, the backdrop and the close button do nothing. */
  busy?: boolean;
  closeOnBackdrop?: boolean;
  hideClose?: boolean;
  initialFocus?: RefObject<HTMLElement | null>;
  bodyClassName?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useOverlayBehaviour({ panel, onClose, busy, initialFocus });
  return (
    <DialogShell
      panelRef={panel}
      size={size}
      role={role}
      labelledBy={`${id}-title`}
      describedBy={description ? `${id}-desc` : undefined}
      onBackdrop={() => closeOnBackdrop && !busy && onClose()}
      padded={false}
    >
      <div className="flex items-start gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-title`} className="text-h4 text-ink">
            {title}
          </h2>
          {description && (
            <p id={`${id}-desc`} className="mt-0.5 text-sm text-slate-600">
              {description}
            </p>
          )}
        </div>
        {!hideClose && (
          <IconButton label="Close" size="sm" onClick={onClose} disabled={busy} className="-mr-2 -mt-1 text-slate-500">
            <X aria-hidden />
          </IconButton>
        )}
      </div>
      <div className={cx("min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6", bodyClassName)}>{children}</div>
      {footer && <div className="flex flex-col-reverse gap-2 border-t border-line bg-surface-tint px-5 py-4 sm:flex-row sm:justify-end sm:px-6">{footer}</div>}
    </DialogShell>
  );
}

/** A panel sliding in from the side (filters, menus) or from the bottom (phone sheets). */
export function Drawer({
  title,
  children,
  footer,
  onClose,
  side = "right",
  busy = false,
  widthClassName = "sm:max-w-md",
  hideTitle = false,
  initialFocus,
}: {
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  side?: "left" | "right" | "bottom";
  busy?: boolean;
  widthClassName?: string;
  /** Keep the title for screen readers only. */
  hideTitle?: boolean;
  initialFocus?: RefObject<HTMLElement | null>;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useOverlayBehaviour({ panel, onClose, busy, initialFocus });
  const place = {
    right: "inset-y-0 right-0 h-dvh w-full animate-slide-in-right",
    left: "inset-y-0 left-0 h-dvh w-full animate-slide-in-right [animation-direction:reverse]",
    bottom: "inset-x-0 bottom-0 max-h-[85dvh] w-full rounded-t-card animate-slide-in-up",
  }[side];
  return toBody(
    <div
      className="fixed inset-0 z-(--z-modal) bg-ink/50 backdrop-blur-[2px] animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        className={cx("fixed flex flex-col bg-surface shadow-overlay outline-none", place, side !== "bottom" && widthClassName)}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className={cx("flex items-center gap-3 border-b border-line px-4 py-3 sm:px-5", hideTitle && "border-b-0 py-2")}>
          {side === "bottom" && <span aria-hidden className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-line-strong" />}
          <h2 id={`${id}-title`} className={cx("min-w-0 flex-1 text-h4 text-ink", hideTitle && "sr-only")}>
            {title}
          </h2>
          <IconButton label="Close" size="sm" onClick={onClose} disabled={busy} className="ml-auto text-slate-500">
            <X aria-hidden />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">{children}</div>
        {footer && <div className="flex gap-2 border-t border-line bg-surface-tint px-4 py-3 pb-[calc(0.75rem+var(--safe-bottom))] sm:px-5">{footer}</div>}
      </div>
    </div>,
  );
}
