// Opens PDF files and turns their pages into artboards with editable text and pictures. Whatever
// cannot become a layer stays in one locked picture behind the rest, so every page looks right.
import { cache, Textbox } from "fabric";
import type { TextboxProps } from "fabric";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { addAsset } from "./assets.ts";
import { BASELINE } from "./chartLayers.ts";
import { bundledFonts, fontAvailable, loadFonts, suggestFont, systemFonts } from "./fonts.ts";
import type { Line } from "./cvImport.ts";
import { linkAddress, paperSizes } from "./paper.ts";
import type { Box } from "./paper.ts";
import { pdfLines } from "./pdfLines.ts";
import { breaksIn, familyOf, mainPiece, paragraphs, readParts } from "./pdfRead.ts";
import type { PageParts, Paragraph, PdfFont, Picture } from "./pdfRead.ts";
import { canonical } from "./render.ts";
import type { Layer, Page } from "./schema.ts";

/** `password`: one is needed. `wrong`: the one given does not open it. `damaged`: it cannot be read. */
export class PdfError extends Error { readonly kind: "password" | "wrong" | "damaged"; constructor(kind: "password" | "wrong" | "damaged") { super(kind); this.kind = kind; } }
export type PageKind = "text" | "scan" | "picture" | "protected" | "empty";
export type PageReport = {
  number: number; width: number; height: number; kind: PageKind;
  texts: number; pictures: number; fixedText: number; background: boolean;
  /** Fonts in the file, by the family they belong to. */
  fonts: Map<string, { bold: boolean; missing: boolean }>;
};
export type OpenPdf = { pdf: PDFDocumentProxy; count: number; title: string; /** The owner of the file does not let others copy from it. */ protected: boolean; close: () => void };

const FILES = `${import.meta.env.BASE_URL}pdf/`, PIXELS = 96 / 72, SIDE = 8000, LAYERS = 1500;
const load = () => import("pdfjs-dist");

export async function openPdf(file: Blob, password?: string): Promise<OpenPdf> {
  const pdfjs = await load();
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()), password, isEvalSupported: false, disableWorkerRendering: true, fontExtraProperties: true,
    // The site's security rules do not allow WebAssembly, so pdf.js uses its JavaScript decoders, which
    // sit in the same folder. Colour profiles are then read as plain RGB or CMYK.
    useWasm: false, cMapUrl: `${FILES}cmaps/`, standardFontDataUrl: `${FILES}standard_fonts/`, wasmUrl: `${FILES}wasm/`,
  } as Parameters<typeof pdfjs.getDocument>[0]);
  try {
    const pdf = await task.promise, allowed = await pdf.getPermissions(), { info } = await pdf.getMetadata().catch(() => ({ info: {} }));
    const title = (info as { Title?: unknown }).Title;
    return {
      pdf, count: pdf.numPages, title: typeof title === "string" ? title.trim() : "", protected: !!allowed && !allowed.has(pdfjs.PermissionFlag.COPY),
      close: () => void task.destroy(),
    };
  } catch (error) {
    void task.destroy();
    if (error instanceof pdfjs.PasswordException) throw new PdfError(error.code === pdfjs.PasswordResponses.INCORRECT_PASSWORD ? "wrong" : "password");
    throw new PdfError("damaged");
  }
}

/** The words of a PDF, in the order the file holds them. Tracking systems and copying start from this. */
export async function pdfText(file: Blob): Promise<string> {
  const { pdf, count, close } = await openPdf(file);
  try {
    const pages: string[] = [];
    for (let number = 1; number <= count; number++) {
      const { items } = await (await pdf.getPage(number)).getTextContent();
      pages.push(items.map((item) => "str" in item ? `${item.str}${item.hasEOL ? "\n" : ""}` : "").join("").replace(/[ \t]+\n/g, "\n").trim());
    }
    return pages.filter(Boolean).join("\n\n");
  } finally { close(); }
}

type Read = { page: PDFPageProxy; report: PageReport; parts: PageParts; viewport: ReturnType<PDFPageProxy["getViewport"]>; nameOf: (font: string) => string; pictures: Map<Picture, Drawn> };
/** Chrome gives photos as video frames, which keep their size elsewhere, so carry it along. */
type Drawn = { source: CanvasImageSource; width: number; height: number };
const known = [...bundledFonts, ...systemFonts];
const canvasOf = (width: number, height: number) => Object.assign(document.createElement("canvas"), { width, height });
/** Give the browser a turn, then go on. Unlike timers, messages keep their pace in a background tab. */
const pause = (next: () => void) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); next(); }; port2.postMessage(null); };
/**
 * pdf.js waits for the screen's next frame before each step of a drawing. A tab in the background gets no
 * frames, so reading or importing a file would stop there until someone came back. Nothing drawn here is on
 * screen, so go on without frames, as pdf.js itself does for printing, and pause between the steps instead.
 */
async function render(page: PDFPageProxy, options: object) {
  const task = page.render(options as Parameters<PDFPageProxy["render"]>[0]);
  Object.assign(task._internalRenderTask as unknown as object, { _useRequestAnimationFrame: false });
  task.onContinue = pause;
  await task.promise;
}

/** pdf.js hands a picture over as a bitmap, or as bytes when the browser has no better way. */
function pictureOf(found: unknown): Drawn | undefined {
  const image = found as { bitmap?: ImageBitmap | VideoFrame; data?: Uint8Array; width: number; height: number; kind?: number } | null;
  if (!image) return undefined;
  const { bitmap, data, width, height, kind } = image;
  if (bitmap) return { source: bitmap, width, height };
  if (!data || (kind !== 2 && kind !== 3)) return undefined;
  const canvas = canvasOf(width, height), step = kind === 2 ? 3 : 4, pixels = new ImageData(width, height);
  for (let at = 0, to = 0; to < pixels.data.length; at += step, to += 4) {
    pixels.data[to] = data[at]; pixels.data[to + 1] = data[at + 1]; pixels.data[to + 2] = data[at + 2]; pixels.data[to + 3] = kind === 2 ? 255 : data[at + 3];
  }
  canvas.getContext("2d")!.putImageData(pixels, 0, 0);
  return { source: canvas, width, height };
}

async function read({ pdf, protected: locked }: OpenPdf, number: number): Promise<Read> {
  const { OPS } = await load(), page = await pdf.getPage(number), full = page.getViewport({ scale: PIXELS });
  const scale = PIXELS * Math.min(1, SIDE / Math.max(full.width, full.height)), viewport = page.getViewport({ scale });
  // Files round paper sizes their own way. A page that is nearly A4 should be A4 here.
  const paper = [...paperSizes, ...paperSizes.map(({ width, height }) => ({ width: height, height: width }))].find((item) => Math.abs(item.width - viewport.width) < 2 && Math.abs(item.height - viewport.height) < 2);
  const { width, height } = paper ?? { width: Math.max(1, Math.round(viewport.width)), height: Math.max(1, Math.round(viewport.height)) };
  let operations: { fnArray: number[]; argsArray: unknown[][] } = { fnArray: [], argsArray: [] };
  // A first pass draws nothing. It loads the fonts and pictures, and shows every step of the page
  // with the same numbers the drawing itself uses later.
  await render(page, {
    canvas: canvasOf(1, 1), viewport,
    operationsFilter: (index: number, list: typeof operations) => { operations = list; return list.fnArray[index] === OPS.dependency; },
  });
  const stored = (id: string): unknown => { const objects = id.startsWith("g_") ? page.commonObjs : page.objs; return objects.has(id) ? objects.get(id) : undefined; };
  const groups = await pdf.getOptionalContentConfig();
  const parts = readParts(operations, OPS as unknown as Record<string, number>, viewport.transform, { width, height },
    (id) => stored(id) as PdfFont | undefined, (group) => !group || groups.isVisible(group as never));
  const pictures = new Map<Picture, Drawn>();
  for (const picture of parts.pictures) { const image = pictureOf(stored(picture.image)); if (image) pictures.set(picture, image); }
  const nameOf = (id: string) => familyOf((stored(id) as PdfFont | undefined)?.name ?? "Unknown", known);
  const fonts: PageReport["fonts"] = new Map();
  for (const piece of parts.pieces) {
    const name = nameOf(piece.font), font = stored(piece.font) as PdfFont | undefined, found = fonts.get(name);
    fonts.set(name, { bold: !!found?.bold || piece.bold, missing: !!found?.missing || !!font?.missingFile });
  }
  const texts = paragraphs(parts.pieces).length, some = operations.fnArray.length > 0 && (parts.drawings || parts.covered > 0 || parts.fixedText > 0);
  // A picture over most of the page and no visible words means paper that went through a scanner.
  const kind: PageKind = !texts && !parts.fixedText && parts.covered > 0.6 ? "scan" : locked && (texts || some) ? "protected"
    : texts + pictures.size > LAYERS || (!texts && !pictures.size && some) ? "picture" : texts || pictures.size ? "text" : "empty";
  return {
    page, parts, viewport, nameOf, pictures,
    report: { number, width, height, kind, texts: kind === "text" ? texts : 0, pictures: kind === "text" ? pictures.size : 0, fixedText: kind === "text" ? parts.fixedText : 0, background: parts.drawings, fonts: kind === "text" ? fonts : new Map() },
  };
}
/** Look at a page without changing anything, to say what will happen to it. */
export async function inspectPage(file: OpenPdf, number: number): Promise<PageReport> {
  const { page, report } = await read(file, number);
  page.cleanup();
  return report;
}

/** Where the links of a page are. */
const linksOn = async (page: PDFPageProxy, viewport: Read["viewport"]) => (await page.getAnnotations()).flatMap((note: { subtype?: string; url?: string; unsafeUrl?: string; rect: number[] }) => {
  const address = note.subtype === "Link" && linkAddress(note.url ?? note.unsafeUrl ?? "");
  if (!address) return [];
  const [x0, y0] = viewport.convertToViewportPoint(note.rect[0], note.rect[1]), [x1, y1] = viewport.convertToViewportPoint(note.rect[2], note.rect[3]);
  return [{ address, box: { left: Math.min(x0, x1), top: Math.min(y0, y1), width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) } }];
});
/** The lines of a page and what they look like, for reading a CV, with whether the page is only a picture. */
export async function readLines(file: OpenPdf, number: number): Promise<{ lines: Line[]; kind: PageKind }> {
  const { page, parts, viewport, report } = await read(file, number), links = await linksOn(page, viewport);
  page.cleanup();
  return { lines: pdfLines(parts.words, links), kind: report.kind };
}

/** Draw a page, or only the steps that `keep` allows. */
async function draw(page: PDFPageProxy, scale: number, keep?: (index: number) => boolean) {
  const base = page.getViewport({ scale }), most = Math.min(1, Math.sqrt(40_000_000 / (base.width * base.height)), 16_000 / Math.max(base.width, base.height));
  const viewport = page.getViewport({ scale: scale * most }), canvas = canvasOf(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
  await render(page, { canvas, viewport, background: "#ffffff", ...(keep ? { operationsFilter: keep } : {}) });
  return canvas;
}
const toBlob = (canvas: HTMLCanvasElement, type = "image/png") => new Promise<Blob>((resolve, reject) =>
  canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The picture could not be saved")), type, 0.92));
/** Every page as it looks, for downloading as pictures. */
export async function drawPage({ pdf }: OpenPdf, number: number, scale: number) {
  const page = await pdf.getPage(number), canvas = await draw(page, PIXELS * scale), blob = await toBlob(canvas);
  page.cleanup();
  return blob;
}
function isBlank(canvas: HTMLCanvasElement) {
  const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = new Uint32Array(data.buffer);
  return pixels.every((pixel) => pixel === 0xffffffff);
}
/** Photos are much smaller as JPEG. Anything small or see-through stays exact. */
async function store(image: Drawn) {
  const canvas = canvasOf(image.width, image.height), pen = canvas.getContext("2d")!;
  pen.drawImage(image.source, 0, 0, image.width, image.height);
  const large = image.width * image.height > 250_000, { data } = large ? pen.getImageData(0, 0, image.width, image.height) : { data: [] as number[] };
  let solid = large;
  for (let at = 3; at < data.length && solid; at += 4) solid = data[at] === 255;
  return addAsset(await toBlob(canvas, solid ? "image/jpeg" : "image/png"));
}

const locks = { lockMovementX: true, lockMovementY: true, lockScalingX: true, lockScalingY: true, lockRotation: true };
async function pagePicture(canvas: HTMLCanvasElement, width: number, height: number, layerName: string): Promise<Layer> {
  const id = await addAsset(await toBlob(canvas, canvas.width * canvas.height > 8_000_000 ? "image/jpeg" : "image/png"));
  return { type: "Image", id: crypto.randomUUID(), layerName, src: `asset:${id}`, originX: "left", originY: "top", left: 0, top: 0, width: canvas.width, height: canvas.height, scaleX: width / canvas.width, scaleY: height / canvas.height, ...locks };
}
function pictureLayer({ matrix, alpha, clip }: Picture, src: string, width: number, height: number): Layer {
  const across = Math.hypot(matrix[0], matrix[1]), down = Math.hypot(matrix[2], matrix[3]), flipped = matrix[0] * matrix[3] - matrix[1] * matrix[2] < 0;
  const layer: Layer = {
    type: "Image", id: crypto.randomUUID(), layerName: "Picture", src: `asset:${src}`, originX: "left", originY: "top", left: matrix[4], top: matrix[5],
    width, height, scaleX: across / width, scaleY: down / height, angle: Math.atan2(matrix[1], matrix[0]) * 180 / Math.PI, opacity: alpha,
  };
  if (clip) Object.assign(layer, {
    left: clip.left, top: clip.top, cropX: (clip.left - matrix[4]) / across * width, cropY: (clip.top - matrix[5]) / down * height, width: clip.width / across * width, height: clip.height / down * height,
  });
  // Turning a picture over moves its corner to the other side, so start from there.
  if (flipped) Object.assign(layer, { flipY: true, left: matrix[4] + matrix[2], top: matrix[5] + matrix[3] });
  return layer;
}

/** Make an editable text box that puts every line where the PDF had it. */
function textLayer(paragraph: Paragraph, fontFor: (id: string) => string, links: { box: Box; address: string }[]): Layer {
  const { lines, align, angle, leading } = paragraph, main = mainPiece(lines), { size } = lines[0], font = fontFor(main.font);
  const left = Math.min(...lines.map(({ x }) => x)), right = Math.max(...lines.map(({ x, width }) => x + width)), styles: Record<number, Record<number, object>> = {};
  const words = lines.map(({ pieces }, row) => {
    let text = "";
    for (const [index, piece] of pieces.entries()) {
      const own = {
        ...(fontFor(piece.font) === font ? {} : { fontFamily: fontFor(piece.font) }), ...(piece.color === main.color ? {} : { fill: piece.color }),
        ...(piece.bold === main.bold ? {} : { fontWeight: piece.bold ? "bold" : "normal" }), ...(piece.italic === main.italic ? {} : { fontStyle: piece.italic ? "italic" : "normal" }),
      };
      for (const letter of index === pieces.length - 1 ? piece.text.trimEnd() : piece.text) {
        if (Object.keys(own).length) (styles[row] ??= {})[[...text].length] = own;
        text += letter;
      }
    }
    return text;
  });
  const look: Partial<TextboxProps> = { fontSize: size, fontFamily: font, fontWeight: main.bold ? "bold" : "normal", fontStyle: main.italic ? "italic" : "normal", lineHeight: leading / (size * 1.13), textAlign: align };
  const exact = new Textbox(words.join("\n"), { ...look, styles, width: 100_000 });
  // Another font has other widths. Spread or tighten the letters a little so lines keep their length.
  const target = lines.reduce((sum, { width }) => sum + width, 0), measured = lines.reduce((sum, _, row) => sum + exact.getLineWidth(row), 0), letters = words.reduce((sum, text) => sum + text.length, 0);
  const charSpacing = Math.round(Math.max(-70, Math.min(90, (target - measured) / Math.max(1, letters) / size * 1000)));
  exact.set({ charSpacing });
  exact.initDimensions();
  const width = Math.max(right - left, ...lines.map((_, row) => exact.getLineWidth(row))) + size * 0.1;
  let text = words.join("\n");
  if (lines.length > 1 && !Object.keys(styles).length) {
    // Text that wraps by itself is easier to change, as long as it wraps in the same places.
    const breaks = breaksIn(paragraph), flowing = words.reduce((all, word, row) => row ? all + breaks[row - 1] + word : word, "");
    const wrapped = new Textbox(flowing, { ...look, charSpacing, width }).textLines.map((line) => line.trimEnd());
    if (wrapped.length === words.length && wrapped.every((line, row) => line === words[row].trimEnd())) text = flowing;
  }
  const turn = angle * Math.PI / 180, [first] = lines, x = align === "left" ? left : align === "right" ? right - width : (left + right - width) / 2, y = first.y - size * BASELINE;
  const place = { left: x * Math.cos(turn) - y * Math.sin(turn), top: x * Math.sin(turn) + y * Math.cos(turn) };
  const link = Math.abs(angle) < 1 ? links.find(({ box }) => box.left < left + size && box.left + box.width > right - size && box.top < first.y && box.top + box.height > lines.at(-1)!.y - size * 0.6) : undefined;
  return {
    type: "Textbox", id: crypto.randomUUID(), layerName: size >= 22 ? "Heading" : "Text", text, ...look, ...place, originX: "left", originY: "top", width, angle: Math.abs(angle) < 0.05 ? 0 : angle,
    charSpacing, fill: main.color, opacity: main.alpha, styles: text.includes("\n") || lines.length === 1 ? styles : {}, ...(link ? { link: link.address } : {}),
  };
}

/**
 * Let single lines reach into the empty space beside them, so a longer correction stays on one line.
 * They stop before other text, pictures, and the margin on the right.
 */
function widen(layers: Layer[], pageWidth: number) {
  const number = (value: unknown) => Number(value ?? 0), boxes = layers.filter(({ angle }) => !angle).map((layer) => {
    const left = number(layer.left), top = number(layer.top), lines = String(layer.text ?? "").split("\n").length;
    // Paragraphs wrap, so count their lines from how much text there is.
    const tall = layer.type === "Textbox" ? number(layer.fontSize) * 1.3 * Math.max(lines, Math.ceil(String(layer.text).length * number(layer.fontSize) * 0.45 / Math.max(1, number(layer.width)))) : number(layer.height) * number(layer.scaleY);
    return { layer, left, top, right: left + number(layer.width) * number(layer.scaleX ?? 1), bottom: top + tall };
  });
  const texts = boxes.filter(({ layer }) => layer.type === "Textbox"), margin = pageWidth - Math.min(...texts.map(({ left }) => left));
  for (const box of texts) {
    const { layer, left, right, top, bottom } = box, now = number(layer.width);
    if (layer.textAlign !== "left" || bottom - top > number(layer.fontSize) * 1.5) continue;
    const limit = Math.min(margin, ...boxes.filter((other) => other !== box && other.left >= right - 1 && other.top < bottom && other.bottom > top).map((other) => other.left - number(layer.fontSize) * 0.5));
    layer.width = Math.max(now, Math.min(limit - left, now * 2.5));
  }
}

/** Turn one page into an artboard. `fonts` holds the replacement for each family in the file. */
export async function importPage(file: OpenPdf, number: number, name: string, fonts: Record<string, string>): Promise<Page> {
  const { page, parts, report, viewport, nameOf, pictures } = await read(file, number), { width, height, kind } = report;
  const objects: Layer[] = [], scale = viewport.scale;
  if (kind === "text") {
    const fontFor = (id: string) => fonts[nameOf(id)] || nameOf(id);
    await loadFonts(new Set(parts.pieces.map(({ font }) => fontFor(font))));
    // Widths measured before a font arrived would be those of another font.
    cache.clearFontCache();
    const links = await linksOn(page, viewport);
    const layers: { order: number; layer: Layer }[] = paragraphs(parts.pieces).map((paragraph) => ({ order: paragraph.order, layer: textLayer(paragraph, fontFor, links) }));
    for (const [picture, image] of pictures) layers.push({ order: picture.op, layer: pictureLayer(picture, await store(image), image.width, image.height) });
    widen(layers.map(({ layer }) => layer), width);
    const taken = new Set([...parts.pieces.map(({ op }) => op), ...[...pictures.keys()].map(({ op }) => op)]);
    const rest = await draw(page, scale * 2, (index) => !taken.has(index));
    if (!isBlank(rest)) objects.push(await pagePicture(rest, width, height, "Page background"));
    objects.push(...layers.sort((a, b) => a.order - b.order).map(({ layer }) => layer));
  } else if (kind !== "empty") objects.push(await pagePicture(await draw(page, scale * 2), width, height, kind === "scan" ? "Scanned page" : "Page picture"));
  page.cleanup();
  const label = `${name.slice(0, 80)}${kind === "scan" ? " (scan)" : ""}`;
  // A locked background cannot follow, so nothing should move away from it when text grows.
  return { id: crypto.randomUUID(), name: label, type: "artboard", width, height, ...(objects[0]?.lockMovementY ? { meta: { flow: false } } : {}), json: await canonical({ width, height, json: JSON.stringify({ objects, background: "#ffffff" }) }) };
}

/** Start with the same font where it exists, and the closest one otherwise. */
export const replacementFor = (font: string) => fontAvailable(font) && known.includes(font) ? font : /^(helvetica|arial)/i.test(font) && fontAvailable("Arial") ? "Arial"
  : /^courier/i.test(font) && fontAvailable("Courier New") ? "Courier New" : suggestFont(font);
