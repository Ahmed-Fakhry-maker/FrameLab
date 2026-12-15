// Whiteboard rules: what a connector looks like, what belongs to a section, and how a board
// of any size becomes an ordinary artboard for exporting. No browser code, so Node checks use it directly.
import type { Bounds } from "./geometry.ts";
import type { CanvasJson, ConnectorLink, Layer, Page } from "./schema.ts";

/** Room around the words inside a note or a section. */
export const PADDING = { note: 16, section: 20 } as const;
export const BOARD_BACKGROUND = "#f4f5f1";
export const noteColors = [
  ["Yellow", "#fde68a"], ["Green", "#bfe3c5"], ["Blue", "#bcdcf5"], ["Pink", "#f9c9d4"], ["Purple", "#dccff5"], ["Orange", "#fbcfa4"],
] as const;
export const NOTE_SIZE = 200;
/** Longest side of an exported board. Larger boards are drawn smaller. */
const EXPORT_LIMIT = 8000;
const MARGIN = 60;

const right = (box: Bounds) => box.left + box.width, bottom = (box: Bounds) => box.top + box.height;
export const middle = (box: Bounds) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
export function around(boxes: Bounds[]): Bounds | undefined {
  if (!boxes.length) return undefined;
  const left = Math.min(...boxes.map((box) => box.left)), top = Math.min(...boxes.map((box) => box.top));
  return { left, top, width: Math.max(...boxes.map(right)) - left, height: Math.max(...boxes.map(bottom)) - top };
}
export const covers = (box: Bounds, x: number, y: number) => x >= box.left && x <= right(box) && y >= box.top && y <= bottom(box);

/** Things belong to a section when their middle is inside it. A section inside another has to fit completely. */
export function belongs(section: Bounds, box: Bounds, isSection: boolean) {
  if (!isSection) { const { x, y } = middle(box); return covers(section, x, y); }
  return box.left >= section.left && box.top >= section.top && right(box) <= right(section) && bottom(box) <= bottom(section);
}

const round = (value: number) => Math.round(value * 10) / 10;
type Spot = { x: number; y: number };
const GAP = 5, HEAD = 13;
/** Where the line from the middle of a box towards `to` leaves the box. */
function edge(box: Bounds, to: Spot): Spot {
  const from = middle(box), dx = to.x - from.x, dy = to.y - from.y;
  const reach = Math.min(dx ? (box.width / 2 + GAP) / Math.abs(dx) : Infinity, dy ? (box.height / 2 + GAP) / Math.abs(dy) : Infinity);
  return Number.isFinite(reach) ? { x: from.x + dx * Math.min(1, reach), y: from.y + dy * Math.min(1, reach) } : from;
}
function head(tip: Spot, from: Spot) {
  const angle = Math.atan2(tip.y - from.y, tip.x - from.x);
  const [a, b] = [0.45, -0.45].map((turn) => `${round(tip.x - Math.cos(angle + turn) * HEAD)} ${round(tip.y - Math.sin(angle + turn) * HEAD)}`);
  return ` M ${a} L ${round(tip.x)} ${round(tip.y)} L ${b}`;
}
/** Path data for a connector between two boxes, including its arrowheads. */
export function connectorPath(from: Bounds, to: Bounds, { shape, ends }: Pick<ConnectorLink, "shape" | "ends">) {
  const a = middle(from), b = middle(to);
  let start = edge(from, b), end = edge(to, a), before = start, after = end, line = `L ${round(end.x)} ${round(end.y)}`;
  if (shape !== "straight") {
    // Leave from the sides that face each other.
    const across = Math.max(to.left - right(from), from.left - right(to)), down = Math.max(to.top - bottom(from), from.top - bottom(to));
    const sideways = across >= down, sign = Math.sign(sideways ? b.x - a.x : b.y - a.y) || 1;
    const out = (box: Bounds, at: Spot, way: number) => sideways
      ? { x: at.x + way * (box.width / 2 + GAP), y: at.y } : { x: at.x, y: at.y + way * (box.height / 2 + GAP) };
    start = out(from, a, sign);
    end = out(to, b, -sign);
    const bend = Math.max(20, Math.abs(sideways ? end.x - start.x : end.y - start.y) / 2) * sign;
    before = sideways ? { x: start.x + bend, y: start.y } : { x: start.x, y: start.y + bend };
    after = sideways ? { x: end.x - bend, y: end.y } : { x: end.x, y: end.y - bend };
    line = `C ${round(before.x)} ${round(before.y)} ${round(after.x)} ${round(after.y)} ${round(end.x)} ${round(end.y)}`;
  }
  const towards = shape === "straight" ? start : after, back = shape === "straight" ? end : before;
  return `M ${round(start.x)} ${round(start.y)} ${line}${ends === "none" ? "" : head(end, towards)}${ends === "both" ? head(start, back) : ""}`;
}

const number = (value: unknown, fallback: number) => typeof value === "number" && Number.isFinite(value) ? value : fallback;
/** The area a saved layer covers, turned corners included. */
export function layerBox(layer: Layer): Bounds {
  const line = layer.strokeUniform ? [1, 1] : [number(layer.scaleX, 1), number(layer.scaleY, 1)];
  const stroke = layer.stroke ? number(layer.strokeWidth, 1) : 0;
  const width = number(layer.width, 0) * number(layer.scaleX, 1) + stroke * line[0];
  const height = number(layer.height, 0) * number(layer.scaleY, 1) + stroke * line[1];
  const turn = number(layer.angle, 0) * Math.PI / 180, left = number(layer.left, 0), top = number(layer.top, 0);
  const corners = [[0, 0], [width, 0], [width, height], [0, height]].map(([x, y]) =>
    ({ left: left + x * Math.cos(turn) - y * Math.sin(turn), top: top + x * Math.sin(turn) + y * Math.cos(turn), width: 0, height: 0 }));
  return around(corners)!;
}
const idsIn = (layer: Layer): string[] => [layer.id ?? "", ...(layer.objects ?? []).flatMap(idsIn)];
const layersOf = (page: Pick<Page, "json">) => page.json ? (JSON.parse(page.json) as CanvasJson) : { objects: [], background: BOARD_BACKGROUND };

export const boardBounds = (page: Pick<Page, "json">) => around(layersOf(page).objects.filter((layer) => layer.visible !== false).map(layerBox));
export const sectionsIn = (page: Pick<Page, "json">) => layersOf(page).objects.filter((layer) => layer.panel?.kind === "section")
  .map((layer) => ({ id: layer.id!, name: String(layer.text ?? "").trim() || "Section" }));

/** A whole board, or one section and only what belongs to it, as an artboard that fits it. */
export function boardPage(page: Page, sectionId?: string): Page {
  const canvas = layersOf(page), section = canvas.objects.find((layer) => layer.id === sectionId);
  let objects = canvas.objects;
  if (section) {
    const box = layerBox(section);
    const inside = objects.filter((layer) => layer === section ||
      (!layer.connector && belongs(box, layerBox(layer), layer.panel?.kind === "section")));
    const ids = new Set(inside.flatMap(idsIn));
    objects = objects.filter((layer) => layer.connector ? ids.has(layer.connector.from) && ids.has(layer.connector.to) : inside.includes(layer));
  }
  const box = around(objects.filter((layer) => layer.visible !== false).map(layerBox)) ?? { left: 0, top: 0, width: 1920, height: 1080 };
  const margin = section ? 0 : MARGIN, width = Math.ceil(box.width + margin * 2), height = Math.ceil(box.height + margin * 2);
  const scale = Math.min(1, EXPORT_LIMIT / Math.max(width, height, 1));
  return {
    id: page.id, type: "artboard", name: section ? String(section.text ?? "").trim().replace(/\s+/g, " ").slice(0, 60) || "Section" : page.name,
    width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)),
    json: JSON.stringify({ ...canvas, objects: objects.map((layer) => ({
      ...layer, left: (number(layer.left, 0) - box.left + margin) * scale, top: (number(layer.top, 0) - box.top + margin) * scale,
      scaleX: number(layer.scaleX, 1) * scale, scaleY: number(layer.scaleY, 1) * scale,
    })) }),
  };
}
/** The artboard to draw for pictures and exports. */
export const printable = (page: Page): Page => page.type === "board" ? boardPage(page) : page;
