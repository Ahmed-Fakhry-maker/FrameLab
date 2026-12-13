// Draws a picture's recipe onto the canvas. The stored original is never changed:
// Fabric saves `_originalElement` and draws `_element`.
import { FabricImage, Point } from "fabric";
import type { FabricObject, StaticCanvas } from "fabric";
import type { DesignObject } from "./editor.ts";
import { adjustPixels, isNeutral, sharpenRadius } from "./photo.ts";
import type { CropBox } from "./photo.ts";
import type { PhotoAdjust } from "./schema.ts";

type Drawable = HTMLImageElement | HTMLCanvasElement;
/** The parts of a Fabric picture that separate the original from what is drawn. */
type Internals = { _element: Drawable; _originalElement: Drawable; _filterScalingX: number; _filterScalingY: number };
const inside = (image: FabricImage) => image as unknown as Internals;
const sizeOf = (source: Drawable) => ({
  width: (source as HTMLImageElement).naturalWidth || source.width,
  height: (source as HTMLImageElement).naturalHeight || source.height,
});

// Crops are measured on the original, even while a smaller preview is on screen.
FabricImage.prototype.getOriginalSize = function (this: FabricImage) {
  const source = inside(this)._originalElement;
  return source ? sizeOf(source) : { width: 0, height: 0 };
};
// Opening, undoing, pasting, and duplicating all create pictures here.
const load = FabricImage.fromObject;
FabricImage.fromObject = async function (this: typeof FabricImage, ...args: Parameters<typeof load>) {
  const image = await load.apply(this, args);
  // A design must still open when one edited picture cannot be drawn.
  await renderPhoto(image as FabricImage).catch(() => {});
  return image;
} as typeof load;

const newCanvas = (width: number, height: number) =>
  Object.assign(document.createElement("canvas"), { width, height });
/** Pixels handled before the page gets a chance to respond. */
const STRIP = 1_700_000;
/** Apply a recipe to a whole picture, drawn at `width` pixels wide. */
export async function drawPhoto(source: Drawable, width: number, adjust: PhotoAdjust, stale = () => false) {
  const natural = sizeOf(source);
  const height = Math.max(1, Math.round(natural.height * width / natural.width));
  const radius = sharpenRadius(Math.max(natural.width, natural.height), width / natural.width);
  const margin = adjust.sharpness ? radius : 0;
  const rows = Math.max(16, Math.floor(STRIP / width));
  const result = newCanvas(width, height), output = result.getContext("2d");
  const strip = newCanvas(width, Math.min(height, rows + margin * 2)), input = strip.getContext("2d", { willReadFrequently: true });
  if (!output || !input) throw new Error("The picture is too large for this browser");
  input.imageSmoothingQuality = "high";
  for (let y = 0; y < height; y += rows) {
    if (y) await new Promise((resolve) => setTimeout(resolve));
    if (stale()) return null;
    const top = Math.max(0, y - margin), end = Math.min(height, y + rows), tall = Math.min(height, end + margin) - top;
    input.clearRect(0, 0, strip.width, strip.height);
    input.drawImage(source, 0, -top, width, height);
    const { data } = input.getImageData(0, 0, width, tall);
    output.putImageData(new ImageData(adjustPixels(data, width, tall, adjust, radius, y - top, end - top), width, end - y), 0, y);
  }
  return result;
}

const PREVIEW_SIDE = 1280, DRAFT_SIDE = 640;
const recent = new Map<string, HTMLCanvasElement>();
function keep(key: string, picture: HTMLCanvasElement) {
  recent.delete(key);
  recent.set(key, picture);
  // Undo and thumbnails reuse previews. A few are enough, because each can take several megabytes.
  while (recent.size > 8) recent.delete(recent.keys().next().value!);
}
const runs = new WeakMap<FabricImage, number>();

/** Show a picture's current recipe. `draft` follows a moving slider and `full` is for exports. */
export async function renderPhoto(image: FabricImage, quality: "draft" | "preview" | "full" = "preview") {
  const run = (runs.get(image) ?? 0) + 1;
  runs.set(image, run);
  const picture = inside(image), source = picture._originalElement;
  const { adjust } = image as DesignObject;
  const show = (element: Drawable) => {
    picture._element = element;
    const drawn = sizeOf(element), original = sizeOf(source);
    picture._filterScalingX = drawn.width / original.width || 1;
    picture._filterScalingY = drawn.height / original.height || 1;
    image.set("dirty", true);
    image.group?.set("dirty", true);
    image.canvas?.requestRenderAll();
  };
  const natural = sizeOf(source);
  if (!adjust || isNeutral(adjust) || !natural.width || !natural.height) {
    if (picture._element !== source) show(source);
    return;
  }
  if (picture._element === source) picture._filterScalingX = picture._filterScalingY = 1;
  // Show enough detail in the visible part, however tightly the picture is cropped.
  const shown = Math.max(1, Math.min(Math.max(natural.width, natural.height), Math.max(image.width, image.height)));
  const side = quality === "draft" ? DRAFT_SIDE : PREVIEW_SIDE;
  const scale = quality === "full" ? 1
    : Math.min(1, side / shown, 4096 / Math.max(natural.width, natural.height));
  const width = Math.max(1, Math.round(natural.width * scale));
  const key = `${(source as HTMLImageElement).src}|${width}|${JSON.stringify(adjust)}`;
  const known = recent.get(key);
  const stale = () => runs.get(image) !== run;
  const result = known ?? await drawPhoto(source, width, adjust, stale);
  if (!result || stale()) return;
  if (quality === "preview") keep(key, result);
  show(result);
}
function pictures(objects: FabricObject[]): FabricImage[] {
  return objects.flatMap((object) => object instanceof FabricImage ? [object]
    : "getObjects" in object ? pictures((object as unknown as { getObjects(): FabricObject[] }).getObjects()) : []);
}
/** Redraw every edited picture at its original resolution, one at a time to limit memory. */
export async function renderFullPhotos(canvas: StaticCanvas) {
  for (const image of pictures(canvas.getObjects())) await renderPhoto(image, "full");
}

/** Crop to a part of the original, leaving the visible part exactly where it was. */
export function cropPhoto(image: FabricImage, box: CropBox) {
  const matrix = image.calcOwnMatrix();
  const dx = box.x + box.width / 2 - (image.cropX + image.width / 2);
  const dy = box.y + box.height / 2 - (image.cropY + image.height / 2);
  image.set({ cropX: box.x, cropY: box.y, width: box.width, height: box.height });
  const [a, b, c, d, e, f] = matrix;
  image.setXY(new Point(a * dx + c * dy + e, b * dx + d * dy + f), "center", "center");
  image.setCoords();
}
