// A small layout toolkit for template authors. Objects are real editor objects,
// so text is measured with the same fonts and line breaks people will edit.
import { Circle, FabricImage, Path, Polygon, StaticCanvas } from "fabric";
import type { FabricObject } from "fabric";
import { drawBox, drawPhoto, drawRule, drawText, finish, isRole } from "../../src/draw.ts";
import type { Common, Paint, PhotoStyle, ShapeStyle, TextStyle, Theme } from "../../src/draw.ts";
import { makeIcon } from "../../src/icons.ts";
import type { BrandLink, PaletteRole } from "../../src/schema.ts";
import type { CvInfo } from "../../src/cvInfo.ts";

export type { Paint, TextStyle, Theme } from "../../src/draw.ts";
type StackItem = [string, TextStyle & { gap?: number }] | { rule: number; color?: Paint; weight?: number; gap?: number };
export type Definition = {
  id: string; name: string; tags: string[]; theme: Theme; size?: { width: number; height: number };
  /** Required for CVs and cover letters. */
  cv?: CvInfo;
  draw: (studio: Studio) => void | Promise<void>;
};

export type Media = { id: string; element: HTMLImageElement; src: string; credit: string; file: string };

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
    this.canvas.add(finish(object, fallback, style, brand));
    return object;
  }
  /** Add layers drawn elsewhere, such as a page of a CV. */
  adopt(objects: FabricObject[]) { this.canvas.add(...objects); }
  /** A picture from the library, noted so the template credits it. */
  use(name: string) {
    const media = this.library[name];
    if (!media) throw new Error(`Unknown image ${name}`);
    this.media.set(name, media);
    return media;
  }
  /** Set the artboard background. */
  fill(paint: Paint) {
    this.canvas.backgroundColor = this.hex(paint);
    this.background = isRole(paint) ? paint : null;
  }
  text(value: string, left: number, top: number, width: number, style: TextStyle) {
    const object = drawText(this.theme, value, { left, top, width }, style);
    if (object.width > width + 0.5) throw new Error(`"${value.slice(0, 40)}" needs ${Math.ceil(object.width)} px, not ${width}`);
    this.canvas.add(object);
    return object;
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
    const object = drawBox(this.theme, { left, top, width, height }, color, style);
    this.canvas.add(object);
    return object;
  }
  /** A thin line under a section title. */
  rule(left: number, top: number, width: number, color: Paint, thickness = 1) {
    const object = drawRule(this.theme, { left, top, width }, color, thickness);
    this.canvas.add(object);
    return object;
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
  image(name: string, left: number, top: number, width: number, height: number, style: PhotoStyle = {}) {
    const object = drawPhoto(this.use(name).element, { left, top, width, height }, style);
    this.canvas.add(object);
    return object;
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
