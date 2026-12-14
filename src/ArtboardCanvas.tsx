import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Canvas } from "fabric";
import type { FabricObject } from "fabric";
import { Frame } from "lucide-react";
import { useProject, useThumbnails } from "./store";
import type { Page } from "./store";
import { hydrate } from "./assets";
import { fontsIn, loadFonts } from "./fonts";
import { PAPER, serialize } from "./render";
import { PAGE_FULL, flows, reflow } from "./flow";
import { snapBounds } from "./geometry";
import type { Guide } from "./geometry";

type Props = {
  page: Page; index: number; active: boolean; zoom: number; hand: boolean; snap: boolean;
  x: number; y: number;
  register: (id: string, canvas: Canvas | null) => void;
  activate: (id: string, canvas: Canvas) => void;
  change: (id: string, canvas: Canvas) => void;
  refresh: () => void;
  /** Marks a canvas whose contents are being replaced and must not be saved yet. */
  busy: (canvas: Canvas, value: boolean) => void;
  error: (message: string) => void;
};

async function restoreCanvas(canvas: Canvas, json: string | null, signal?: AbortSignal) {
  if (!json) {
    canvas.clear();
    canvas.backgroundColor = PAPER;
    return;
  }
  const source = hydrate(json);
  await loadFonts(fontsIn(source));
  if (!signal?.aborted) await canvas.loadFromJSON(source, undefined, { signal });
}

function BoardLabel({ page, index, active, onClick }: {
  page: Page; index: number; active: boolean; onClick: () => void;
}) {
  return <button className="artboard-label" aria-label={`Select artboard ${page.name}`} aria-pressed={active} onClick={onClick}>
    <div><Frame size={12} /><span>{String(index + 1).padStart(2, "0")} — {page.name}</span></div>
    <span>{page.width} × {page.height}</span>
  </button>;
}

/** A picture of an artboard that is not being edited. Selecting it opens the live canvas. */
export function ArtboardPreview({ page, index, zoom, x, y }: Pick<Props, "page" | "index" | "zoom" | "x" | "y">) {
  const url = useThumbnails((state) => state[page.id]?.url);
  const open = () => useProject.getState().navigate(page.id);
  return <div className="artboard-position artboard-resting" data-artboard-id={page.id}
    style={{ left: x * zoom, top: y * zoom, width: page.width * zoom, height: page.height * zoom }}
    onClick={open}>
    <BoardLabel page={page} index={index} active={false} onClick={open} />
    <div className="artboard">{url && <img src={url} alt="" draggable={false} />}</div>
  </div>;
}

export function ArtboardCanvas(props: Props) {
  const node = useRef<HTMLCanvasElement>(null);
  const instance = useRef<Canvas | null>(null);
  const latest = useRef(props);
  useLayoutEffect(() => { latest.current = props; });
  const loading = useRef(true);
  const [ready, setReady] = useState(false);
  const [guides, setGuides] = useState<Guide[]>([]);
  const { page, zoom, active, hand, snap } = props;

  useEffect(() => {
    const c = new Canvas(node.current!, {
      preserveObjectStacking: true,
      selectionColor: "#43745b18", selectionBorderColor: "#43745b",
      backgroundColor: PAPER,
    });
    instance.current = c;
    let disposed = false;
    const changed = () => {
      if (!loading.current) latest.current.change(latest.current.page.id, c);
    };
    const selected = () => {
      if (!loading.current && useProject.getState().activeId === latest.current.page.id) latest.current.refresh();
    };
    c.on("selection:created", selected);
    c.on("selection:updated", selected);
    c.on("selection:cleared", selected);
    c.on("object:modified", changed);
    c.on("text:editing:exited", changed);
    c.on("text:selection:changed", selected);
    // Document text pushes the layers below it as it grows, while typing and while changing its width.
    let height = 0;
    const remember = ({ target }: { target?: FabricObject }) => { if (target) height = target.getScaledHeight(); };
    const follow = ({ target }: { target?: FabricObject }) => {
      if (!target || loading.current) return;
      const { page } = latest.current;
      if (flows(page) && reflow(c, target, page, height)) latest.current.error(PAGE_FULL);
      remember({ target });
    };
    c.on("text:editing:entered", remember);
    c.on("text:changed", follow);
    c.on("before:transform", ({ transform }) => remember(transform));
    c.on("object:resizing", follow);
    const init = async () => {
      try {
        await restoreCanvas(c, latest.current.page.json);
        if (disposed) return;
        loading.current = false;
        latest.current.register(latest.current.page.id, c);
        setReady(true);
        if (latest.current.active) latest.current.activate(latest.current.page.id, c);
      } catch {
        if (!disposed) latest.current.error("This artboard could not be restored. Try reopening your project file.");
      }
    };
    void init();
    return () => {
      disposed = true;
      latest.current.register(latest.current.page.id, null);
      instance.current = null;
      void c.dispose();
    };
  }, []);

  useEffect(() => {
    const c = instance.current;
    if (!c || !ready || page.json === serialize(c) || (!page.json && !c.getObjects().length)) return;
    const controller = new AbortController();
    loading.current = true;
    latest.current.busy(c, true);
    c.discardActiveObject();
    const restore = async () => {
      try {
        await restoreCanvas(c, page.json, controller.signal);
        if (controller.signal.aborted) return;
        latest.current.busy(c, false);
        if (latest.current.active) latest.current.refresh();
        c.requestRenderAll();
      } catch {
        if (!controller.signal.aborted) latest.current.error("This artboard could not be restored.");
      } finally {
        if (!controller.signal.aborted) { loading.current = false; latest.current.busy(c, false); }
      }
    };
    void restore();
    return () => {
      // Fabric swaps contents only after everything loads, so a cancelled restore
      // leaves a complete canvas for the next restore or edit.
      controller.abort();
      loading.current = false;
      latest.current.busy(c, false);
    };
  }, [page.json, ready]);

  useEffect(() => {
    const c = instance.current;
    if (!c) return;
    c.setDimensions({ width: page.width * zoom, height: page.height * zoom });
    c.setZoom(zoom);
    c.selection = !hand;
    c.skipTargetFind = hand;
    c.defaultCursor = hand ? "grab" : "default";
    c.requestRenderAll();
  }, [zoom, page.width, page.height, hand, ready]);

  useEffect(() => {
    const c = instance.current;
    if (!c) return;
    const move = ({ target }: { target: FabricObject }) => {
      if (!snap) return;
      // Fabric updates the transform before this event, but cached bounds can
      // still describe the previous pointer position (including rotated groups).
      target.setCoords();
      const selected = new Set(c.getActiveObjects());
      const result = snapBounds(target.getBoundingRect(), c.getObjects()
        .filter((o) => o !== target && !selected.has(o) && o.visible)
        .map((o) => o.getBoundingRect()), { width: page.width, height: page.height }, 6 / zoom);
      target.set({ left: target.left + result.x, top: target.top + result.y });
      target.setCoords();
      setGuides(result.guides);
    };
    const clear = () => setGuides([]);
    c.on("object:moving", move);
    c.on("mouse:up", clear);
    c.on("selection:cleared", clear);
    return () => {
      c.off("object:moving", move); c.off("mouse:up", clear); c.off("selection:cleared", clear);
    };
  }, [snap, zoom, page.width, page.height, ready]);

  return <div className={`artboard-position ${active ? "active-artboard" : ""}`}
    data-artboard-id={page.id}
    style={{ left: props.x * zoom, top: props.y * zoom, width: page.width * zoom, height: page.height * zoom }}
    onPointerDownCapture={() => { if (ready && !loading.current) props.activate(page.id, instance.current!); }}>
    <BoardLabel page={page} index={props.index} active={active}
      onClick={() => { if (ready) props.activate(page.id, instance.current!); }} />
    <div className="artboard">
      <canvas ref={node} aria-label={`Design canvas: ${page.name}`} />
      {!!guides.length && <svg className="alignment-guides" width={page.width * zoom} height={page.height * zoom} aria-hidden="true">
        {guides.map((g, i) => <g key={i}>
          <line x1={g.x1 * zoom} y1={g.y1 * zoom} x2={g.x2 * zoom} y2={g.y2 * zoom} />
          {g.label && <>
            <circle cx={g.x1 * zoom} cy={g.y1 * zoom} r="2" /><circle cx={g.x2 * zoom} cy={g.y2 * zoom} r="2" />
            <text x={(g.x1 + g.x2) / 2 * zoom + 5} y={(g.y1 + g.y2) / 2 * zoom - 6}>{g.label}</text>
          </>}
        </g>)}
      </svg>}
      {!ready && <div className="canvas-loading"><span>Opening artboard…</span></div>}
    </div>
  </div>;
}
