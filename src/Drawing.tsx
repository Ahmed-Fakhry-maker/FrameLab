import { useLayoutEffect, useRef } from "react";

/** Shows a canvas as it is. Turning it into an image file first can hold up typing for seconds on a slow computer. */
export function Drawing({ canvas, label }: { canvas: HTMLCanvasElement; /** Leave out for a picture beside its own name. */ label?: string }) {
  const place = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { place.current!.replaceChildren(canvas); }, [canvas]);
  return <span ref={place} className="drawing" {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} />;
}
