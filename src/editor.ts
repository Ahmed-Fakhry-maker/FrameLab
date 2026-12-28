import {
  Rect,
  Circle,
  Textbox,
  FabricImage,
  FabricObject,
  Line,
  Path,
  Polygon,
  Group,
} from "fabric";
import type { StaticCanvas } from "fabric";
import { addAsset, assetUrl } from "./assets.ts";
import { fontAvailable, loadFonts } from "./fonts.ts";
import type { BrandLink, ChartLink, ConnectorLink, Entrance, LayerVideo, LayoutHints, ListKind, Panel, PhotoAdjust, PhotoCutout, PhotoPatch } from "./schema.ts";
import "./text.ts";
FabricObject.customProperties = ["id", "layerName", "iconName", "brand", "layout", "link", "list", "listStart", "adjust", "cutout", "retouch", "entrance", "video", "panel", "connector", "chart"];
Object.assign(FabricObject.ownDefaults, { originX: "left", originY: "top" });
// Fabric leaves locks out of saved layers. Write them only when they are on, so other layers stay the same.
const lockKeys = ["lockMovementX", "lockMovementY", "lockScalingX", "lockScalingY", "lockRotation"] as const, toObject = FabricObject.prototype.toObject;
FabricObject.prototype.toObject = function (this: DesignObject, include: never[] = []) {
  // Fabric holds text still while someone types in it, and keeps its own settings aside until then.
  const typing = this as { isEditing?: boolean; _savedProps?: Partial<DesignObject> }, kept = typing.isEditing ? typing._savedProps : undefined;
  const locked = this.connector ? [] : lockKeys.filter((key) => kept?.[key] ?? this[key]);
  return { ...toObject.call(this, include), ...Object.fromEntries(locked.map((key) => [key, true])) };
} as typeof toObject;
export type DesignObject = FabricObject & {
  id?: string;
  layerName?: string;
  iconName?: string;
  brand?: BrandLink;
  layout?: LayoutHints;
  adjust?: PhotoAdjust;
  /** Hides a photo's background. */
  cutout?: PhotoCutout;
  /** Covers objects erased from a photo. */
  retouch?: PhotoPatch[];
  entrance?: Entrance;
  video?: LayerVideo;
  /** Makes a text layer a sticky note or a section on a whiteboard. */
  panel?: Panel;
  /** Makes a path follow two other layers. */
  connector?: ConnectorLink;
  /** Makes a group show a chart from a spreadsheet. */
  chart?: ChartLink;
  /** Where this layer leads when clicked in a PDF. */
  link?: string;
  /** Marks every line of a text layer as a list item. */
  list?: ListKind;
  /** The number a numbered list starts from, when that is not 1. */
  listStart?: number;
};
export const palette = [
  "#234b37",
  "#7d9471",
  "#b9c6aa",
  "#e5e6d6",
  "#f6f3e9",
  "#d5bda0",
  "#c77b59",
  "#272b28",
];
/** Starting fonts for new text, with a bundled stand-in where the system font is absent. */
export const defaultFonts = () => ({
  heading: fontAvailable("Georgia") ? "Georgia" : "Lora",
  body: fontAvailable("Arial") ? "Arial" : "DM Sans",
});
export function named<T extends FabricObject>(object: T, name: string, brand?: BrandLink): T {
  Object.assign(object, {
    id: crypto.randomUUID(),
    layerName: name,
    ...(brand ? { brand } : {}),
    cornerColor: "#ffffff",
    cornerStrokeColor: "#43745b",
    borderColor: "#43745b",
    cornerSize: 8,
    transparentCorners: false,
    borderScaleFactor: 1.4,
    padding: 2,
  });
  return object;
}
/** Store the original picture once, then draw it from its stored copy. */
export async function loadDesignImage(source: Blob | string) {
  return FabricImage.fromURL(assetUrl(await addAsset(source)));
}
/** Give an object and everything inside it a new identity after copying. */
export function freshIds<T extends FabricObject>(object: T): T {
  const visit = (item: FabricObject) => {
    Object.assign(item, { id: crypto.randomUUID() });
    if (item instanceof Group) item.getObjects().forEach(visit);
  };
  visit(object);
  return object;
}
export function exportSVG(canvas: StaticCanvas): string {
  let svg = canvas.toSVG();
  const applyBlend = (objects: FabricObject[]) => {
    for (const object of objects) {
      const id = (object as DesignObject).id;
      if (id && object.globalCompositeOperation === "multiply") {
        svg = svg.replace(
          `id="${id}"`,
          `id="${id}" style="mix-blend-mode:multiply"`,
        );
      }
      if ("getObjects" in object && typeof object.getObjects === "function")
        applyBlend(object.getObjects());
    }
  };
  applyBlend(canvas.getObjects());
  return svg;
}
export async function seedCanvas(canvas: StaticCanvas) {
  canvas.backgroundColor = "#f6f3e9";
  const fonts = defaultFonts();
  await loadFonts(Object.values(fonts));
  const image = await loadDesignImage("/images/botanical.jpg");
  image.set({
    left: 0,
    top: 242,
    scaleX: 540 / image.width,
    scaleY: 540 / image.width,
    globalCompositeOperation: "multiply",
  });
  canvas.add(named(image, "Botanical photograph"));
  canvas.add(
    named(
      new Rect({ left: 0, top: 0, width: 540, height: 288, fill: "#f6f3e9" }),
      "Cream background",
      { color: "background" },
    ),
  );
  canvas.add(
    named(
      new Textbox("THE BOTANICAL EDIT", {
        left: 42,
        top: 39,
        width: 420,
        fontFamily: fonts.body,
        fontSize: 11,
        charSpacing: 220,
        fill: "#35503a",
      }),
      "Edition label",
      { color: "text", font: "body" },
    ),
  );
  canvas.add(
    named(
      new Textbox("Let good\nthings grow.", {
        left: 38,
        top: 87,
        width: 470,
        fontFamily: fonts.heading,
        fontSize: 80,
        lineHeight: 0.99,
        charSpacing: -45,
        fill: "#294836",
      }),
      "Let good things grow.",
      { color: "primary", font: "heading" },
    ),
  );
  canvas.add(
    named(
      new Textbox("A little care. A lot of possibility.", {
        left: 43,
        top: 275,
        width: 450,
        fontFamily: fonts.body,
        fontSize: 14,
        fill: "#35503a",
      }),
      "Supporting text",
      { color: "text", font: "body" },
    ),
  );
  canvas.add(
    named(
      new Rect({ left: 0, top: 647, width: 540, height: 53, fill: "#294836" }),
      "Forest green footer",
      { color: "primary" },
    ),
  );
  canvas.add(
    named(
      new Textbox("ROOTED IN THE EVERYDAY", {
        left: 30,
        top: 668,
        width: 365,
        fontFamily: fonts.body,
        fontSize: 9,
        charSpacing: 170,
        fill: "#f6f3e9",
      }),
      "Footer text",
      { color: "background", font: "body" },
    ),
  );
  canvas.add(
    named(
      new Textbox("EST. 2024", {
        left: 428,
        top: 668,
        width: 90,
        fontFamily: fonts.body,
        fontSize: 9,
        charSpacing: 100,
        fill: "#f6f3e9",
      }),
      "Established",
      { color: "background", font: "body" },
    ),
  );
  canvas.renderAll();
}
export function makeElement(kind: string, color = "#7d9471"): FabricObject {
  const base = { left: 180, top: 240, fill: color };
  if (kind === "circle")
    return named(new Circle({ ...base, radius: 65 }), "Circle");
  if (kind === "triangle")
    return named(
      new Polygon(
        [
          { x: 65, y: 0 },
          { x: 130, y: 120 },
          { x: 0, y: 120 },
        ],
        base,
      ),
      "Triangle",
    );
  if (kind === "line")
    return named(
      new Line([0, 0, 180, 0], { ...base, stroke: color, strokeWidth: 3 }),
      "Line",
    );
  if (kind === "star") {
    const points = Array.from({ length: 16 }, (_, i) => {
      const a = (i * Math.PI) / 8 - Math.PI / 2;
      const r = i % 2 ? 35 : 65;
      return { x: 65 + Math.cos(a) * r, y: 65 + Math.sin(a) * r };
    });
    return named(new Polygon(points, base), "Starburst");
  }
  if (kind === "heart")
    return named(
      new Path(
        "M 50 90 C 0 55 0 0 28 5 C 45 5 50 20 50 20 C 50 20 60 0 78 5 C 110 10 100 60 50 90 Z",
        base,
      ),
      "Heart",
    );
  if (kind === "arch")
    return named(
      new Path("M 0 160 L 0 65 A 65 65 0 0 1 130 65 L 130 160 Z", base),
      "Arch",
    );
  return named(
    new Rect({
      ...base,
      width: 140,
      height: 110,
      rx: kind === "rounded" ? 22 : 0,
      ry: kind === "rounded" ? 22 : 0,
    }),
    kind === "rounded" ? "Rounded rectangle" : "Rectangle",
  );
}
