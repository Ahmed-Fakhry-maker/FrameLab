// Open exported PDFs the way a viewer does: draw the page, read its text in order, and list its links.
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";

const fonts = `${path.resolve("node_modules/pdfjs-dist/standard_fonts").replaceAll("\\", "/")}/`;

/** What a file says about itself, and its headings, paragraphs, lists, and pictures as a screen reader finds them. */
export async function readPdfStructure(file) {
  const task = getDocument({ data: new Uint8Array(file), standardFontDataUrl: fonts, verbosity: 0 }), document = await task.promise, parts = [];
  const { info } = await document.getMetadata(), marked = (await document.getMarkInfo())?.get("Marked");
  for (let number = 1; number <= document.numPages; number++) {
    const page = await document.getPage(number), { items } = await page.getTextContent({ includeMarkedContent: true }), words = new Map(), open = [];
    for (const item of items) {
      if (item.type === "beginMarkedContentProps" || item.type === "beginMarkedContent") open.push(item.id);
      else if (item.type === "endMarkedContent") open.pop();
      else if (item.str !== undefined && open.length) words.set(open.at(-1), (words.get(open.at(-1)) ?? "") + item.str + (item.hasEOL ? " " : ""));
    }
    const read = ({ role, children = [], alt }) => {
      const text = children.filter(({ type }) => type === "content").map(({ id }) => words.get(id) ?? "").join("").trim();
      if (text || alt || role === "Link") parts.push({ role: role === "LBody" ? "LI" : role, text, ...(alt ? { alt } : {}), page: number });
      for (const child of children) if (child.role) read(child);
    };
    const tree = await page.getStructTree();
    if (tree) read(tree);
  }
  await task.destroy();
  return { info, marked, parts };
}

/** One entry per page, drawn at artboard size times `scale`. */
export async function readPdf(file, scale = 1) {
  const task = getDocument({ data: new Uint8Array(file), standardFontDataUrl: fonts, verbosity: 0 });
  const document = await task.promise, pages = [];
  for (let number = 1; number <= document.numPages; number++) {
    const page = await document.getPage(number), viewport = page.getViewport({ scale: scale * 96 / 72 });
    const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height)), context = canvas.getContext("2d");
    await page.render({ canvasContext: context, canvas: null, viewport }).promise;
    const { width, height } = canvas;
    const { items } = await page.getTextContent(), { fnArray } = await page.getOperatorList();
    pages.push({ pictures: fnArray.filter((name) => name === OPS.paintImageXObject).length,
      width, height, channels: 4, data: context.getImageData(0, 0, width, height).data, box: page.view,
      png: () => canvas.toBuffer("image/png"),
      text: items.map((item) => item.str + (item.hasEOL ? "\n" : "")).join(""),
      links: (await page.getAnnotations()).map(({ url, unsafeUrl, rect }) => ({ url: url ?? unsafeUrl, rect })),
    });
  }
  await task.destroy();
  return pages;
}
