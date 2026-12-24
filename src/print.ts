// Turns any page of a project into artboards to draw: a whiteboard into one that fits it, a document
// or a CV into its pages, and a spreadsheet into tables on paper. Every picture and export starts here.
import { assetUrl, dehydrate } from "./assets.ts";
import { boardPage } from "./board.ts";
import { chartGroup, drawChart } from "./chartLayers.ts";
import { CHART_SIZE } from "./chart.ts";
import { readCv } from "./cv.ts";
import type { Cv } from "./cv.ts";
import { cvTheme, layoutCv } from "./cvLayout.ts";
import { layoutDoc } from "./docLayout.ts";
import type { PrintPage } from "./docLayout.ts";
import { cellName, columnName } from "./formula.ts";
import { loadFonts } from "./fonts.ts";
import { paperSizes } from "./paper.ts";
import { canonical } from "./render.ts";
import { ASSET } from "./schema.ts";
import type { CanvasJson, Layer, Page } from "./schema.ts";
import { calculate, COLUMN_WIDTH, formatValue, hiddenRows, readSheet, styleAt, widthOf } from "./sheet.ts";

const ROW = 24, EDGE = 44, SIZE = 12, FONT = "DM Sans", INK = "#26302b";
const label = (text: string, left: number, top: number, more: object = {}): Layer =>
  ({ type: "Text", text, originX: "left", originY: "top", left, top, fontSize: SIZE, fontFamily: FONT, fill: INK, ...more });
const box = (left: number, top: number, width: number, height: number, fill: string): Layer =>
  ({ type: "Rect", originX: "left", originY: "top", left, top, width, height, fill, strokeWidth: 0 });

type SheetPrint = {
  /** At most this many pages. */ most?: number;
  /** Only the first rows and columns, for a preview. Formulas still use every cell. */ rows?: number; cols?: number;
  /** Write the column letters above the first page. */ letters?: boolean;
};
/** Write a spreadsheet on A4 pages, without the rows that filters hide. Wide tables turn sideways and shrink. */
export async function sheetPages(page: Page, { most = Infinity, rows: rowLimit = Infinity, cols = Infinity, letters = false }: SheetPrint = {}): Promise<PrintPage[]> {
  await loadFonts([FONT]);
  const sheet = readSheet(page.json), results = calculate(sheet), hidden = hiddenRows(sheet, results);
  // A preview with letters shows its columns even when they are still empty.
  const columns = Math.max(1, Math.min(cols, letters ? Infinity : widthOf(sheet))), widths = Array.from({ length: columns }, (_, col) => sheet.widths?.[col] ?? COLUMN_WIDTH);
  const total = widths.reduce((sum, width) => sum + width, 0), [a4] = paperSizes;
  const wide = total > a4.width - EDGE * 2, paper = wide ? { width: a4.height, height: a4.width } : { width: a4.width, height: a4.height };
  const scale = Math.min(1, (paper.width - EDGE * 2) / total), row = ROW * scale;
  const rows = sheet.rows.map((_, index) => index).filter((index) => !hidden.has(index)).slice(0, rowLimit), each = Math.floor((paper.height - EDGE * 2) / row);
  const pen = document.createElement("canvas").getContext("2d")!;
  const cut = (text: string, width: number, bold?: boolean) => {
    pen.font = `${bold ? 700 : 400} ${SIZE}px "${FONT}"`;
    const full = pen.measureText(text).width;
    if (full <= width) return { text, width: full };
    let low = 0, high = text.length;
    while (low < high) { const middle = (low + high + 1) >> 1; if (pen.measureText(`${text.slice(0, middle)}…`).width <= width) low = middle; else high = middle - 1; }
    const short = `${text.slice(0, low)}…`;
    return { text: short, width: pen.measureText(short).width };
  };
  const pages: PrintPage[] = [];
  const add = (objects: Layer[]) => pages.push({
    id: `${page.id}-${pages.length + 1}`, type: "artboard", name: page.name, ...paper, json: JSON.stringify({ objects, background: "#ffffff" }),
  });
  // Each letter is centered over its own column, however wide that is.
  const heading = letters ? widths.map((width, col) => {
    const start = EDGE + widths.slice(0, col).reduce((sum, item) => sum + item, 0) * scale, name = columnName(col);
    return label(name, start + (width * scale - cut(name, width).width) / 2, EDGE - 22);
  }) : [];
  for (let start = 0; start < rows.length && pages.length < most; start += each) {
    const shown = rows.slice(start, start + each), objects: Layer[] = pages.length ? [] : [...heading];
    for (let line = 0; line <= shown.length; line++) objects.push(box(EDGE, EDGE + line * row, total * scale, 0.75, "#d5dad7"));
    shown.forEach((at, line) => {
      let left = EDGE;
      widths.forEach((width, col) => {
        const value = results(at, col), look = styleAt(sheet, at, col), full = formatValue(value, look.n).replace(/\s*\n\s*/g, " ");
        if (full) {
          const { text, width: words } = cut(full, width - 12, look.b), align = look.a ?? (typeof value === "number" ? "right" : "left");
          const offset = align === "right" ? width - 6 - words : align === "center" ? (width - words) / 2 : 6;
          objects.push(label(text, left + offset * scale, EDGE + line * row + 5 * scale, { id: cellName(at, col), scaleX: scale, scaleY: scale, ...(look.b ? { fontWeight: "bold" } : {}) }));
        }
        left += width * scale;
      });
    });
    add(objects);
  }
  // A preview of the first cells has no room for charts.
  const charts = Number.isFinite(rowLimit) ? [] : sheet.charts ?? [], size = Math.min(1, (paper.width - EDGE * 2) / CHART_SIZE.width), high = CHART_SIZE.height * size + 20;
  const fit = Math.max(1, Math.floor((paper.height - EDGE * 2) / high));
  for (let start = 0; start < charts.length && pages.length < most; start += fit)
    add(charts.slice(start, start + fit).map((chart, index) => {
      const group = chartGroup(drawChart(sheet, chart, results), chart.title || "Chart");
      group.set({ left: EDGE, top: EDGE + index * high, scaleX: size, scaleY: size });
      return group.toObject() as unknown as Layer;
    }));
  if (!pages.length) add(heading);
  return pages;
}
/** A small view of a spreadsheet's first cells, for lists of pages. Totals still count every row. */
async function sheetPicture(page: Page): Promise<PrintPage> {
  const [first] = await sheetPages(page, { most: 1, rows: 24, cols: 8, letters: true });
  const canvas = JSON.parse(first.json!) as { objects: Layer[] }, width = 640, height = 440;
  return { ...first, width, height, json: JSON.stringify({ background: "#ffffff", objects: [box(0, 0, width, 26, "#e9eeec"), ...canvas.objects.map((layer) => ({ ...layer, top: (layer.top as number) - EDGE + 28 }))] }) };
}

/** The photo in a CV, ready to draw. */
export async function cvPhoto({ person: { photo } }: Cv): Promise<HTMLImageElement | undefined> {
  if (!photo) return undefined;
  const image = new Image();
  image.src = assetUrl(photo.src.slice(ASSET.length));
  await image.decode();
  return image;
}
/** A CV on paper, in its template, or one of its letters. */
export async function cvPages(page: Page, letterId?: string): Promise<PrintPage[]> {
  const cv = readCv(page.json), letter = letterId === undefined ? undefined : cv.letters?.find(({ id }) => id === letterId);
  if (letterId !== undefined && !letter) throw new Error("This letter is no longer here");
  const pages = await layoutCv(cv, page, { photo: await cvPhoto(cv), letter });
  return pages.map(({ objects, links, spots }, index) => ({
    id: `${letterId ?? page.id}-${index + 1}`, type: "artboard", name: page.name, width: page.width, height: page.height, links, spots,
    json: JSON.stringify(dehydrate({ background: cvTheme(cv).background, objects: objects.map((object) => object.toObject() as Layer) } as CanvasJson)),
  }));
}

/** Copies of a CV's pages as ordinary artboards, where every layer can be moved. */
export async function cvArtboards(page: Page): Promise<Page[]> {
  const cv = readCv(page.json), pages = await layoutCv(cv, page, { photo: await cvPhoto(cv), layerLinks: true }), { width, height } = page;
  return Promise.all(pages.map(async ({ objects }, index) => ({
    id: crypto.randomUUID(), type: "artboard" as const, name: `${page.name.slice(0, 80)} design${pages.length > 1 ? ` ${index + 1}` : ""}`, width, height,
    json: await canonical({ width, height, json: JSON.stringify(dehydrate({ background: cvTheme(cv).background, objects: objects.map((object) => object.toObject() as Layer) } as CanvasJson)) }),
  })));
}

/** The artboards to export for a page, in order. */
export async function printPages(page: Page): Promise<PrintPage[]> {
  if (page.type === "doc") return layoutDoc(page);
  if (page.type === "sheet") return sheetPages(page);
  if (page.type === "cv") return cvPages(page);
  return [page.type === "board" ? boardPage(page) : page];
}
/** One artboard that stands for the whole page in previews. */
export const firstPage = async (page: Page): Promise<PrintPage> =>
  page.type === "sheet" ? sheetPicture(page) : (await printPages(page))[0];
