import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { Canvas } from "fabric";
import type { FabricObject } from "fabric";
import { useProject } from "./store";
import type { Page } from "./store";
import { hydrate } from "./assets";
import { fontsIn, loadFonts } from "./fonts";
import { PAPER, serialize } from "./render";
import { PAGE_FULL, flows, reflow } from "./flow";

export type LiveProps = {
  page: Page; active: boolean;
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

/** A Fabric canvas that opens a page, reports edits, and follows undo. Artboards and whiteboards share it. */
export function useLiveCanvas(props: LiveProps, nodeRef: RefObject<HTMLCanvasElement | null>, instanceRef: RefObject<Canvas | null>) {
  const latest = useRef(props);
  useLayoutEffect(() => { latest.current = props; });
  const loading = useRef(true);
  const [ready, setReady] = useState(false);
  const { page } = props;

  useEffect(() => {
    const c = new Canvas(nodeRef.current!, {
      preserveObjectStacking: true,
      selectionColor: "#43745b18", selectionBorderColor: "#43745b",
      backgroundColor: PAPER,
    });
    instanceRef.current = c;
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
      instanceRef.current = null;
      void c.dispose();
    };
  }, [nodeRef, instanceRef]);

  useEffect(() => {
    const c = instanceRef.current;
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
  }, [page.json, ready, instanceRef]);

  return { ready, loading };
}
