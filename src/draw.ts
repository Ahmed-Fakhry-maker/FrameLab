// Draws single layers in a theme's colors and fonts. The template builder and the CV pages both use
// it, so a template looks the same in the library and in the editor.
import { Circle, FabricImage, Line, Path, Rect, Textbox } from "fabric";
import type { FabricObject } from "fabric";
import { named } from "./editor.ts";
import type { DesignObject } from "./editor.ts";
import { coverImage } from "./resize.ts";
import { fontRoles, paletteRoles } from "./schema.ts";
import type { BrandLink, FontRole, LayoutHints, ListKind, PaletteRole } from "./schema.ts";

export type Theme = Record<PaletteRole | FontRole, string>;
export type Paint = PaletteRole | `#${string}`;
export type Common = LayoutHints & { opacity?: number; angle?: number; name?: string };
export type TextStyle = Common & {
  size: number; color?: Paint; font?: FontRole | (string & {}); weight?: "400" | "700";
  align?: "left" | "center" | "right"; spacing?: number; line?: number; width?: number;
  list?: ListKind; listStart?: number; link?: string;
  /** Starts at the right. "left" and "right" then mean the start and end of a line. */ rtl?: boolean;
};
export type ShapeStyle = Common & { round?: number; stroke?: Paint; strokeWidth?: number };
export type PhotoStyle = Common & { blend?: GlobalCompositeOperation; arch?: boolean; circle?: boolean; round?: number };
/** The style of some letters: paragraph, then letter. */
export type LetterStyles = Record<number, Record<number, object>>;
type Place = { left: number; top: number; width: number };
type Frame = Place & { height: number };

export const isRole = (paint: Paint): paint is PaletteRole => paletteRoles.includes(paint as PaletteRole);
const hex = (theme: Theme, paint: Paint) => (isRole(paint) ? theme[paint] : paint);

/** Give a layer its name, its brand links, and its hints for resizing. */
export function finish<T extends FabricObject>(object: T, fallback: string, style: Common, brand: BrandLink): T {
  const { h, v, minFont, maxFont, focal, opacity = 1, angle = 0, name } = style;
  object.set({ opacity, angle });
  const link = Object.fromEntries(Object.entries(brand).filter(([, value]) => value)) as BrandLink;
  named(object, name ?? fallback, Object.keys(link).length ? link : undefined);
  const layout = Object.fromEntries(Object.entries({ h, v, minFont, maxFont, focal }).filter(([, value]) => value !== undefined));
  if (Object.keys(layout).length) (object as DesignObject).layout = layout as LayoutHints;
  return object;
}
/** Text that wraps at a width. A single word wider than that makes the layer wider. */
export function drawText(theme: Theme, value: string, { left, top, width }: Place, style: TextStyle, styles?: LetterStyles) {
  const { size, color = "text", font = "body", weight = "400", align = "left", spacing = 0, line = 1.16, list, listStart, link, rtl } = style;
  const role = fontRoles.find((item) => item === font);
  const object = new Textbox(value, {
    left, top, width, fontSize: size, fill: hex(theme, color), fontFamily: role ? theme[role] : font,
    fontWeight: weight, textAlign: rtl && align !== "center" ? (align === "left" ? "right" : "left") : align, lineHeight: line,
    // Space between Arabic letters would pull words apart.
    charSpacing: rtl ? 0 : spacing, ...(rtl ? { direction: "rtl" as const } : {}),
    ...(list ? { list } : {}), ...(listStart && listStart > 1 ? { listStart } : {}), ...(link ? { link } : {}), ...(styles ? { styles } : {}),
  });
  return finish(object, value.replace(/\s+/g, " ").slice(0, 40), style, { color: isRole(color) ? color : undefined, font: role });
}
export function drawBox(theme: Theme, { left, top, width, height }: Frame, color: Paint | null, style: ShapeStyle = {}) {
  const { round = 0, stroke, strokeWidth = stroke ? 2 : 0 } = style;
  const link = color ?? stroke;
  return finish(new Rect({
    left, top, width: width - strokeWidth, height: height - strokeWidth, rx: round, ry: round,
    fill: color ? hex(theme, color) : "transparent", stroke: stroke ? hex(theme, stroke) : null, strokeWidth,
  }), "Panel", style, { color: link && isRole(link) ? link : undefined });
}
/** A thin line, such as the one under a section title. */
export function drawRule(theme: Theme, { left, top, width }: Place, color: Paint, thickness = 1) {
  return finish(new Line([0, 0, width, 0], { left, top, stroke: hex(theme, color), fill: hex(theme, color), strokeWidth: thickness }),
    "Section rule", {}, { color: isRole(color) ? color : undefined });
}
/** A picture that fills a frame. */
export function drawPhoto(element: HTMLImageElement, { left, top, width, height }: Frame, style: PhotoStyle = {}) {
  const object = new FabricImage(element, { globalCompositeOperation: style.blend ?? "source-over" });
  coverImage(object, { left, top, width, height }, style.focal);
  const scale = object.scaleX, w = object.width, h = object.height;
  const shape = { left: -w / 2, top: -h / 2 };
  if (style.arch) {
    const r = w / 2;
    object.clipPath = new Path(`M0 ${h}L0 ${r}A${r} ${r} 0 0 1 ${w} ${r}L${w} ${h}Z`, shape);
  }
  if (style.circle) object.clipPath = new Circle({ ...shape, radius: w / 2 });
  if (style.round) object.clipPath = new Rect({ ...shape, width: w, height: h, rx: style.round / scale, ry: style.round / scale });
  return finish(object, "Picture", style, {});
}
