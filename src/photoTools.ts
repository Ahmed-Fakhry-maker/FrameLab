// Connects the cutout and erase dialogs to the photo worker and to stored media.
import { addAsset, assetPicture } from "./assets.ts";
import type { Pixels } from "./cutout.ts";
import type { Patch } from "./erase.ts";
import { drawPhoto, newCanvas, sizeOf } from "./photoRender.ts";
import type { Drawable } from "./photoRender.ts";
import type { PhotoReply, PhotoTasks } from "./photoWorker.ts";
import { ASSET } from "./schema.ts";
import type { PhotoCutout, PhotoPatch } from "./schema.ts";

/** Longest side of the picture people paint on, and of the saved mask. */
const WORK_SIDE = 1280;
/** The most pixels examined for one erased object. Larger areas are repaired at reduced detail. */
const ERASE_PIXELS = 3_000_000;

export class Cancelled extends Error {}
/** Run one job in its own worker. Cancelling stops it at once. */
export function runPhotoTask<Name extends keyof PhotoTasks>(
  task: Name, input: PhotoTasks[Name]["input"], signal: AbortSignal, onProgress?: (done: number) => void,
) {
  return new Promise<PhotoTasks[Name]["output"]>((resolve, reject) => {
    if (signal.aborted) { reject(new Cancelled()); return; }
    const worker = new Worker(new URL("./photoWorker.ts", import.meta.url), { type: "module" });
    const stop = () => finish(() => reject(new Cancelled()));
    const finish = (then: () => void) => { worker.terminate(); signal.removeEventListener("abort", stop); then(); };
    signal.addEventListener("abort", stop);
    worker.onerror = () => finish(() => reject(new Error("The photo tool could not run")));
    worker.onmessage = ({ data }: MessageEvent<PhotoReply>) => {
      if ("progress" in data) onProgress?.(data.progress);
      else if ("error" in data) finish(() => reject(new Error(data.error)));
      else finish(() => resolve(data.result as PhotoTasks[Name]["output"]));
    };
    worker.postMessage({ task, ...input });
  });
}

const context = (canvas: HTMLCanvasElement) => {
  const found = canvas.getContext("2d", { willReadFrequently: true });
  if (!found) throw new Error("The picture is too large for this browser");
  return found;
};
export function pixelsOf(canvas: HTMLCanvasElement): Pixels {
  const { width, height } = canvas;
  return { data: context(canvas).getImageData(0, 0, width, height).data, width, height };
}
export const toPicture = ({ data, width, height }: Pixels) => {
  const canvas = newCanvas(width, height);
  context(canvas).putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
  return canvas;
};
/** A picture that is only see-through or solid, for drawing with and for saving. */
export function maskPicture(alpha: Uint8ClampedArray, width: number, height: number) {
  const data = new Uint8ClampedArray(alpha.length * 4);
  for (let i = 0; i < alpha.length; i++) data[i * 4 + 3] = alpha[i];
  return toPicture({ data, width, height });
}
const save = async (canvas: HTMLCanvasElement) => {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The edited picture could not be saved");
  return ASSET + await addAsset(blob);
};

/** The photo with earlier repairs, at the size used for painting. */
export async function workingCopy(source: Drawable, retouch?: PhotoPatch[]) {
  const { width, height } = sizeOf(source);
  if (!width || !height) throw new Error("The picture has no size");
  return (await drawPhoto(source, Math.max(1, Math.round(width * Math.min(1, WORK_SIDE / Math.max(width, height)))), { retouch }))!;
}
/** Read a saved mask back, or null when there is none or its file is missing. */
export async function readMask(cutout: PhotoCutout | undefined, width: number, height: number) {
  const picture = cutout && await assetPicture(cutout.mask);
  if (!picture) return null;
  const canvas = newCanvas(width, height);
  context(canvas).drawImage(picture, 0, 0, width, height);
  return pixelsOf(canvas).data.filter((_, at) => at % 4 === 3);
}
export async function saveCutout(pixels: Pixels, alpha: Uint8ClampedArray, signal: AbortSignal): Promise<PhotoCutout> {
  const { width, height } = pixels;
  const edge = await runPhotoTask("edge", { pixels, alpha }, signal);
  return { mask: await save(maskPicture(alpha, width, height)), edge: await save(toPicture({ data: edge, width, height })) };
}

/** A repair that has been shown but not stored yet. */
export type Repair = { picture: HTMLCanvasElement; x: number; y: number; width: number; height: number };
/**
 * Erase whatever was painted. `current` is the painting-sized photo with all repairs so far.
 * Returns null when there is too little of the photo left to copy from.
 */
export async function eraseObject(
  source: Drawable, done: (PhotoPatch | Repair)[], painted: HTMLCanvasElement, signal: AbortSignal, onProgress: (done: number) => void,
): Promise<Repair | null> {
  const natural = sizeOf(source), scale = natural.width / painted.width, marks = pixelsOf(painted);
  let left = painted.width, top = painted.height, right = -1, bottom = -1;
  for (let i = 0; i < marks.width * marks.height; i++) if (marks.data[i * 4 + 3] > 60) {
    const x = i % marks.width, y = (i / marks.width) | 0;
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (right < 0) return null;
  // Copy from around the object first. Nearby texture fits best, and it keeps the work small.
  const room = Math.max(64, Math.max(right - left, bottom - top) * 0.9);
  const x0 = Math.floor(Math.max(0, left - room) * scale), y0 = Math.floor(Math.max(0, top - room) * scale);
  const x1 = Math.min(natural.width, Math.ceil((right + 1 + room) * scale)), y1 = Math.min(natural.height, Math.ceil((bottom + 1 + room) * scale));
  const width = x1 - x0, height = y1 - y0, detail = Math.min(1, Math.sqrt(ERASE_PIXELS / (width * height)));
  const area = newCanvas(Math.max(1, Math.round(width * detail)), Math.max(1, Math.round(height * detail)));
  const spanX = area.width / width, spanY = area.height / height, draw = context(area);
  draw.imageSmoothingQuality = "high";
  draw.drawImage(source, x0, y0, width, height, 0, 0, area.width, area.height);
  for (const patch of done) {
    const picture = "picture" in patch ? patch.picture : await assetPicture(patch.src);
    if (picture) draw.drawImage(picture, (patch.x - x0) * spanX, (patch.y - y0) * spanY, patch.width * spanX, patch.height * spanY);
  }
  const pixels = pixelsOf(area);
  draw.clearRect(0, 0, area.width, area.height);
  draw.drawImage(painted, x0 / scale, y0 / scale, width / scale, height / scale, 0, 0, area.width, area.height);
  const hole = Uint8Array.from({ length: area.width * area.height }, ((data) => (_: unknown, i: number) => data[i * 4 + 3] > 60 ? 1 : 0)(pixelsOf(area).data));
  const patch: Patch | null = await runPhotoTask("erase", { pixels, painted: hole }, signal, onProgress);
  return patch && {
    picture: toPicture(patch), x: x0 + patch.x / spanX, y: y0 + patch.y / spanY, width: patch.width / spanX, height: patch.height / spanY,
  };
}
export async function saveRepairs(repairs: Repair[]): Promise<PhotoPatch[]> {
  const saved: PhotoPatch[] = [];
  for (const { picture, ...place } of repairs) saved.push({ src: await save(picture), ...place });
  return saved;
}
