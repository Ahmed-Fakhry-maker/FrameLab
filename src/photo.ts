// Photo edits without browser dependencies. A picture keeps its original file and a
// small recipe. Previews and exports run these same functions, so they look alike.
import type { PhotoAdjust } from "./schema.ts";

export const adjustKeys = ["exposure", "contrast", "saturation", "warmth", "sharpness"] as const;
export type AdjustKey = (typeof adjustKeys)[number];

/** Presets are ordinary recipes, so every one can be fine-tuned afterwards. */
export const photoPresets: { id: string; name: string; adjust: PhotoAdjust }[] = [
  { id: "original", name: "Original", adjust: {} },
  { id: "vivid", name: "Vivid", adjust: { exposure: 6, contrast: 18, saturation: 35, sharpness: 15 } },
  { id: "soft", name: "Soft", adjust: { exposure: 14, contrast: -22, saturation: -12, warmth: 6 } },
  { id: "golden", name: "Golden", adjust: { exposure: 8, contrast: 8, saturation: 12, warmth: 38 } },
  { id: "cool", name: "Cool", adjust: { contrast: 10, saturation: -8, warmth: -34 } },
  { id: "faded", name: "Faded", adjust: { exposure: 10, contrast: -32, saturation: -38, warmth: 16 } },
  { id: "mono", name: "Mono", adjust: { contrast: 8, saturation: -100 } },
  { id: "noir", name: "Noir", adjust: { exposure: -8, contrast: 48, saturation: -100, sharpness: 20 } },
];
export const sameAdjust = (a: PhotoAdjust = {}, b: PhotoAdjust = {}) =>
  adjustKeys.every((key) => (a[key] ?? 0) === (b[key] ?? 0));
export const isNeutral = (adjust?: PhotoAdjust) => sameAdjust(adjust);

/** Sharpening looks at neighbors this far away, so it looks the same at every size. */
export const sharpenRadius = (longestSide: number, scale = 1) =>
  Math.max(1, Math.round(Math.max(1, longestSide / 1280) * scale));

/**
 * Adjust the rows `from` to `to` of some RGBA pixels. Rows outside that range are only
 * read, which lets a large photo be processed in strips that match at the seams.
 */
export function adjustPixels(
  data: Uint8ClampedArray, width: number, height: number, adjust: PhotoAdjust, radius = 1, from = 0, to = height,
) {
  const { exposure = 0, contrast = 0, saturation = 0, warmth = 0, sharpness = 0 } = adjust;
  const gain = 2 ** (exposure / 100);
  const slope = contrast >= 0 ? 1 + (contrast / 100) * 1.5 : 1 + (contrast / 100) * 0.8;
  const tone = Float32Array.from({ length: 256 }, (_, value) => (value * gain - 127.5) * slope + 127.5);
  const color = 1 + saturation / 100;
  const red = 1 + warmth / 100 * 0.25, blue = 1 - warmth / 100 * 0.25;
  const amount = sharpness / 100 * 1.5;
  const out = new Uint8ClampedArray(width * (to - from) * 4);
  const luma = (at: number) => data[at] * 0.2126 + data[at + 1] * 0.7152 + data[at + 2] * 0.0722;
  for (let y = from, target = 0; y < to; y++) for (let x = 0; x < width; x++, target += 4) {
    const at = (y * width + x) * 4, alpha = data[at + 3];
    if (!alpha) continue;
    let detail = 0;
    if (amount) {
      const here = luma(at);
      const left = Math.max(0, x - radius), right = Math.min(width - 1, x + radius);
      const top = Math.max(0, y - radius), bottom = Math.min(height - 1, y + radius);
      let sum = 0;
      for (const near of [(y * width + left) * 4, (y * width + right) * 4, (top * width + x) * 4, (bottom * width + x) * 4])
        // Transparent neighbors have no real color, and would draw a halo around cutouts.
        sum += data[near + 3] ? luma(near) : here;
      detail = (here - sum / 4) * amount;
    }
    const r = tone[data[at]] + detail, g = tone[data[at + 1]] + detail, b = tone[data[at + 2]] + detail;
    const gray = r * 0.2126 + g * 0.7152 + b * 0.0722;
    out[target] = (gray + (r - gray) * color) * red;
    out[target + 1] = gray + (g - gray) * color;
    out[target + 2] = (gray + (b - gray) * color) * blue;
    out[target + 3] = alpha;
  }
  return out;
}

// Cropping. Boxes are in pixels of the original picture.
export type CropBox = { x: number; y: number; width: number; height: number };
type Size = { width: number; height: number };
export type Corner = "nw" | "ne" | "sw" | "se";
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const smallest = (picture: Size) => Math.max(1, Math.min(picture.width, picture.height) * 0.05);

export const moveCrop = (box: CropBox, dx: number, dy: number, picture: Size): CropBox => ({
  ...box,
  x: clamp(box.x + dx, 0, picture.width - box.width),
  y: clamp(box.y + dy, 0, picture.height - box.height),
});
/** Drag one corner while the opposite one stays put. `ratio` is width over height. */
export function resizeCrop(box: CropBox, corner: Corner, dx: number, dy: number, picture: Size, ratio?: number): CropBox {
  const west = corner.endsWith("w"), north = corner.startsWith("n");
  const anchorX = west ? box.x + box.width : box.x, anchorY = north ? box.y + box.height : box.y;
  const roomX = west ? anchorX : picture.width - anchorX, roomY = north ? anchorY : picture.height - anchorY;
  const least = smallest(picture);
  let width = clamp(box.width + (west ? -dx : dx), Math.min(least, roomX), roomX);
  let height = clamp(box.height + (north ? -dy : dy), Math.min(least, roomY), roomY);
  if (ratio) {
    // Follow whichever direction moved further, then stay inside the picture.
    width = Math.abs(dx) >= Math.abs(dy * ratio) ? width : height * ratio;
    width = Math.min(Math.max(width, least, least * ratio), roomX, roomY * ratio);
    height = width / ratio;
  }
  return { x: west ? anchorX - width : anchorX, y: north ? anchorY - height : anchorY, width, height };
}
/** The largest box of this shape around the middle of the current one. */
export function shapeCrop(box: CropBox, ratio: number, picture: Size): CropBox {
  const width = Math.min(picture.width, picture.height * ratio), height = width / ratio;
  return moveCrop({ x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height }, 0, 0, picture);
}
