import { useEffect, useRef, useState } from "react";
import type { Canvas, FabricObject, Path, TPointerEvent, TPointerEventInfo, Transform } from "fabric";
import { attachable, boxOf, companions, connect, keepStroke, prepare, routeConnectors, shift, tidySelection } from "./boardLayers";
import { snapBounds } from "./geometry";
import type { Bounds } from "./geometry";
import { Pencil } from "./pencil";
import { useLiveCanvas } from "./useLiveCanvas";
import type { LiveProps } from "./useLiveCanvas";

export type BoardMode = "select" | "connect" | "draw";
export type Pen = { color: string; width: number };
type Props = LiveProps & {
  zoom: number; pan: { x: number; y: number }; hand: boolean; snap: boolean; mode: BoardMode; pen: Pen;
  /** The layer a new connector starts from, once chosen. */
  from: string | null;
  onFrom: (id: string | null) => void;
};

/** A whiteboard. The canvas only covers the window, and looks at part of a surface that has no edges. */
export function BoardCanvas(props: Props) {
  const node = useRef<HTMLCanvasElement>(null), holder = useRef<HTMLDivElement>(null);
  const instance = useRef<Canvas | null>(null);
  const { ready, loading } = useLiveCanvas(props, node, instance);
  const { page, zoom, pan, hand, mode, pen, from } = props;
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [marked, setMarked] = useState<Bounds | null>(null);

  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setSize({ width: Math.round(entry.contentRect.width), height: Math.round(entry.contentRect.height) }));
    watch.observe(holder.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const c = instance.current;
    if (!c || !size.width) return;
    c.backgroundVpt = false;
    c.setDimensions(size);
  }, [size, ready]);
  useEffect(() => {
    const c = instance.current;
    if (!c || !size.width) return;
    c.setViewportTransform([zoom, 0, 0, zoom, size.width / 2 + pan.x, size.height / 2 + pan.y]);
    c.requestRenderAll();
  }, [zoom, pan, size, ready]);
  useEffect(() => {
    const c = instance.current;
    if (!c) return;
    c.selection = !hand && mode === "select";
    c.skipTargetFind = hand || mode !== "select";
    c.defaultCursor = hand ? "grab" : mode === "connect" ? "crosshair" : "default";
    c.isDrawingMode = !hand && mode === "draw";
    if (c.isDrawingMode) {
      const brush = new Pencil(c);
      Object.assign(brush, { ...pen, decimate: 3 });
      c.freeDrawingBrush = brush;
    }
  }, [hand, mode, pen, ready]);

  useEffect(() => {
    const c = instance.current;
    if (!c || !ready) return;
    const added = ({ target }: { target: FabricObject }) => prepare(target);
    c.getObjects().forEach(prepare);
    let drag: { left: number; top: number; followers: FabricObject[] } | null = null;
    const start = ({ transform }: { transform: Transform }) => {
      drag = transform.action === "drag"
        ? { left: transform.target.left, top: transform.target.top, followers: companions(c, [transform.target, ...c.getActiveObjects()]) } : null;
    };
    const moving = ({ target }: { target: FabricObject }) => {
      target.setCoords();
      if (latest.current.snap) {
        const still = new Set([target, ...c.getActiveObjects(), ...(drag?.followers ?? [])]);
        const near = c.getObjects().filter((object) => !still.has(object) && object.visible && object.isOnScreen() && !("connector" in object && object.connector)).map(boxOf);
        const { x, y } = snapBounds(target.getBoundingRect(), near, null, 6 / c.getZoom());
        shift([target], x, y);
      }
      if (drag) {
        shift(drag.followers, target.left - drag.left, target.top - drag.top);
        Object.assign(drag, { left: target.left, top: target.top });
      }
      routeConnectors(c);
    };
    const follow = () => routeConnectors(c);
    const selected = () => tidySelection(c);
    const drawn = ({ path }: { path: Path }) => {
      keepStroke(path);
      latest.current.change(latest.current.page.id, c);
    };
    const down = ({ scenePoint, e }: TPointerEventInfo<TPointerEvent>) => {
      const now = latest.current;
      if (now.mode !== "connect" || now.hand || ("button" in e && e.button)) return;
      const target = attachable(c, scenePoint);
      if (!target?.id) { now.onFrom(null); return; }
      if (!now.from || now.from === target.id) { now.onFrom(target.id); return; }
      connect(c, now.from, target.id);
      c.requestRenderAll();
      now.onFrom(null);
      now.change(now.page.id, c);
    };
    c.on("object:added", added);
    c.on("before:transform", start);
    c.on("object:moving", moving);
    c.on("object:scaling", follow);
    c.on("object:resizing", follow);
    c.on("object:rotating", follow);
    c.on("text:changed", follow);
    c.on("selection:created", selected);
    c.on("selection:updated", selected);
    c.on("path:created", drawn);
    c.on("mouse:down", down);
    return () => {
      c.off("object:added", added); c.off("before:transform", start); c.off("object:moving", moving);
      c.off("object:scaling", follow); c.off("object:resizing", follow); c.off("object:rotating", follow); c.off("text:changed", follow);
      c.off("selection:created", selected); c.off("selection:updated", selected);
      c.off("path:created", drawn); c.off("mouse:down", down);
    };
  }, [ready]);
  useEffect(() => {
    const c = instance.current;
    const find = (objects: FabricObject[]): FabricObject | undefined => {
      for (const object of objects) {
        if ((object as { id?: string }).id === from) return object;
        const inside = "getObjects" in object ? find((object as unknown as Canvas).getObjects()) : undefined;
        if (inside) return inside;
      }
    };
    const object = from && c ? find(c.getObjects()) : undefined;
    setMarked(object ? boxOf(object) : null);
  }, [from, page.json]);

  return <div ref={holder} className="board" data-artboard-id={page.id}
    onPointerDownCapture={(event) => {
      const c = instance.current;
      if (!c || !ready || loading.current) return;
      // One finger on an empty part of the board moves the board. A mouse draws a selection box there.
      c.selection = event.pointerType !== "touch" && !hand && mode === "select";
      props.activate(page.id, c);
    }}>
    <canvas ref={node} aria-label={`Whiteboard canvas: ${page.name}`} />
    {marked && <div className="board-mark" style={{
      left: size.width / 2 + pan.x + marked.left * zoom - 4, top: size.height / 2 + pan.y + marked.top * zoom - 4,
      width: marked.width * zoom + 8, height: marked.height * zoom + 8 }} />}
    {!ready && <div className="canvas-loading"><span>Opening whiteboard…</span></div>}
  </div>;
}
