// Automatic resizing. Panels and pictures follow the new proportions, while text,
// logos, and shapes keep theirs and share one scale. Empty space takes up the rest.
import { FabricImage, Line, Path, Polygon, Polyline, Rect, Textbox } from "fabric";
import type { FabricObject, StaticCanvas } from "fabric";
import type { DesignObject } from "./editor.ts";
import type { Bounds } from "./geometry.ts";
import { fitAxis } from "./layout.ts";
import type { Cover } from "./layout.ts";
import { paperSizes } from "./paper.ts";
import { canonical, serialize, withSurface } from "./render.ts";
import { refreshIds } from "./schema.ts";
import type { Page, ReviewFlag } from "./schema.ts";

export type Size = { width: number; height: number };
export const sizePresets: (Size & { id: string; name: string; note: string })[] = [
  { id: "square", name: "Square post", width: 1080, height: 1080, note: "1:1" },
  { id: "portrait", name: "Portrait post", width: 1080, height: 1350, note: "4:5" },
  { id: "story", name: "Story", width: 1080, height: 1920, note: "9:16" },
  { id: "landscape", name: "Landscape post", width: 1200, height: 630, note: "1.91:1" },
  { id: "slide", name: "Slide", width: 1920, height: 1080, note: "16:9" },
  { id: "poster", name: "Poster", width: 1200, height: 1600, note: "3:4" },
  ...paperSizes,
];

type Item = { object: DesignObject; box: Bounds; order: number };

const right = (box: Bounds) => box.left + box.width;
const bottom = (box: Bounds) => box.top + box.height;
const area = (box: Bounds) => box.width * box.height;
const center = (box: Bounds) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
const overlap = (a: Bounds, b: Bounds, slack = 0) =>
  Math.min(right(a), right(b)) - Math.max(a.left, b.left) > slack &&
  Math.min(bottom(a), bottom(b)) - Math.max(a.top, b.top) > slack;
const union = (boxes: Bounds[]): Bounds => {
  const left = Math.min(...boxes.map((box) => box.left)), top = Math.min(...boxes.map((box) => box.top));
  return { left, top, width: Math.max(...boxes.map(right)) - left, height: Math.max(...boxes.map(bottom)) - top };
};
const inside = (inner: Bounds, outer: Bounds, slack = 1) =>
  inner.left >= outer.left - slack && inner.top >= outer.top - slack &&
  right(inner) <= right(outer) + slack && bottom(inner) <= bottom(outer) + slack;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const upright = (object: FabricObject) => Math.abs(object.angle % 360) < 0.01 && !object.skewX && !object.skewY;
const bounds = (object: FabricObject): Bounds => { object.setCoords(); return object.getBoundingRect(); };
const moveTo = (object: FabricObject, left: number, top: number) => {
  const box = bounds(object);
  object.set({ left: object.left + left - box.left, top: object.top + top - box.top });
  object.setCoords();
};
const fontOf = (object: Textbox) => object.fontSize * object.scaleY;

/** Crop a picture to fill a frame, staying centered on its focal point. */
export function coverImage(image: FabricImage, frame: Bounds, focal?: { x: number; y: number }) {
  const { width: naturalWidth, height: naturalHeight } = image.getOriginalSize();
  const ratio = frame.width / frame.height;
  const visible = image.width * image.height;
  let width = Math.sqrt(visible * ratio), height = width / ratio;
  const limit = Math.min(1, naturalWidth / width, naturalHeight / height);
  width *= limit;
  height *= limit;
  const x = focal ? focal.x * naturalWidth : image.cropX + image.width / 2;
  const y = focal ? focal.y * naturalHeight : image.cropY + image.height / 2;
  image.set({
    cropX: clamp(x - width / 2, 0, naturalWidth - width),
    cropY: clamp(y - height / 2, 0, naturalHeight - height),
    width, height, scaleX: frame.width / width, scaleY: frame.height / height,
    left: frame.left, top: frame.top,
  });
  image.setCoords();
}

/** Text as measured before resizing. Positions use the words, not the empty box around them. */
type Copy = Item & {
  object: DesignObject & Textbox;
  font: number; lines: number; orphan: boolean; align: "left" | "center" | "right"; flows: boolean;
  /** Where the words start and end across the artboard. */
  start: number; end: number;
};
/** Shapes, icons, logos, and groups, together with any text set inside them. */
type Unit = { items: Item[]; box: Bounds; soft: boolean };

/** A last line much shorter than the rest looks like a mistake, especially in a headline. */
const hasOrphan = (object: Textbox) => {
  const widths = object.textLines.map((_, line) => object.getLineWidth(line));
  return widths.length > 1 && widths[widths.length - 1] < Math.max(...widths) * 0.4;
};

function measure(item: Item): Copy {
  const object = item.object as Copy["object"], { box } = item;
  const ink = Math.min(box.width, Math.max(...object.textLines.map((_, line) => object.getLineWidth(line))) * object.scaleX);
  const align = /right/.test(object.textAlign) ? "right" : /center/.test(object.textAlign) ? "center" : "left";
  const lines = object.textLines.length;
  const wraps = lines > object.text.split("\n").length;
  const orphan = hasOrphan(object);
  // A little slack keeps rounding from adding a line.
  const width = wraps ? Math.min(box.width, ink * 1.03) : ink;
  const start = box.left + (box.width - width) * { left: 0, center: 0.5, right: 1 }[align];
  const flows = !object.text.includes("\n") && (wraps || object.text.trim().split(/\s+/).length > 7);
  return { ...item, object, font: fontOf(object), lines, orphan, align, flows, start, end: start + width };
}

const isCopy = (item: Item): item is Copy => "start" in item;
/** The area a layer visibly fills. */
const shown = (item: Item): Bounds =>
  isCopy(item) ? { ...item.box, left: item.start, width: item.end - item.start } : item.box;

/** Shapes that touch, or sit in a tight row, form one ornament that moves and scales together. */
function ornaments(shapes: Item[], copies: Copy[], page: Size): Unit[] {
  let units: Unit[] = shapes.map((item) => ({ items: [item], box: item.box, soft: false }));
  const near = { x: page.width * 0.035, y: page.height * 0.035 };
  const joins = (a: Unit, b: Unit) => {
    if ([a, b].some(({ items }) => items.some(({ object }) => object.brand?.logo))) return false;
    if (overlap(a.box, b.box, 1)) return true;
    const gapX = Math.max(a.box.left, b.box.left) - Math.min(right(a.box), right(b.box));
    const gapY = Math.max(a.box.top, b.box.top) - Math.min(bottom(a.box), bottom(b.box));
    const close = (gapX < 0 && gapY <= near.y) || (gapY < 0 && gapX <= near.x);
    return close && !copies.some((copy) => overlap(shown(copy), union([a.box, b.box])));
  };
  for (let i = 0; i < units.length; i++) for (let j = i + 1; j < units.length; j++) {
    if (!joins(units[i], units[j])) continue;
    const items = [...units[i].items, ...units[j].items].sort((a, b) => a.order - b.order);
    units[i] = { items, box: union([units[i].box, units[j].box]), soft: false };
    units = units.filter((_, index) => index !== j);
    // The joined ornament may now reach others that were checked before.
    i = -1;
    break;
  }
  return units;
}

function adapt(canvas: StaticCanvas, from: Size, to: Size): ReviewFlag[] {
  const sx = to.width / from.width, sy = to.height / from.height;
  const low = Math.min(sx, sy), high = Math.sqrt(sx * sy);
  const page: Bounds = { left: 0, top: 0, ...from }, nextPage: Bounds = { left: 0, top: 0, ...to };
  const items: Item[] = canvas.getObjects().map((object, order) =>
    ({ object: object as DesignObject, box: bounds(object), order }));
  const edge = { x: from.width * 0.015, y: from.height * 0.015 };
  const touches = (box: Bounds) =>
    [box.left <= edge.x, right(box) >= from.width - edge.x, box.top <= edge.y, bottom(box) >= from.height - edge.y];

  // 1. Sort layers into panels that stretch, text that reflows, and units that only scale.
  const panels: Item[] = [], copies: Copy[] = [], shapes: Item[] = [];
  for (const item of items) {
    const { object, box } = item, { brand } = object, sides = touches(box);
    const spans = (sides[0] && sides[1]) || (sides[2] && sides[3]);
    const large = area(box) >= area(page) * 0.12;
    const rule = (box.width >= from.width * 0.5 && box.height < from.height * 0.03) ||
      (box.height >= from.height * 0.6 && box.width < from.width * 0.03);
    const plain = upright(object) && !object.clipPath;
    if (object instanceof Textbox && upright(object)) copies.push(measure(item));
    else if (plain && object instanceof FabricImage && !brand?.logo && (large || spans || sides.filter(Boolean).length > 1))
      panels.push(item);
    else if (plain && object instanceof Rect && (large || rule || sides.some(Boolean) || box.width >= from.width * 0.75))
      panels.push(item);
    else if (plain && (object instanceof Path || object instanceof Polygon || object instanceof Polyline) && spans) panels.push(item);
    else if (plain && object instanceof Line && rule) panels.push(item);
    else shapes.push(item);
  }
  const units = ornaments(shapes, copies, from);
  const claimed = new Set<Item>();
  for (const unit of [...units].sort((a, b) => area(b.box) - area(a.box))) {
    if (claimed.has(unit.items[0])) continue;
    const reach: Bounds = { left: unit.box.left - unit.box.width * 0.04, top: unit.box.top - unit.box.height * 0.04,
      width: unit.box.width * 1.08, height: unit.box.height * 1.08 };
    const held = [...copies, ...shapes].filter((item) => !unit.items.includes(item) && item.order > unit.items[0].order &&
      !claimed.has(item) && inside(shown(item), reach));
    held.forEach((item) => claimed.add(item));
    unit.items.push(...held);
    const bleeds = !inside(unit.box, page, Math.max(edge.x, edge.y));
    unit.soft = bleeds && !held.some(({ object }) => object instanceof Textbox);
  }
  const rigid = units.filter(({ items: [first] }) => !claimed.has(first));
  const text = copies.filter((item) => !claimed.has(item));

  // 2. Find the largest scale at which everything fits, rewrapping text as needed.
  const shortFrom = Math.min(from.width, from.height), shortTo = Math.min(to.width, to.height);
  const sizeText = ({ object, font }: Copy, k: number) => {
    const { minFont = 0, maxFont = Infinity } = object.layout ?? {};
    // Small print never becomes smaller, relative to the artboard, than it needs to be.
    const floor = Math.min(font / shortFrom, 0.02) * shortTo;
    return Math.max(minFont, Math.min(maxFont, Math.max(font * k, floor)));
  };
  const cut = (start: number, end: number, limit: number, need: number, soft = false, give = 0): Cover => {
    const a = clamp(start, 0, limit), b = clamp(end, 0, limit);
    return { start: a, end: b, need: need * ((b - a) / Math.max(end - start, 0.01)), soft, give };
  };
  const leaning = text.filter(({ align }) => align === "left").length > text.length / 2;
  const panelEdges = panels.map(({ box }) => box);
  const used = union([...text.map(shown), ...rigid.filter(({ soft }) => !soft).map(({ box }) => box),
    ...panelEdges.filter((box) => !touches(box).some(Boolean))]);
  // Text set from the left keeps its margin, and spare width goes to its right.
  const balanced = from.width - right(used) < used.left * 1.6;
  const attempt = (k: number, stretch: number) => {
    const wanted = new Map(text.map((copy) => {
      const font = sizeText(copy, k), width = (copy.end - copy.start) * (font / copy.font);
      return [copy, { font, width: copy.flows ? width * stretch : width * 1.01 }];
    }));
    const across = fitAxis({
      from: from.width, to: to.width, scale: k, margins: leaning ? [0.3, balanced ? 0.3 : 1] : [1, 1],
      edges: panelEdges.flatMap((box) => box.width < from.width * 0.03 ? [center(box).x] : [box.left, right(box)]),
      covers: [
        ...rigid.map(({ box, soft }) => cut(box.left, right(box), from.width, box.width * k, soft)),
        ...text.map((copy) => cut(copy.start, copy.end, from.width, wanted.get(copy)!.width, false, 0.3)),
      ],
    });
    const heights = new Map(text.map((copy) => {
      const { object, align, start, end } = copy, { font, width } = wanted.get(copy)!;
      object.set({ fontSize: font / object.scaleY, width: Math.max(width, font) / object.scaleX });
      object.initDimensions();
      if (!copy.flows && object.textLines.length > copy.lines) {
        object.set({ width: object.width * 1.03 });
        object.initDimensions();
      }
      const size = { width: object.getScaledWidth(), height: object.getScaledHeight() };
      const left = align === "left" ? across.map(start) : align === "right" ? across.map(end) - size.width
        : (across.map(start) + across.map(end) - size.width) / 2;
      return [copy, { left, ...size }];
    }));
    const down = fitAxis({
      from: from.height, to: to.height, scale: k,
      edges: panelEdges.flatMap((box) => box.height < from.height * 0.03 ? [center(box).y] : [box.top, bottom(box)]),
      covers: [
        ...rigid.map(({ box, soft }) => cut(box.top, bottom(box), from.height, box.height * k, soft)),
        ...text.map((copy) => cut(copy.box.top, bottom(copy.box), from.height, heights.get(copy)!.height)),
      ],
    });
    const orphans = text.filter(({ object, flows, orphan }) => flows && !orphan && hasOrphan(object)).length;
    return { k, across, down, heights, orphans, fits: across.fits && down.fits };
  };
  const stretches = sx > sy * 1.05 ? [1.8, 1.5, 1.25, 1, 0.85] : sy > sx * 1.05 ? [1, 0.88, 0.76] : [1];
  let best: { k: number; stretch: number } | null = null, fewest = Infinity;
  // Once something fits, a slightly smaller size is only worth it to avoid a stray last word.
  for (let step = 0, spare = 3; step <= 20 && fewest > 0 && spare > 0; step++) {
    // Going below the smaller ratio only helps when small print had to stay large.
    const k = step <= 14 ? high - ((high - low) * step) / 14 : low * (1 - (step - 14) * 0.04);
    for (const stretch of stretches) {
      const { fits, orphans } = attempt(k, stretch);
      if (fits && orphans < fewest) { best = { k, stretch }; fewest = orphans; }
    }
    if (best) spare--;
  }
  // Measuring leaves the text wrapped for the last attempt, so draw the chosen one again.
  const layout = attempt(best?.k ?? low, best?.stretch ?? 1);
  const { k, across, down } = layout;

  // 3. Place every layer through the shared maps.
  for (const { object, box } of panels) {
    const { layout: hints } = object;
    const line = { x: box.width < from.width * 0.03, y: box.height < from.height * 0.03 };
    const own = { left: object.left, top: object.top, width: object.getScaledWidth(), height: object.getScaledHeight() };
    const span = (map: (value: number) => number, start: number, length: number, thin: boolean) => {
      // Rules keep their weight instead of becoming bars.
      const size = thin ? length * k : map(start + length) - map(start);
      return [thin ? map(start + length / 2) - size / 2 : map(start), size];
    };
    const [left, width] = span(across.map, own.left, own.width, line.x);
    const [top, height] = span(down.map, own.top, own.height, line.y);
    if (object instanceof FabricImage) coverImage(object, { left, top, width, height }, hints?.focal);
    else if (object instanceof Rect) {
      const strokeWidth = object.strokeWidth * k;
      object.set({ left, top, scaleX: 1, scaleY: 1, strokeWidth, width: width - strokeWidth, height: height - strokeWidth,
        rx: object.rx * object.scaleX * k, ry: object.ry * object.scaleY * k });
      object.setCoords();
    } else {
      object.set({ scaleX: object.scaleX * (line.x ? k : width / own.width), scaleY: object.scaleY * (line.y ? k : height / own.height) });
      moveTo(object, left, top);
    }
  }
  const place = (map: (value: number) => number, start: number, end: number, limit: number, rails: number[][]) => {
    const size = (end - start) * k;
    // Anything attached to an edge, or running past it, stays attached to that edge.
    if (start <= 1 && end < limit - 1) return map(start);
    if (end >= limit - 1 && start > 1) return map(end) - size;
    const a = map(start), spare = map(end) - a - size;
    // Stay lined up with text that shares an edge. Otherwise leave spare room towards the middle.
    if (rails.some(([edge]) => Math.abs(edge - start) < 2)) return a;
    if (rails.some(([, edge]) => Math.abs(edge - end) < 2)) return a + spare;
    return a + spare * (Math.abs(start + end - limit) < limit * 0.04 ? 0.5 : start + end < limit ? 0 : 1);
  };
  const pinned = new Set<DesignObject>();
  const columns = text.map(({ start, end }) => [start, end]), rows = text.map(({ box }) => [box.top, bottom(box)]);
  for (const { items: members, box } of rigid) {
    const left = place(across.map, box.left, right(box), from.width, columns), top = place(down.map, box.top, bottom(box), from.height, rows);
    for (const { object, box: own } of members) {
      const { brand } = object;
      if (object instanceof Textbox && upright(object)) {
        object.set({ fontSize: object.fontSize * k, width: object.width * k });
        object.initDimensions();
        const size = bounds(object);
        moveTo(object, left + (center(own).x - box.left) * k - size.width / 2, top + (center(own).y - box.top) * k - size.height / 2);
      } else {
        object.set({ scaleX: object.scaleX * k, scaleY: object.scaleY * k });
        moveTo(object, left + (own.left - box.left) * k, top + (own.top - box.top) * k);
      }
      if (brand?.box)
        (object as DesignObject).brand = { ...brand, box: { width: brand.box.width * k, height: brand.box.height * k } };
      if (members.length > 1) pinned.add(object);
    }
  }
  for (const copy of text) {
    const { object, box } = copy, { left } = layout.heights.get(copy)!;
    moveTo(object, left, down.map(box.top));
  }
  // Anchors a person chose win over the inferred position.
  for (const { object, box } of [...text, ...rigid.flatMap(({ items: members }) => members)]) {
    const { h, v } = object.layout ?? {};
    if ((!h && !v) || pinned.has(object)) continue;
    const now = bounds(object);
    // Margins never grow faster than the artboard, which would push the layer off the other side.
    const mx = Math.min(k, sx), my = Math.min(k, sy);
    const left = h === "left" ? box.left * mx : h === "right" ? to.width - (from.width - right(box)) * mx - now.width
      : h === "center" ? (to.width - now.width) / 2 : now.left;
    const top = v === "top" ? box.top * my : v === "bottom" ? to.height - (from.height - bottom(box)) * my - now.height
      : v === "middle" ? (to.height - now.height) / 2 : now.top;
    moveTo(object, left, top);
  }

  // 4. Report anything a person should look at.
  const flags: ReviewFlag[] = [];
  const flag = ({ object }: Item, kind: ReviewFlag["kind"], message: string) => {
    if (object.id && !flags.some((item) => item.objectId === object.id)) flags.push({ objectId: object.id, kind, message });
  };
  const readable = (size: Size) => Math.max(8, Math.min(size.width, size.height) * 0.013);
  const slack = Math.max(2, shortTo * 0.004);
  for (const item of [...copies, ...shapes]) {
    const { object } = item, { layout: hints } = object, box = bounds(object), whole = inside(item.box, page, slack);
    if (object instanceof Textbox) {
      if (whole && !inside(box, nextPage, slack))
        flag(item, "overflow", "This text runs past the artboard. Shorten it or make it smaller.");
      const font = fontOf(object), before = isCopy(item) ? item.font : font / k;
      const minimum = hints?.minFont;
      if (font < (minimum ?? readable(to)) - 0.1 && before >= (minimum ?? readable(from)))
        flag(item, "small-text", `This text is ${Math.round(font)} px, which may be hard to read at this size.`);
    } else if (whole && !inside(box, nextPage, slack)) {
      flag(item, "clipped", "Part of this layer is cut off by the artboard edge.");
    } else if (!overlap(box, nextPage)) {
      flag(item, "clipped", "This layer is outside the artboard.");
    }
  }
  // Text that had room around it should still have room.
  const now = (item: Item) => {
    const moved = { ...item, box: bounds(item.object) };
    return isCopy(item) ? shown(measure(moved)) : moved.box;
  };
  const behind = new Set(rigid.filter(({ soft }) => soft).flatMap(({ items: members }) => members));
  for (const copy of copies) {
    const area = now(copy);
    for (const other of [...copies, ...shapes, ...panels]) {
      if (other === copy || (isCopy(other) && other.order > copy.order) || (behind.has(other) && other.order < copy.order)) continue;
      if (!overlap(shown(copy), shown(other), 1) && overlap(area, now(other), slack)) {
        flag(copy, "overlap", "This text overlaps another layer.");
        break;
      }
    }
  }
  return flags;
}

export async function resizePage(page: Page, size: Size & { name: string }): Promise<Page> {
  const width = Math.round(clamp(size.width, 1, 8000)), height = Math.round(clamp(size.height, 1, 8000));
  const { review: _, ...meta } = page.meta ?? {};
  const copy: Page = {
    ...page, id: crypto.randomUUID(), name: `${page.name.slice(0, 98 - size.name.length)} ${size.name}`.slice(0, 100),
    type: size.name === "Slide" ? "slide" : "artboard", width, height, meta: { ...meta, sourceId: page.id },
  };
  if (!page.json) return copy;
  const { json, flags } = await withSurface(page, (canvas) => {
    const flags = adapt(canvas, page, { width, height });
    return { json: serialize(canvas), flags };
  });
  const fresh = refreshIds(json);
  const review = flags.map((item) => ({ ...item, objectId: fresh.ids.get(item.objectId) ?? item.objectId }));
  return {
    ...copy, json: await canonical({ json: fresh.json, width, height }),
    meta: { ...copy.meta, ...(review.length ? { review } : {}) },
  };
}
