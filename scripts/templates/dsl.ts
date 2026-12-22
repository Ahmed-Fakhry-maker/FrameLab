// A small layout toolkit for template authors. Objects are real editor objects,
// so text is measured with the same fonts and line breaks people will edit.
import { Circle, FabricImage, Line, Path, Polygon, Rect, StaticCanvas, Textbox } from "fabric";
import type { FabricObject } from "fabric";
import { named } from "../../src/editor.ts";
import type { DesignObject } from "../../src/editor.ts";
import { makeIcon } from "../../src/icons.ts";
import { coverImage } from "../../src/resize.ts";
import { paletteRoles } from "../../src/schema.ts";
import type { BrandLink, FontRole, LayoutHints, ListKind, PaletteRole } from "../../src/schema.ts";
import type { CvInfo } from "../../src/cvInfo.ts";

export type Theme = Record<PaletteRole | FontRole, string>;
export type Paint = PaletteRole | `#${string}`;
type Common = LayoutHints & { opacity?: number; angle?: number; name?: string };
export type TextStyle = Common & {
  size: number; color?: Paint; font?: FontRole | (string & {}); weight?: "400" | "700";
  align?: "left" | "center" | "right"; spacing?: number; line?: number; width?: number;
  list?: ListKind; link?: string;
};
type ShapeStyle = Common & { round?: number; stroke?: Paint; strokeWidth?: number };
type StackItem = [string, TextStyle & { gap?: number }] | { rule: number; color?: Paint; weight?: number; gap?: number };
export type Definition = {
  id: string; name: string; tags: string[]; theme: Theme; size?: { width: number; height: number };
  /** Required for CVs and cover letters. */
  cv?: CvInfo;
  draw: (studio: Studio) => void | Promise<void>;
};

export type Media = { id: string; element: HTMLImageElement; src: string; credit: string; file: string };
const isRole = (paint: Paint): paint is PaletteRole => paletteRoles.includes(paint as PaletteRole);

export class Studio {
  readonly canvas: StaticCanvas;
  readonly media = new Map<string, Media>();
  background: PaletteRole | null = "background";
  width: number;
  height: number;
  theme: Theme;
  private library: Record<string, Media>;
  constructor(width: number, height: number, theme: Theme, library: Record<string, Media>) {
    this.width = width;
    this.height = height;
    this.theme = theme;
    this.library = library;
    this.canvas = new StaticCanvas(undefined, { width, height, enableRetinaScaling: false, renderOnAddRemove: false });
    this.fill("background");
  }
  private hex = (paint: Paint) => (isRole(paint) ? this.theme[paint] : paint);
  private add<T extends FabricObject>(object: T, fallback: string, style: Common, brand: BrandLink): T {
    const { h, v, minFont, maxFont, focal, opacity = 1, angle = 0, name } = style;
    object.set({ opacity, angle });
    const link = Object.fromEntries(Object.entries(brand).filter(([, value]) => value)) as BrandLink;
    named(object, name ?? fallback, Object.keys(link).length ? link : undefined);
    const layout = Object.fromEntries(Object.entries({ h, v, minFont, maxFont, focal }).filter(([, value]) => value !== undefined));
    if (Object.keys(layout).length) (object as DesignObject).layout = layout as LayoutHints;
    this.canvas.add(object);
    return object;
  }
  /** Set the artboard background. */
  fill(paint: Paint) {
    this.canvas.backgroundColor = this.hex(paint);
    this.background = isRole(paint) ? paint : null;
  }
  text(value: string, left: number, top: number, width: number, style: TextStyle) {
    const { size, color = "text", font = "body", weight = "400", align = "left", spacing = 0, line = 1.16, list, link } = style;
    const role = font === "heading" || font === "body" ? font : undefined;
    const object = new Textbox(value, {
      left, top, width, fontSize: size, fill: this.hex(color), fontFamily: role ? this.theme[role] : font,
      fontWeight: weight, textAlign: align, charSpacing: spacing, lineHeight: line, ...(list ? { list } : {}), ...(link ? { link } : {}),
    });
    if (object.width > width + 0.5) throw new Error(`"${value.slice(0, 40)}" needs ${Math.ceil(object.width)} px, not ${width}`);
    return this.add(object, value.replace(/\s+/g, " ").slice(0, 40), style, { color: isRole(color) ? color : undefined, font: role });
  }
  /** Lay out text and rules one under another. `top`, `middle`, or `bottom` names what `y` refers to. */
  stack(x: number, y: number, width: number, items: StackItem[], place: "top" | "middle" | "bottom" = "top", align: "left" | "center" | "right" = "left") {
    const built = items.map((item) => {
      if (!Array.isArray(item)) {
        const weight = item.weight ?? 3;
        const left = align === "center" ? x + (width - item.rule) / 2 : align === "right" ? x + width - item.rule : x;
        return { object: this.box(left, 0, item.rule, weight, item.color ?? "accent", { name: "Rule" }), height: weight, gap: item.gap ?? 0 };
      }
      const [value, style] = item, inner = style.width ?? width;
      const left = align === "center" ? x + (width - inner) / 2 : align === "right" ? x + width - inner : x;
      const object = this.text(value, left, 0, inner, { align, ...style });
      return { object, height: object.height, gap: style.gap ?? 0 };
    });
    const total = built.reduce((sum, { height, gap }, i) => sum + height + (i ? gap : 0), 0);
    let top = place === "top" ? y : place === "middle" ? y - total / 2 : y - total;
    built.forEach(({ object, height, gap }, i) => {
      if (i) top += gap;
      object.set({ top });
      object.setCoords();
      top += height;
    });
    return { top: top - total, bottom: top, height: total };
  }
  box(left: number, top: number, width: number, height: number, color: Paint | null, style: ShapeStyle = {}) {
    const { round = 0, stroke, strokeWidth = stroke ? 2 : 0 } = style;
    const link = color ?? stroke;
    return this.add(new Rect({
      left, top, width: width - strokeWidth, height: height - strokeWidth, rx: round, ry: round,
      fill: color ? this.hex(color) : "transparent", stroke: stroke ? this.hex(stroke) : null, strokeWidth,
    }), "Panel", style, { color: link && isRole(link) ? link : undefined });
  }
  /** A thin line under a section title. */
  rule(left: number, top: number, width: number, color: Paint, thickness = 1) {
    return this.add(new Line([0, 0, width, 0], { left, top, stroke: this.hex(color), fill: this.hex(color), strokeWidth: thickness }),
      "Section rule", {}, { color: isRole(color) ? color : undefined });
  }
  circle(x: number, y: number, radius: number, color: Paint | null, style: ShapeStyle = {}) {
    const { stroke, strokeWidth = stroke ? 2 : 0 } = style;
    const link = color ?? stroke;
    return this.add(new Circle({
      left: x - radius, top: y - radius, radius: radius - strokeWidth / 2,
      fill: color ? this.hex(color) : "transparent", stroke: stroke ? this.hex(stroke) : null, strokeWidth,
    }), "Circle", style, { color: link && isRole(link) ? link : undefined });
  }
  path(d: string, left: number, top: number, color: Paint | null, style: ShapeStyle & { scale?: number; scaleY?: number } = {}) {
    const { stroke, strokeWidth = stroke ? 2 : 0, scale = 1, scaleY = scale } = style;
    const link = color ?? stroke;
    const object = new Path(d, {
      fill: color ? this.hex(color) : "transparent", stroke: stroke ? this.hex(stroke) : null, strokeWidth,
      strokeUniform: true, scaleX: scale, scaleY,
    });
    object.set({ left, top });
    return this.add(object, "Shape", style, { color: link && isRole(link) ? link : undefined });
  }
  /** An arched panel, measured like a box. */
  arch(left: number, top: number, width: number, height: number, color: Paint | null, style: ShapeStyle = {}) {
    const r = width / 2;
    return this.path(`M0 ${height}L0 ${r}A${r} ${r} 0 0 1 ${width} ${r}L${width} ${height}Z`, left, top, color, { name: "Arch", ...style });
  }
  burst(x: number, y: number, radius: number, points: number, depth: number, color: Paint, style: Common = {}) {
    const shape = Array.from({ length: points * 2 }, (_, i) => {
      const turn = (i * Math.PI) / points - Math.PI / 2, r = i % 2 ? radius * depth : radius;
      return { x: Math.cos(turn) * r, y: Math.sin(turn) * r };
    });
    const object = new Polygon(shape, { fill: this.hex(color), strokeWidth: 0 });
    object.set({ left: x - object.width / 2, top: y - object.height / 2 });
    return this.add(object, "Burst", style, { color: isRole(color) ? color : undefined });
  }
  image(name: string, left: number, top: number, width: number, height: number, style: Common & { blend?: GlobalCompositeOperation; arch?: boolean; circle?: boolean; round?: number } = {}) {
    const media = this.library[name];
    if (!media) throw new Error(`Unknown image ${name}`);
    this.media.set(name, media);
    const object = new FabricImage(media.element, { globalCompositeOperation: style.blend ?? "source-over" });
    coverImage(object, { left, top, width, height }, style.focal);
    const scale = object.scaleX, w = object.width, h = object.height;
    const shape = { left: -w / 2, top: -h / 2 };
    if (style.arch) {
      const r = w / 2;
      object.clipPath = new Path(`M0 ${h}L0 ${r}A${r} ${r} 0 0 1 ${w} ${r}L${w} ${h}Z`, shape);
    }
    if (style.circle) object.clipPath = new Circle({ ...shape, radius: w / 2 });
    if (style.round) object.clipPath = new Rect({ ...shape, width: w, height: h, rx: style.round / scale, ry: style.round / scale });
    return this.add(object, "Picture", style, {});
  }
  /** A replaceable logo slot that brand kits fill. */
  logo(left: number, top: number, size: number, style: Common & { light?: boolean } = {}) {
    const name = style.light ? "logo-light" : "logo-dark", media = this.library[name];
    this.media.set(name, media);
    const object = new FabricImage(media.element);
    object.set({ left, top, scaleX: size / object.width, scaleY: size / object.height });
    return this.add(object, "Logo", style, { logo: true, box: { width: size, height: size } });
  }
  async icon(id: string, left: number, top: number, size: number, color: PaletteRole, style: Common = {}) {
    const object = await makeIcon(id);
    const scale = size / Math.max(object.width, object.height);
    object.set({ left, top, scaleX: scale, scaleY: scale, fill: this.hex(color) });
    object.getObjects().forEach((child) => child.set({ stroke: this.hex(color) }));
    return this.add(object, `${id} icon`, style, { color });
  }
}
