// Printed handouts: slides placed on A4 pages with notes, lines, or other slides. The slides
// are the same PDF pages as a full export, only smaller, so their words stay searchable.
import { Textbox } from "fabric";
import { PDFDocument, rgb } from "pdf-lib";
import { loadFonts } from "./fonts.ts";
import { paperSizes, POINTS } from "./paper.ts";
import type { Box } from "./paper.ts";
import type { Page } from "./schema.ts";
import { playable, slideOf } from "./slides.ts";

export type HandoutLayout = "notes" | "three" | "six";
const { width: WIDTH, height: HEIGHT } = paperSizes[0];
const MARGIN = 56, FONT = "DM Sans", INK = "#26302b";

type Sheet = { words: Textbox[]; slides: { index: number; box: Box }[]; lines: number[] };
const words = (text: string, left: number, top: number, width: number, fontSize: number) =>
  new Textbox(text, { left, top, width, fontSize, fontFamily: FONT, fill: INK, lineHeight: 1.35, originX: "left", originY: "top" });

/** The largest slide that fits the space, in its own shape. */
function fit(page: Page, { left, top, width, height }: Box): Box {
  const scale = Math.min(width / page.width, height / page.height);
  return { left: left + (width - page.width * scale) / 2, top, width: page.width * scale, height: page.height * scale };
}
/** As much text as fits the height, cut between words. */
function cut(text: string, width: number, height: number, size: number): [string, string] {
  const fits = (end: number) => words(text.slice(0, end), 0, 0, width, size).height <= height;
  if (fits(text.length)) return [text, ""];
  const ends = [...text.matchAll(/\s+/g)].map((match) => match.index);
  let low = 0, high = ends.length;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (fits(ends[middle - 1])) low = middle;
    else high = middle - 1;
  }
  // One endless word still has to move on.
  const end = low ? ends[low - 1] : Math.min(text.length, 400);
  return [text.slice(0, end), text.slice(end).trimStart()];
}

function plan(pages: Page[], layout: HandoutLayout): Sheet[] {
  const sheets: Sheet[] = [], name = (index: number) => `${index + 1}. ${pages[index].name}`;
  const wide = WIDTH - MARGIN * 2, foot = HEIGHT - MARGIN - 24;
  if (layout === "notes") {
    pages.forEach((page, index) => {
      const box = fit(page, { left: MARGIN, top: MARGIN, width: wide, height: 460 });
      const title = words(name(index), MARGIN, box.top + box.height + 18, wide, 15);
      title.set({ fontWeight: "bold" });
      const sheet: Sheet = { words: [title], slides: [{ index, box }], lines: [] };
      sheets.push(sheet);
      let rest = slideOf(page).notes?.trim() ?? "", top = title.top + title.height + 10, target = sheet;
      while (rest) {
        const [now, later] = cut(rest, wide, foot - top, 13);
        target.words.push(words(now, MARGIN, top, wide, 13));
        rest = later;
        if (!rest) break;
        const more = words(`${name(index)}, continued`, MARGIN, MARGIN, wide, 15);
        more.set({ fontWeight: "bold" });
        sheets.push(target = { words: [more], slides: [], lines: [] });
        top = MARGIN + more.height + 10;
      }
    });
    return sheets;
  }
  const rows = 3, columns = layout === "six" ? 2 : 1, each = rows * columns, gap = 28;
  const rowHeight = (foot - MARGIN - gap * (rows - 1)) / rows, half = (wide - gap) / 2;
  for (let start = 0; start < pages.length; start += each) {
    const sheet: Sheet = { words: [], slides: [], lines: [] };
    pages.slice(start, start + each).forEach((page, at) => {
      const row = Math.floor(at / columns), column = at % columns;
      const left = MARGIN + column * (half + gap), top = MARGIN + row * (rowHeight + gap);
      const label = words(name(start + at), left, top, half, 11);
      sheet.words.push(label);
      sheet.slides.push({ index: start + at, box: fit(page, { left, top: top + label.height + 4, width: half, height: rowHeight - label.height - 4 }) });
      if (layout === "three") for (let y = top + 44; y <= top + rowHeight; y += 30) sheet.lines.push(y);
    });
    sheets.push(sheet);
  }
  return sheets;
}

export async function writeHandout(
  all: Page[], scale: number, title: string, layout: HandoutLayout, writePdf: (pages: Page[], scale: number, title: string) => Promise<Blob>,
) {
  const shown = playable(all), pages = shown.length ? shown : all;
  await loadFonts([FONT]);
  const sheets = plan(pages, layout);
  const surfaces = sheets.map((sheet, index): Page => {
    const number = words(`${title}  ·  ${index + 1} / ${sheets.length}`, MARGIN, HEIGHT - MARGIN, WIDTH - MARGIN * 2, 10);
    return {
      id: `handout-${index}`, name: title, type: "artboard", width: WIDTH, height: HEIGHT,
      json: JSON.stringify({ background: "#ffffff", objects: [...sheet.words, number].map((item) => item.toObject()) }),
    };
  });
  const result = await PDFDocument.load(await (await writePdf(surfaces, 2, title)).arrayBuffer());
  const deck = await PDFDocument.load(await (await writePdf(pages, scale, title)).arrayBuffer());
  const slides = await result.embedPdf(deck, pages.map((_, index) => index));
  sheets.forEach((sheet, index) => {
    const target = result.getPage(index), line = rgb(0.72, 0.75, 0.73);
    for (const { index: at, box } of sheet.slides) {
      const place = { x: box.left * POINTS, y: (HEIGHT - box.top - box.height) * POINTS, width: box.width * POINTS, height: box.height * POINTS };
      target.drawPage(slides[at], place);
      target.drawRectangle({ ...place, borderColor: line, borderWidth: 0.75 });
    }
    for (const y of sheet.lines) target.drawLine({
      start: { x: (WIDTH / 2 + 14) * POINTS, y: (HEIGHT - y) * POINTS }, end: { x: (WIDTH - MARGIN) * POINTS, y: (HEIGHT - y) * POINTS }, color: line, thickness: 0.75,
    });
  });
  result.setTitle(title, { showInWindowTitleBar: true });
  return new Blob([(await result.save()) as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
}
