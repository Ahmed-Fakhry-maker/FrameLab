import { useEffect, useRef } from "react";
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { clearPicture, drawStroke } from "./stroke";
import type { Stroke } from "./stroke";

const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};
type Props = {
  /** Size of the picture being painted on. Strokes use the same pixels. */
  width: number;
  height: number;
  /** Brush width as a percentage of the longest side. */
  size: number;
  color: string;
  label: string;
  busy: boolean;
  onStroke: (stroke: Stroke) => void;
  children: ReactNode;
};
/** A picture to paint on with a pointer, a finger, or the arrow keys and Space. */
export function BrushStage({ width, height, size, color, label, busy, onStroke, children }: Props) {
  const stage = useRef<HTMLDivElement>(null), wet = useRef<HTMLCanvasElement>(null), ring = useRef<HTMLDivElement>(null);
  const stroke = useRef<Stroke | null>(null);
  const spot = useRef({ x: 0.5, y: 0.5 });
  const radius = Math.max(width, height) * size / 200;
  const move = (x: number, y: number) => {
    spot.current = { x, y };
    if (ring.current) Object.assign(ring.current.style, { left: `${x * 100}%`, top: `${y * 100}%` });
  };
  const place = (event: { clientX: number; clientY: number }) => {
    const box = stage.current!.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  };
  const paint = (events: { clientX: number; clientY: number }[]) => {
    const points = events.map(place).map(({ x, y }) => ({ x: x * width, y: y * height }));
    const last = stroke.current!.points.at(-1);
    stroke.current!.points.push(...points);
    drawStroke(wet.current!, { points: last ? [last, ...points] : points, radius }, color);
  };
  const finish = (keep: boolean) => {
    const done = stroke.current;
    stroke.current = null;
    clearPicture(wet.current!);
    if (done && keep) onStroke(done);
  };
  useEffect(() => {
    if (busy && stroke.current) { stroke.current = null; clearPicture(wet.current!); }
  }, [busy]);
  return (
    <div ref={stage} className="brush-stage" role="application" tabIndex={0} aria-busy={busy}
      aria-label={`${label}. Arrow keys move the brush and Space paints.`}
      style={{ aspectRatio: `${width} / ${height}`, maxWidth: `calc(44dvh * ${width / height})` }}
      onPointerDown={(event: PointerEvent) => {
        if (busy || event.button || stroke.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        stroke.current = { points: [], radius };
        const { x, y } = place(event);
        move(x, y);
        paint([event]);
      }}
      onPointerMove={(event: PointerEvent) => {
        const { x, y } = place(event);
        move(x, y);
        if (!stroke.current) return;
        const steps = event.nativeEvent.getCoalescedEvents?.() ?? [];
        paint(steps.length ? steps : [event]);
      }}
      onPointerUp={() => finish(true)}
      onPointerCancel={() => finish(false)}
      onKeyDown={(event: KeyboardEvent) => {
        const way = arrows[event.key];
        if (!way && event.key !== " ") return;
        event.preventDefault();
        event.stopPropagation();
        if (way) {
          const step = event.shiftKey ? 0.1 : 0.02, keep = (value: number) => Math.max(0, Math.min(1, value));
          move(keep(spot.current.x + way[0] * step), keep(spot.current.y + way[1] * step));
        } else if (!busy) onStroke({ points: [{ x: spot.current.x * width, y: spot.current.y * height }], radius });
      }}>
      {children}
      <canvas ref={wet} width={width} height={height} className="brush-wet" aria-hidden="true" />
      <div ref={ring} className="brush-ring" aria-hidden="true"
        style={{ width: `${(radius * 200) / width}%`, height: `${(radius * 200) / height}%`, left: "50%", top: "50%" }} />
    </div>
  );
}
export function BrushSize({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <label className="photo-slider">
      <span className="appearance-label"><span>Brush size</span><span>{value}</span></span>
      <input className="opacity-slider" type="range" min={1} max={40} aria-label="Brush size" value={value}
        onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}
