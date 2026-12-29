// The line between the CV form and its pages, on screens wide enough to show both.
import { t } from "./i18n";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { FORM, PAGE, saveFormWidth } from "./cvGestures";

/** The line between the form and the pages. Drag it with a mouse or a finger, or move it with the arrow keys; a double click puts it back. */
export function FormDivider({ onWidth }: { onWidth: (width: number | null) => void }) {
  const self = useRef<HTMLDivElement>(null), [share, setShare] = useState<{ now: number; least: number; most: number } | null>(null), [dragging, setDragging] = useState(false);
  const measure = () => {
    const handle = self.current, editor = handle?.parentElement, form = editor?.querySelector(".cv-form");
    if (!handle || !editor || !form) return null;
    const box = form.getBoundingClientRect();
    return { width: box.width, total: editor.clientWidth, left: box.left < handle.getBoundingClientRect().left };
  };
  const fit = (width: number, total: number) => Math.round(Math.min(Math.max(width, FORM), Math.max(FORM, total - PAGE)));
  // How much of the editor the form takes, for screen readers.
  useEffect(() => {
    const editor = self.current?.parentElement, form = editor?.querySelector(".cv-form");
    if (!editor || !form) return;
    const watch = new ResizeObserver(() => {
      const total = editor.clientWidth;
      if (total) setShare({ now: Math.round(form.getBoundingClientRect().width / total * 100), least: Math.round(Math.min(FORM, total) / total * 100), most: Math.round(Math.max(FORM, total - PAGE) / total * 100) });
    });
    watch.observe(editor);
    watch.observe(form);
    return () => watch.disconnect();
  }, []);
  const set = (width: number | null, done: boolean) => { onWidth(width); if (done) saveFormWidth(width); };
  const down = (event: ReactPointerEvent<HTMLDivElement>) => {
    const at = measure();
    if (!at || event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget, from = event.clientX;
    let width = at.width;
    handle.setPointerCapture(event.pointerId);
    handle.focus({ preventScroll: true });
    setDragging(true);
    const move = (next: PointerEvent) => { width = fit(at.width + (at.left ? 1 : -1) * (next.clientX - from), at.total); set(width, false); };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      setDragging(false);
      set(width, true);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  };
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = measure();
    if (!at) return;
    const by = { ArrowLeft: -24, ArrowRight: 24 }[event.key];
    const next = by ? at.width + (at.left ? by : -by) : event.key === "Home" ? FORM : event.key === "End" ? at.total - PAGE : null;
    if (next === null) return;
    event.preventDefault();
    set(fit(next, at.total), true);
  };
  return <div ref={self} className={`cv-divider ${dragging ? "dragging" : ""}`} role="separator" aria-orientation="vertical" aria-label={t("Form width")} tabIndex={0}
    aria-valuemin={share?.least} aria-valuemax={share?.most} aria-valuenow={share?.now} aria-valuetext={share ? t("{0}%", share.now) : undefined}
    onPointerDown={down} onKeyDown={keys} onDoubleClick={() => set(null, true)}><span /></div>;
}
