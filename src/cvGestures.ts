// Mouse and touch ways around the CV editor: drag or pinch a page that is bigger than its view,
// swipe between the form and the page on a phone, and remember where the line between them was dragged (CvDivider.tsx).
import { useEffect, useState } from "react";
import type { RefObject } from "react";

/** A point in a view, from its top-left corner. */
export type Anchor = { x: number; y: number };
export type ZoomControl = { shown: () => number; zoomTo: (zoom: number, anchor: Anchor) => void; step: (by: 1 | -1, anchor: Anchor) => void; settle: () => void };

/** Drag the pages with a mouse, pinch them with two fingers, or zoom with Ctrl and the wheel (a trackpad pinch). */
export function usePanZoom(view: RefObject<HTMLElement | null>, control: RefObject<ZoomControl>) {
  useEffect(() => {
    const box = view.current;
    if (!box) return;
    const anchorOf = (x: number, y: number) => { const frame = box.getBoundingClientRect(); return { x: x - frame.left, y: y - frame.top }; };
    const overflows = () => box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1;

    // A mouse drags the pages around. A press that hardly moves is still a click, which goes to the field.
    let drag: { id: number; x: number; y: number; left: number; top: number; moved: boolean } | null = null, swallow = false;
    const down = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0 || !overflows()) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: box.scrollLeft, top: box.scrollTop, moved: false };
    };
    const move = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < 5) return;
        drag.moved = true;
        box.setPointerCapture(event.pointerId);
        box.classList.add("panning");
      }
      box.scrollLeft = drag.left - dx;
      box.scrollTop = drag.top - dy;
    };
    const up = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return;
      swallow = drag.moved;
      drag = null;
      box.classList.remove("panning");
      setTimeout(() => { swallow = false; });
    };
    const click = (event: MouseEvent) => { if (swallow) { event.stopPropagation(); swallow = false; } };

    // Ctrl and the wheel: a mouse wheel takes one step, a trackpad pinch zooms smoothly.
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const at = anchorOf(event.clientX, event.clientY), { shown, zoomTo, step } = control.current;
      if (event.deltaMode !== 0 || Math.abs(event.deltaY) >= 40) step(event.deltaY < 0 ? 1 : -1, at);
      else zoomTo(shown() * Math.exp(-event.deltaY / 100), at);
    };

    // Two fingers pinch the pages, not the whole editor. One finger scrolls them in any direction.
    let pinch: { distance: number; zoom: number } | null = null, frame = 0, latest: { zoom: number; at: Anchor } | null = null;
    const spread = ({ 0: a, 1: b }: TouchList) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
    const touchStart = (event: TouchEvent) => { if (event.touches.length === 2) pinch = { distance: spread(event.touches), zoom: control.current.shown() }; };
    const touchMove = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      const { 0: a, 1: b } = event.touches;
      latest = { zoom: pinch.zoom * spread(event.touches) / pinch.distance, at: anchorOf((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2) };
      // At most one zoom a frame, since each one lays the pages out again.
      frame ||= requestAnimationFrame(() => { frame = 0; if (latest) control.current.zoomTo(latest.zoom, latest.at); });
    };
    const touchEnd = (event: TouchEvent) => { if (pinch && event.touches.length < 2) { pinch = null; control.current.settle(); } };

    box.addEventListener("pointerdown", down);
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", up);
    box.addEventListener("click", click, true);
    box.addEventListener("wheel", wheel, { passive: false });
    box.addEventListener("touchstart", touchStart, { passive: true });
    box.addEventListener("touchmove", touchMove, { passive: false });
    box.addEventListener("touchend", touchEnd);
    box.addEventListener("touchcancel", touchEnd);
    return () => {
      cancelAnimationFrame(frame);
      box.removeEventListener("pointerdown", down);
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerup", up);
      box.removeEventListener("pointercancel", up);
      box.removeEventListener("click", click, true);
      box.removeEventListener("wheel", wheel);
      box.removeEventListener("touchstart", touchStart);
      box.removeEventListener("touchmove", touchMove);
      box.removeEventListener("touchend", touchEnd);
      box.removeEventListener("touchcancel", touchEnd);
    };
  }, [view, control]);
}

/** Controls where a finger already means something else. */
const OWN_GESTURE = "input, textarea, select, [contenteditable='true'], [role='slider'], [role='separator'], .cv-grip";
/** Whether something under the finger can still scroll sideways: left (-1) or right (1). */
function scrolls(from: Element | null, stop: Element, way: -1 | 1) {
  for (let at = from; at && at !== stop; at = at.parentElement) {
    if (!/(auto|scroll)/.test(getComputedStyle(at).overflowX) || at.scrollWidth <= at.clientWidth + 1) continue;
    if (way < 0 ? at.scrollLeft > 1 : at.scrollLeft < at.scrollWidth - at.clientWidth - 1) return true;
  }
  return false;
}

/** On a phone, where the form and the page take turns: swipe left for the page, right for the form. */
export function useSwipe(root: RefObject<HTMLElement | null>, control: RefObject<{ active: () => boolean; showPage: () => boolean; show: (page: boolean) => void }>) {
  useEffect(() => {
    const box = root.current;
    if (!box) return;
    let start: { x: number; y: number; time: number; left: boolean; right: boolean } | null = null;
    const touchStart = (event: TouchEvent) => {
      const target = event.target as Element;
      start = event.touches.length !== 1 || !control.current.active() || target.closest(OWN_GESTURE) ? null
        : { x: event.touches[0].clientX, y: event.touches[0].clientY, time: event.timeStamp, left: scrolls(target, box, -1), right: scrolls(target, box, 1) };
    };
    const touchMove = (event: TouchEvent) => { if (event.touches.length > 1) start = null; };
    const touchEnd = (event: TouchEvent) => {
      const from = start;
      if (event.touches.length === 0) start = null;
      if (!from || event.touches.length) return;
      const { clientX, clientY } = event.changedTouches[0], dx = clientX - from.x, dy = clientY - from.y;
      if (event.timeStamp - from.time > 800 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      // A swipe that only scrolled something sideways, such as a zoomed page, stays a scroll.
      const toPage = dx < 0, page = control.current.showPage();
      if (toPage ? from.right : from.left) return;
      if (toPage !== page) control.current.show(toPage);
    };
    box.addEventListener("touchstart", touchStart, { passive: true });
    box.addEventListener("touchmove", touchMove, { passive: true });
    box.addEventListener("touchend", touchEnd);
    box.addEventListener("touchcancel", touchMove);
    return () => {
      box.removeEventListener("touchstart", touchStart);
      box.removeEventListener("touchmove", touchMove);
      box.removeEventListener("touchend", touchEnd);
      box.removeEventListener("touchcancel", touchMove);
    };
  }, [root, control]);
}

/** Where someone is among the pages: the page at the top third of the view, and whether the start of the first one shows. */
export type PageAt = { index: number; start: boolean };
const sheetsIn = (box: HTMLElement) => [...box.querySelectorAll<HTMLElement>(".cv-sheet")];
/** A page's lines start at its right edge when it is written right to left, such as in Arabic (CvEditor.tsx marks it). */
const fromRight = (sheet: HTMLElement) => sheet.dataset.dir === "rtl";
/** The right edge of what shows of the pages, inside any scrollbar. */
const visibleRight = (box: HTMLElement, view: DOMRect) => view.left + box.clientLeft + box.clientWidth;
/** Whether someone has scrolled past the corner where a page starts: its top, and its left edge, or its right edge right to left. */
const before = (box: HTMLElement, sheet: HTMLElement) => {
  const view = box.getBoundingClientRect(), frame = sheet.getBoundingClientRect();
  return frame.top < view.top - 2 || (fromRight(sheet) ? frame.right > visibleRight(box, view) + 2 : frame.left < view.left - 2);
};

/** Follow which page is in view as the pages scroll, grow or are drawn again. */
export function usePageAt(view: RefObject<HTMLElement | null>, redo: unknown): PageAt {
  const [at, setAt] = useState<PageAt>({ index: 0, start: true });
  useEffect(() => {
    const box = view.current;
    if (!box) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const sheets = sheetsIn(box), line = box.getBoundingClientRect().top + box.clientHeight / 3;
      if (!sheets.length) return;
      const found = sheets.findIndex((sheet) => sheet.getBoundingClientRect().bottom > line), index = found < 0 ? sheets.length - 1 : found;
      const start = index === 0 && !before(box, sheets[0]);
      setAt((was) => was.index === index && was.start === start ? was : { index, start });
    };
    const soon = () => { frame ||= requestAnimationFrame(read); };
    soon();
    box.addEventListener("scroll", soon, { passive: true });
    const sizes = new ResizeObserver(soon);
    sizes.observe(box);
    return () => { cancelAnimationFrame(frame); box.removeEventListener("scroll", soon); sizes.disconnect(); };
  }, [view, redo]);
  return at;
}

/** Bring the corner where a page starts into view (top-left, or top-right right to left): back to the start of the page in view, then the one before it (-1), or on to the next (1). */
export function turnPage(box: HTMLElement | null, at: PageAt, way: -1 | 1) {
  const sheets = box ? sheetsIn(box) : [];
  if (!box || !sheets.length) return;
  const index = Math.min(at.index, sheets.length - 1), to = way > 0 ? index + 1 : before(box, sheets[index]) ? index : index - 1, sheet = sheets[to];
  if (!sheet) return;
  const view = box.getBoundingClientRect(), frame = sheet.getBoundingClientRect(), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.scrollTo({ top: to === 0 ? 0 : box.scrollTop + frame.top - view.top - 16, left: box.scrollLeft + (fromRight(sheet) ? frame.right - visibleRight(box, view) + 16 : frame.left - view.left - 16), behavior: still ? "auto" : "smooth" });
}

const KEY = "framelab-cv-form-width";
/** The least room for the form and for the pages beside it. */
export const FORM = 280, PAGE = 240;
/** The form's width that someone chose by dragging, if they did. */
export function savedFormWidth() { try { const width = Number(localStorage.getItem(KEY)); return width >= FORM ? width : null; } catch { return null; } }
export function saveFormWidth(width: number | null) { try { if (width) localStorage.setItem(KEY, String(width)); else localStorage.removeItem(KEY); } catch { /* It lasts until the page closes. */ } }
