import { useRef, useState } from "react";
import type { PointerEvent } from "react";

/** Lets rows be dragged by their handle, with a mouse, a pen, or a finger. */
export function useDrag(onMove: (from: number, to: number) => void) {
  const list = useRef<HTMLDivElement>(null), [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const placeAt = (y: number, from: number) => [...list.current!.children].filter((row, index) => {
    const box = row.getBoundingClientRect();
    return index !== from && y > box.top + box.height / 2;
  }).length;
  const handle = (index: number) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      setDrag({ from: index, to: index });
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (!drag) return;
      const pane = list.current!.closest(".cv-form-scroll"), box = pane?.getBoundingClientRect();
      if (pane && box) pane.scrollTop += event.clientY < box.top + 40 ? -12 : event.clientY > box.bottom - 40 ? 12 : 0;
      const to = placeAt(event.clientY, drag.from);
      if (to !== drag.to) setDrag({ ...drag, to });
    },
    onPointerUp: () => { if (drag && drag.to !== drag.from) onMove(drag.from, drag.to); setDrag(null); },
    onPointerCancel: () => setDrag(null),
  });
  /** Shows where the row will land. */
  const mark = (index: number) => {
    if (!drag) return "";
    if (index === drag.from) return "dragged";
    return index !== drag.to ? "" : drag.to < drag.from ? "drop-above" : "drop-below";
  };
  return { list, handle, mark };
}
