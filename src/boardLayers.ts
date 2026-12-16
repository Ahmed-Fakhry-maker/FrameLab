// Whiteboard commands on a live canvas. The caller commits the canvas afterwards.
import { ActiveSelection, Group, Path, Textbox, util } from "fabric";
import type { Canvas, FabricObject } from "fabric";
import { belongs, connectorPath, covers, middle, NOTE_SIZE, noteColors } from "./board.ts";
import { named } from "./editor.ts";
import type { DesignObject } from "./editor.ts";
import type { Bounds } from "./geometry.ts";
import type { ConnectorLink, Panel } from "./schema.ts";

export const BOARD_FONT = "DM Sans";
const INK = "#26302b", LINE = "#4d5b53";
type Placed = FabricObject & DesignObject;
const layers = (canvas: Canvas) => canvas.getObjects() as Placed[];

/** The area a layer covers on the board, even inside a group or a selection that is moving. */
export function boxOf(object: FabricObject): Bounds {
  const { x, y } = object._getTransformedDimensions({ scaleX: 1, scaleY: 1 }), matrix = object.calcTransformMatrix();
  return util.makeBoundingBoxFromPoints([[-x, -y], [x, -y], [x, y], [-x, y]].map(([a, b]) => util.transformPoint({ x: a / 2, y: b / 2 }, matrix)));
}
function visit(objects: FabricObject[], each: (object: Placed) => void) {
  for (const object of objects) {
    each(object as Placed);
    if (object instanceof Group) visit(object.getObjects(), each);
  }
}
const isSection = (object: FabricObject) => (object as Placed).panel?.kind === "section";
export const withoutConnectors = (objects: FabricObject[]) => objects.filter((object) => !(object as Placed).connector);

/** Draw every connector between its layers again, and drop the ones that lost a layer. */
export function routeConnectors(canvas: Canvas, drop = false) {
  const connectors = layers(canvas).filter((object) => object.connector) as unknown as (Path & Placed)[];
  if (!connectors.length) return;
  const places = new Map<string, FabricObject>(), boxes = new Map<string, Bounds>();
  visit(layers(canvas), (object) => { if (object.id && !object.connector) places.set(object.id, object); });
  const box = (id: string) => {
    const object = places.get(id);
    if (object && !boxes.has(id)) boxes.set(id, boxOf(object));
    return boxes.get(id);
  };
  for (const connector of connectors) {
    const from = box(connector.connector!.from), to = box(connector.connector!.to);
    if (!from || !to) { if (drop) canvas.remove(connector); continue; }
    const path = util.makePathSimpler(util.parsePath(connectorPath(from, to, connector.connector!)));
    if (util.joinPath(path) === util.joinPath(connector.path)) continue;
    connector._setPath(path, true);
    connector.set("dirty", true);
    connector.setCoords();
  }
}
/** A connector follows its layers, so it has no handles. Thin shapes are only clicked on their line. */
export function prepare(object: FabricObject) {
  const { connector } = object as Placed;
  if (connector) object.set({ hasControls: false, lockMovementX: true, lockMovementY: true, hoverCursor: "pointer" });
  if (connector || (object instanceof Path && !object.fill)) object.perPixelTargetFind = true;
}

export function makePanel(kind: Panel["kind"], text = "", color?: string) {
  const note = kind === "note";
  return named(new Textbox(text, {
    width: note ? NOTE_SIZE : 720, fontFamily: BOARD_FONT, fontSize: note ? 20 : 24, fontWeight: note ? "normal" : "bold",
    textAlign: note ? "center" : "left", lineHeight: 1.2, fill: INK, backgroundColor: color ?? (note ? noteColors[0][1] : "#e1e8e2"),
    ...{ panel: { kind, height: note ? NOTE_SIZE : 480 } },
  }), note ? "Note" : "Section");
}
/** The nearest free place for something new, starting beside `near` or in the middle of the view. */
export function freePlace(canvas: Canvas, size: { width: number; height: number }, near?: FabricObject) {
  const taken = layers(canvas).filter((object) => !isSection(object) && !object.connector).map(boxOf);
  const start = near ? { left: boxOf(near).left + boxOf(near).width + 24, top: boxOf(near).top }
    : { left: canvas.getVpCenter().x - size.width / 2, top: canvas.getVpCenter().y - size.height / 2 };
  const free = ({ left, top }: { left: number; top: number }) => taken.every((box) =>
    left >= box.left + box.width || left + size.width <= box.left || top >= box.top + box.height || top + size.height <= box.top);
  for (let ring = 0; ring < 12; ring++)
    for (let step = 0; step <= ring; step++)
      for (const [across, down] of [[ring, step], [step, ring]]) {
        const place = { left: start.left + across * (size.width + 24), top: start.top + down * (size.height + 24) };
        if (free(place)) return place;
      }
  return start;
}
export function addPanel(canvas: Canvas, kind: Panel["kind"], color?: string) {
  const selected = canvas.getActiveObject() as Placed | undefined, near = selected?.panel?.kind === "note" && kind === "note" ? selected : undefined;
  const panel = makePanel(kind, kind === "section" ? "New section" : "", color ?? (near ? String(near.backgroundColor) : undefined));
  if (kind === "note") panel.set(freePlace(canvas, panel, near));
  else {
    const center = canvas.getVpCenter();
    panel.set({ left: center.x - panel.width / 2, top: center.y - panel.height / 2 });
  }
  panel.setCoords();
  // Sections lie under everything else.
  if (kind === "section") canvas.insertAt(layers(canvas).filter(isSection).length, panel);
  else canvas.add(panel);
  canvas.setActiveObject(panel);
  canvas.requestRenderAll();
  return panel;
}
export function connect(canvas: Canvas, from: string, to: string, style: Pick<ConnectorLink, "shape" | "ends"> = {}) {
  const same = layers(canvas).find(({ connector }) => connector && ((connector.from === from && connector.to === to) || (connector.from === to && connector.to === from)));
  if (from === to || same) return same;
  const line = named(new Path("M 0 0 L 1 1", {
    fill: null, stroke: LINE, strokeWidth: 3, strokeLineCap: "round", strokeLineJoin: "round", ...{ connector: { from, to, ...style } },
  }), "Connector");
  canvas.add(line);
  routeConnectors(canvas, true);
  return line as unknown as Placed;
}
/** What a connector would attach to at a point: the top layer there, or a layer inside its group. */
export function attachable(canvas: Canvas, { x, y }: { x: number; y: number }) {
  const at = (objects: FabricObject[]): Placed | undefined => {
    const found = withoutConnectors(objects).filter((object) => object.visible && covers(boxOf(object), x, y));
    const object = (found.findLast((item) => !isSection(item)) ?? found.at(-1)) as Placed | undefined;
    return object instanceof Group && !(object as Placed).iconName ? at((object as Group).getObjects()) ?? object : object;
  };
  return at(canvas.getObjects());
}
/** Layers that move along when the sections among `moving` do. */
export function companions(canvas: Canvas, moving: FabricObject[]) {
  const sections = moving.filter(isSection).map(boxOf);
  return sections.length ? withoutConnectors(canvas.getObjects()).filter((object) =>
    !moving.includes(object) && sections.some((section) => belongs(section, boxOf(object), isSection(object)))) : [];
}
export function shift(objects: FabricObject[], x: number, y: number) {
  for (const object of objects) { object.set({ left: object.left + x, top: object.top + y }); object.setCoords(); }
}
/** Connectors stay out of a multiple selection. They follow whatever else is selected. */
export function tidySelection(canvas: Canvas) {
  const selection = canvas.getActiveObject();
  if (!(selection instanceof ActiveSelection)) return;
  const kept = withoutConnectors(selection.getObjects());
  if (kept.length === selection.size() || !kept.length) return;
  canvas.discardActiveObject();
  canvas.setActiveObject(kept.length > 1 ? new ActiveSelection(kept, { canvas }) : kept[0]);
}
/** Copy the connectors between layers that were copied. `ids` maps old layers to their copies. */
export async function copyConnectors(canvas: Canvas, ids: Map<string, string>) {
  for (const object of layers(canvas).filter(({ connector }) => connector && ids.has(connector.from) && ids.has(connector.to))) {
    const copy = await object.clone() as unknown as Placed, { connector } = object;
    Object.assign(copy, { id: crypto.randomUUID(), connector: { ...connector, from: ids.get(connector!.from), to: ids.get(connector!.to) } });
    canvas.add(copy);
  }
  routeConnectors(canvas);
}
/** Freehand strokes keep one decimal, which is finer than a screen can show and takes far less space. */
export function keepStroke(path: Path) {
  path._setPath(path.path.map(([command, ...points]) => [command, ...points.map((value) => Math.round((value as number) * 10) / 10)]) as Path["path"], true);
  named(path, "Drawing");
  prepare(path);
  path.setCoords();
}
export const centerOf = (object: FabricObject) => middle(boxOf(object));
