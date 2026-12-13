// Open exported PDFs the way a viewer does: draw the page, read its text in order, and list its links.
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const fonts = `${path.resolve("node_modules/pdfjs-dist/standard_fonts").replaceAll("\\", "/")}/`;

/** One entry per page, drawn at artboard size times `scale`. */
export async function readPdf(file, scale = 1) {
  const task = getDocument({ data: new Uint8Array(file), standardFontDataUrl: fonts, verbosity: 0 });
  const document = await task.promise, pages = [];
  for (let number = 1; number <= document.numPages; number++) {
    const page = await document.getPage(number), viewport = page.getViewport({ scale: scale * 96 / 72 });
    const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height)), context = canvas.getContext("2d");
    await page.render({ canvasContext: context, canvas: null, viewport }).promise;
    const { width, height } = canvas;
    const { items } = await page.getTextContent();
    pages.push({
      width, height, channels: 4, data: context.getImageData(0, 0, width, height).data, box: page.view,
      png: () => canvas.toBuffer("image/png"),
      text: items.map((item) => item.str + (item.hasEOL ? "\n" : "")).join(""),
      links: (await page.getAnnotations()).map(({ url, unsafeUrl, rect }) => ({ url: url ?? unsafeUrl, rect })),
    });
  }
  await task.destroy();
  return pages;
}
