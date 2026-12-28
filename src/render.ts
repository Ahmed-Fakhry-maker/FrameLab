// Offscreen rendering. Anything that produces or exports an artboard goes
// through here, so previews, exports, and saved data come from the same canvas.
import { StaticCanvas } from "fabric";
import type { Canvas } from "fabric";
import { dehydrate, embedMedia, hydrate, toDataUrl } from "./assets.ts";
import { exportSVG } from "./editor.ts";
import { fontFaces, fontsIn, loadFonts } from "./fonts.ts";
import type { HandoutLayout } from "./handout.ts";
import type { PdfInfo } from "./pdf.ts";
import { renderFullPhotos } from "./photoRender.ts";
import type { CanvasJson, Page } from "./schema.ts";

export const PAPER = "#f6f3e9";
type Surface = Pick<Page, "json" | "width" | "height">;

export const serialize = (canvas: Canvas | StaticCanvas) =>
  JSON.stringify(dehydrate(canvas.toJSON() as CanvasJson));

export async function openSurface({ json, width, height }: Surface) {
  const canvas = new StaticCanvas(undefined, {
    width, height, enableRetinaScaling: false, renderOnAddRemove: false, backgroundColor: PAPER,
  });
  try {
    if (json) {
      const source = hydrate(json);
      await loadFonts(fontsIn(source));
      await canvas.loadFromJSON(source);
    }
    return canvas;
  } catch (error) {
    void canvas.dispose();
    throw error;
  }
}
export async function withSurface<T>(page: Surface, task: (canvas: StaticCanvas) => T | Promise<T>) {
  const canvas = await openSurface(page);
  try { return await task(canvas); }
  finally { void canvas.dispose(); }
}

/** Wait until the browser has nothing more urgent to do, such as answering a tap. */
export const idle = (timeout = 400) => new Promise<void>((resolve) => {
  if ("requestIdleCallback" in window) requestIdleCallback(() => resolve(), { timeout });
  else setTimeout(resolve, 16);
});

const THUMBNAIL_SIDE = 480;
export async function thumbnail(canvas: Canvas | StaticCanvas) {
  const side = Math.max(canvas.getWidth(), canvas.getHeight());
  const picture = canvas.toCanvasElement(THUMBNAIL_SIDE / side);
  // Unlike toDataURL, toBlob compresses the picture without blocking the page.
  const blob = await new Promise<Blob | null>((resolve) => picture.toBlob(resolve, "image/webp", 0.82));
  if (!blob) throw new Error("The preview could not be drawn");
  return toDataUrl(blob);
}
/** Rewrite generated JSON exactly as the editor would save it, so opening it is not an edit. */
export const canonical = (page: Surface) => withSurface(page, serialize);

export type ExportFormat = "PNG" | "SVG" | "PDF";
export async function exportPage(page: Surface, format: Exclude<ExportFormat, "PDF">, scale: number): Promise<Blob> {
  return withSurface(page, async (canvas) => {
    await renderFullPhotos(canvas);
    if (format === "SVG") {
      const svg = await embedMedia(exportSVG(canvas));
      const faces = page.json ? await fontFaces(fontsIn(JSON.parse(page.json) as CanvasJson)) : "";
      const markup = faces ? svg.replace("</defs>", `<style>${faces}</style></defs>`) : svg;
      return new Blob([markup], { type: "image/svg+xml" });
    }
    const data = canvas.toDataURL({ format: "png", multiplier: scale, enableRetinaScaling: false });
    if (!data.startsWith("data:image/png")) throw new Error("The image is too large for this browser");
    return (await fetch(data)).blob();
  });
}
/** A page as a picture to send. JPG cannot see through, so it is drawn on white. */
export async function pagePicture(page: Surface, format: "png" | "jpg", scale: number): Promise<Blob> {
  return withSurface(page, async (canvas) => {
    await renderFullPhotos(canvas);
    let picture = canvas.toCanvasElement(scale);
    if (format === "jpg") {
      const white = document.createElement("canvas"), context = white.getContext("2d")!;
      white.width = picture.width; white.height = picture.height;
      context.fillStyle = "#ffffff"; context.fillRect(0, 0, white.width, white.height); context.drawImage(picture, 0, 0);
      picture = white;
    }
    const blob = await new Promise<Blob | null>((resolve) => picture.toBlob(resolve, format === "jpg" ? "image/jpeg" : "image/png", 0.92));
    if (!blob) throw new Error("The image is too large for this browser");
    return blob;
  });
}
/** Write one or more artboards as a single PDF with real text. */
export const exportPdf = async (pages: Page[], scale: number, title: string, handout?: HandoutLayout, info?: PdfInfo) => {
  const { writePdf } = await import("./pdf.ts");
  return handout ? (await import("./handout.ts")).writeHandout(pages, scale, title, handout, writePdf) : writePdf(pages, scale, title, info);
};
