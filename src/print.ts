// Turns any page of a project into artboards to draw: a whiteboard into one that fits it, a document
// into its pages, and a spreadsheet into tables on paper. Every picture and export starts here.
import { boardPage } from "./board.ts";
import { chartGroup, drawChart } from "./chartLayers.ts";
import { CHART_SIZE } from "./chart.ts";
import { layoutDoc } from "./docLayout.ts";
import type { PrintPage } from "./docLayout.ts";
import { cellName, columnName } from "./formula.ts";
import { loadFonts } from "./fonts.ts";
import { paperSizes } from "./paper.ts";
import type { Layer, Page } from "./schema.ts";
import { calculate, COLUMN_WIDTH, formatValue, hiddenRows, readSheet, styleAt, widthOf } from "./sheet.ts";

const ROW = 24, EDGE = 44, SIZE = 12, FONT = "DM Sans", INK = "#26302b";
const label = (text: string, left: number, top: number, more: object = {}): Layer =>
  ({ type: "Text", text, originX: "left", originY: "top", left, top, fontSize: SIZE, fontFamily: FONT, fill: INK, ...more });
const box = (left: number, top: number, width: number, height: number, fill: string): Layer =>
  ({ type: "Rect", originX: "left", originY: "top", left, top, width, height, fill, strokeWidth: 0 });

/** Write a spreadsheet on A4 pages, without the rows that filters hide. Wide tables turn sideways and shrink. */
export async function sheetPages(page: Page, most = Infinity): Promise<PrintPage[]> {
  await loadFonts([FONT]);
  const sheet = readSheet(page.json), results = calculate(sheet), hidden = hiddenRows(sheet, results);
  const columns = Math.max(1, widthOf(sheet)), widths = Array.from({ length: columns }, (_, col) => sheet.widths?.[col] ?? COLUMN_WIDTH);
  const total = widths.reduce((sum, width) => sum + width, 0), [a4] = paperSizes;
  const wide = total > a4.width - EDGE * 2, paper = wide ? { width: a4.height, height: a4.width } : { width: a4.width, height: a4.height };
  const scale = Math.min(1, (paper.width - EDGE * 2) / total), row = ROW * scale;
  const rows = sheet.rows.map((_, index) => index).filter((index) => !hidden.has(index)), each = Math.floor((paper.height - EDGE * 2) / row);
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
  for (let start = 0; start < rows.length && pages.length < most; start += each) {
    const shown = rows.slice(start, start + each), objects: Layer[] = [];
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
  const charts = sheet.charts ?? [], size = Math.min(1, (paper.width - EDGE * 2) / CHART_SIZE.width), high = CHART_SIZE.height * size + 20;
  const fit = Math.max(1, Math.floor((paper.height - EDGE * 2) / high));
  for (let start = 0; start < charts.length && pages.length < most; start += fit)
    add(charts.slice(start, start + fit).map((chart, index) => {
      const group = chartGroup(drawChart(sheet, chart, results), chart.title || "Chart");
      group.set({ left: EDGE, top: EDGE + index * high, scaleX: size, scaleY: size });
      return group.toObject() as unknown as Layer;
    }));
  if (!pages.length) add([]);
  return pages;
}
/** A small view of a spreadsheet's first cells, for lists of pages. */
async function sheetPicture(page: Page): Promise<PrintPage> {
  const [first] = await sheetPages({ ...page, json: JSON.stringify((({ rows, widths }) => ({ rows: rows.slice(0, 24).map((row) => row.slice(0, 8)), widths }))(readSheet(page.json))) }, 1);
  const canvas = JSON.parse(first.json!) as { objects: Layer[] }, width = 640, height = 440;
  const grid = [box(0, 0, width, 26, "#e9eeec"), ...Array.from({ length: 6 }, (_, col) => label(columnName(col), EDGE + col * COLUMN_WIDTH + 48, 6))];
  return { ...first, width, height, json: JSON.stringify({ background: "#ffffff", objects: [...grid, ...canvas.objects.map((layer) => ({ ...layer, top: (layer.top as number) - EDGE + 28 }))] }) };
}

/** The artboards to export for a page, in order. */
export async function printPages(page: Page): Promise<PrintPage[]> {
  if (page.type === "doc") return layoutDoc(page);
  if (page.type === "sheet") return sheetPages(page);
  return [page.type === "board" ? boardPage(page) : page];
}
/** One artboard that stands for the whole page in previews. */
export const firstPage = async (page: Page): Promise<PrintPage> =>
  page.type === "sheet" ? sheetPicture(page) : (await printPages(page))[0];
