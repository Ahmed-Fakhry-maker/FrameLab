import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Canvas } from "fabric";
import type { FabricObject } from "fabric";
import { Frame } from "lucide-react";
import { useProject } from "./store";
import type { Page } from "./store";
import { seedCanvas } from "./editor";
import { snapBounds } from "./geometry";
import type { Guide } from "./geometry";

type Props = {
  page: Page; index: number; active: boolean; zoom: number; hand: boolean; snap: boolean;
  x: number; y: number;
  register: (id: string, canvas: Canvas | null) => void;
  activate: (id: string, canvas: Canvas) => void;
  change: (id: string, canvas: Canvas) => void;
  refresh: () => void;
  error: (message: string) => void;
};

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
      backgroundColor: "#f6f3e9",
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
    const init = async () => {
      try {
        if (latest.current.page.json) await c.loadFromJSON(JSON.parse(latest.current.page.json!));
        else if (latest.current.page.id === "page-1") await seedCanvas(c);
        if (disposed) return;
        loading.current = false;
        latest.current.register(latest.current.page.id, c);
        setReady(true);
        if (latest.current.active) latest.current.activate(latest.current.page.id, c);
        // Persist the starter once; blank artboards remain intentionally empty.
        if (!latest.current.page.json && latest.current.page.id === "page-1") changed();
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
    if (!c || !ready || page.json === JSON.stringify(c.toJSON()) || (!page.json && !c.getObjects().length)) return;
    const controller = new AbortController();
    loading.current = true;
    c.discardActiveObject();
    const restore = async () => {
      try {
        if (page.json) await c.loadFromJSON(JSON.parse(page.json), undefined, { signal: controller.signal });
        else { c.clear(); c.backgroundColor = "#f6f3e9"; }
        if (controller.signal.aborted) return;
        if (latest.current.active) latest.current.refresh();
        c.requestRenderAll();
      } catch {
        if (!controller.signal.aborted) latest.current.error("This artboard could not be restored.");
      } finally {
        if (!controller.signal.aborted) loading.current = false;
      }
    };
    void restore();
    return () => controller.abort();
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
    <button className="artboard-label" aria-label={`Select artboard ${page.name}`} aria-pressed={active}
      onClick={() => { if (ready) props.activate(page.id, instance.current!); }}>
      <div><Frame size={12} /><span>{String(props.index + 1).padStart(2, "0")} — {page.name}</span></div>
      <span>{page.width} × {page.height}</span>
    </button>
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
