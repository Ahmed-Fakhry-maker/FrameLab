// Brand kits change saved canvases directly, so one kit can restyle every
// artboard, previews match results, and the whole change is one undo step.
import { readDoc, writeDoc } from "./doc.ts";
import { readCv, writeCv } from "./cv.ts";
import { ASSET, isFlat } from "./schema.ts";
import type { BrandKit, BrandLink, CanvasJson, FontRole, Layer, Page, PaletteRole } from "./schema.ts";

export const roleLabels: Record<PaletteRole | FontRole, string> = {
  primary: "Primary", secondary: "Secondary", accent: "Accent", background: "Background", text: "Text",
  heading: "Heading", body: "Body",
};
type BrandProperty = NonNullable<BrandLink["manual"]>[number];
export type BrandScope = {
  /** Limit the change to these object IDs. Without it, whole artboards are restyled. */
  objectIds?: Set<string>;
  /** Also replace properties the user styled by hand. */
  includeManual?: boolean;
};

const painted = (value: unknown): value is string =>
  typeof value === "string" && !["", "none", "transparent"].includes(value);

export function paint(layer: Layer, color: string) {
  if (layer.objects) {
    layer.objects.forEach((child) => paint(child, color));
    layer.fill = color;
    return;
  }
  const filled = painted(layer.fill), outlined = painted(layer.stroke);
  const sameStroke = outlined && (!filled || layer.stroke === layer.fill || layer.type.toLowerCase() === "line");
  if (filled) layer.fill = color;
  if (sameStroke) layer.stroke = color;
}

/** The side of the artboard an object belongs to: 0 for the start, 1 for the end. */
const side = (start: number, length: number, limit: number) => {
  const end = limit - start - length;
  return Math.abs(start - end) <= limit * 0.06 ? 0.5 : start < end ? 0 : 1;
};

function placeLogo(layer: Layer, kit: BrandKit, page?: { width: number; height: number }) {
  const logo = kit.logos[0];
  if (!logo || layer.src === undefined) return false;
  const { width, height, scaleX = 1, scaleY = 1, left, top, angle = 0 } = layer as unknown as Record<string, number>;
  const shown = { width: width * scaleX, height: height * scaleY };
  const saved = layer.brand?.box;
  const fits = saved && Math.abs(Math.max(shown.width / saved.width, shown.height / saved.height) - 1) < 0.02;
  const box = fits ? saved : shown;
  const scale = Math.min(box.width / logo.width, box.height / logo.height);
  // Stay attached to the edge the logo was aligned with, or to its center.
  const { h, v } = layer.layout ?? {};
  const align = h ? { left: 0, center: 0.5, right: 1 }[h] : page ? side(left, shown.width, page.width) : 0.5;
  const valign = v ? { top: 0, middle: 0.5, bottom: 1 }[v] : page ? side(top, shown.height, page.height) : 0.5;
  const dx = (shown.width - logo.width * scale) * align, dy = (shown.height - logo.height * scale) * valign;
  const turn = (angle * Math.PI) / 180;
  Object.assign(layer, {
    src: ASSET + logo.assetId, cropX: 0, cropY: 0, width: logo.width, height: logo.height,
    scaleX: scale, scaleY: scale,
    left: left + dx * Math.cos(turn) - dy * Math.sin(turn),
    top: top + dx * Math.sin(turn) + dy * Math.cos(turn),
    brand: { ...layer.brand, box },
  });
  // Edits to the old picture do not fit the new one.
  delete layer.cutout;
  delete layer.retouch;
  delete layer.video;
  return true;
}

/** Restyle one artboard. Returns the same page when the kit has nothing to change. */
export function applyKit(page: Page, kit: BrandKit, { objectIds, includeManual }: BrandScope = {}) {
  if (!page.json || isFlat(page)) return { page, changed: 0, skipped: 0 };
  const canvas = JSON.parse(page.json) as CanvasJson;
  let changed = 0, skipped = 0;
  const allowed = (brand: BrandLink, property: BrandProperty) => {
    if (!brand.manual?.includes(property)) return true;
    if (includeManual) return true;
    skipped++;
    return false;
  };
  const visit = (layers: Layer[], inherited: boolean, depth = 0) => {
    for (const layer of layers) {
      const inScope = inherited || !objectIds || objectIds.has(layer.id ?? "");
      if (inScope && layer.brand) {
        const before = JSON.stringify(layer);
        const { color, font, logo } = layer.brand;
        if (color && allowed(layer.brand, "color")) paint(layer, kit.colors[color]);
        if (font && layer.fontFamily && allowed(layer.brand, "font")) layer.fontFamily = kit.fonts[font];
        if (logo && allowed(layer.brand, "logo")) placeLogo(layer, kit, depth ? undefined : page);
        if (includeManual && layer.brand.manual) {
          const { manual: _, ...rest } = layer.brand;
          layer.brand = rest;
        }
        if (JSON.stringify(layer) !== before) changed++;
      }
      if (layer.objects) visit(layer.objects, inScope, depth + 1);
    }
  };
  visit(canvas.objects, false);
  let background = page.meta?.background;
  if (!objectIds && background) {
    if (background.manual && !includeManual) skipped++;
    else {
      const color = kit.colors[background.color];
      if (canvas.background !== color || background.manual) changed++;
      canvas.background = color;
      background = { color: background.color };
    }
  }
  if (!changed) return { page, changed, skipped };
  return {
    page: { ...page, json: JSON.stringify(canvas), meta: { ...page.meta, background, kitId: kit.id } },
    changed, skipped,
  };
}

/** Count what a kit could restyle, so the panel can explain an empty result. */
export function countLinks(pages: Page[]) {
  let links = 0;
  const visit = (layers: Layer[]) => layers.forEach((layer) => {
    if (layer.brand?.color || layer.brand?.font || layer.brand?.logo) links++;
    if (layer.objects) visit(layer.objects);
  });
  for (const page of pages) {
    if (page.json && !isFlat(page)) visit((JSON.parse(page.json) as CanvasJson).objects);
    if (page.meta?.background) links++;
  }
  return links;
}

export function replaceFonts(pages: Page[], choices: Record<string, string>) {
  const swap = (style: Record<string, unknown>) => {
    const next = typeof style.fontFamily === "string" ? choices[style.fontFamily] : undefined;
    if (next) style.fontFamily = next;
    return !!next;
  };
  return pages.map((page) => {
    if (!page.json || page.type === "sheet") return page;
    if (page.type === "doc") {
      const doc = readDoc(page.json), { heading, body } = doc.look;
      if (!choices[heading] && !choices[body]) return page;
      return { ...page, json: writeDoc({ ...doc, look: { ...doc.look, heading: choices[heading] || heading, body: choices[body] || body } }) };
    }
    if (page.type === "cv") {
      const cv = readCv(page.json), fonts = Object.fromEntries(Object.entries(cv.look.fonts ?? {}).map(([role, font]) => [role, choices[font] || font]));
      const json = writeCv({ ...cv, look: { ...cv.look, ...(cv.look.fonts ? { fonts } : {}) } });
      return json === page.json ? page : { ...page, json };
    }
    const canvas = JSON.parse(page.json) as CanvasJson;
    let changed = false;
    const visit = (layers: Layer[]) => layers.forEach((layer) => {
      if (swap(layer)) changed = true;
      if (Array.isArray(layer.styles))
        for (const run of layer.styles) if (run?.style && swap(run.style)) changed = true;
      if (layer.objects) visit(layer.objects);
    });
    visit(canvas.objects);
    return changed ? { ...page, json: JSON.stringify(canvas) } : page;
  });
}

/** Record that the user restyled a branded property by hand. */
export function markManual(brand: BrandLink | undefined, property: BrandProperty): BrandLink | undefined {
  const linked = property === "color" ? brand?.color : property === "font" ? brand?.font : brand?.logo;
  if (!brand || !linked || brand.manual?.includes(property)) return brand;
  return { ...brand, manual: [...(brand.manual ?? []), property] };
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
