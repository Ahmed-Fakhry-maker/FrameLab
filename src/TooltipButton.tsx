import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { ButtonHTMLAttributes } from "react";
import { createPortal } from "react-dom";

// Keep the button in its existing layout; only the description leaves the panel.
export function TooltipButton({
  title,
  children,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  onPointerDownCapture,
  onDragStartCapture,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { title: string }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);

  const cancelTimer = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };
  const dismiss = () => {
    cancelTimer();
    setOpen(false);
  };
  const leave = () => {
    cancelTimer();
    // Allow the pointer to cross the gap to read the tooltip itself.
    timer.current = setTimeout(() => {
      if (!button.current?.matches(":focus-visible")) setOpen(false);
    }, 120);
  };

  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current);
  }, []);

  useLayoutEffect(() => {
    if (!open || !button.current || !tooltip.current) return;
    const anchor = button.current.getBoundingClientRect();
    const bubble = tooltip.current.getBoundingClientRect();
    const margin = 8;
    const gap = 8;
    const below = innerHeight - anchor.bottom - gap - margin;
    const above = anchor.top - gap - margin;
    const preferAbove = button.current.classList.contains("tooltip-up");
    const placeAbove = preferAbove
      ? above >= bubble.height || above > below
      : below < bubble.height && above > below;
    const left = Math.max(margin, Math.min(
      anchor.left + (anchor.width - bubble.width) / 2,
      innerWidth - bubble.width - margin,
    ));
    const top = Math.max(margin, Math.min(
      placeAbove ? anchor.top - gap - bubble.height : anchor.bottom + gap,
      innerHeight - bubble.height - margin,
    ));
    Object.assign(tooltip.current.style, {
      left: `${left}px`, top: `${top}px`, visibility: "visible",
    });
  }, [open, title]);

  useEffect(() => {
    if (!open) return;
    const hide = () => {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        hide();
      }
    };
    const scroll = (event: Event) => {
      if (!tooltip.current?.contains(event.target as Node)) hide();
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", hide);
    window.addEventListener("blur", hide);
    window.addEventListener("pointerdown", hide, true);
    window.addEventListener("dragstart", hide, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", hide);
      window.removeEventListener("blur", hide);
      window.removeEventListener("pointerdown", hide, true);
      window.removeEventListener("dragstart", hide, true);
    };
  }, [open]);

  return <>
    <button
      {...props}
      ref={button}
      aria-label={props["aria-label"] ?? title}
      aria-describedby={[props["aria-describedby"], open ? id : null].filter(Boolean).join(" ") || undefined}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        if (event.pointerType === "touch" || props.disabled) return;
        cancelTimer();
        timer.current = setTimeout(() => {
          if (button.current?.matches(":hover") && !button.current.closest("[inert]"))
            setOpen(true);
        }, 350);
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event);
        leave();
      }}
      onFocus={(event) => {
        onFocus?.(event);
        if (event.currentTarget.matches(":focus-visible")) {
          cancelTimer();
          setOpen(true);
        }
      }}
      onBlur={(event) => {
        onBlur?.(event);
        dismiss();
      }}
      onPointerDownCapture={(event) => {
        onPointerDownCapture?.(event);
        dismiss();
      }}
      onDragStartCapture={(event) => {
        onDragStartCapture?.(event);
        dismiss();
      }}
    >{children}</button>
    {open && !props.disabled && createPortal(
      <div
        ref={tooltip}
        id={id}
        role="tooltip"
        className="tooltip"
        onPointerEnter={cancelTimer}
        onPointerLeave={leave}
      >{title}</div>,
      document.body,
    )}
  </>;
}
