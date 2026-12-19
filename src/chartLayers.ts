// Charts as layers on an artboard, and keeping every chart in step with its spreadsheet.
import { FabricText, Group, Path, Rect } from "fabric";
import { CHART_FONT, CHART_SIZE, chartShapes } from "./chart.ts";
import type { Shape } from "./chart.ts";
import { readDoc, writeDoc } from "./doc.ts";
import { named } from "./editor.ts";
import type { DesignObject } from "./editor.ts";
import { isFlat } from "./schema.ts";
import type { CanvasJson, ChartLink, Layer, Page } from "./schema.ts";
import { calculate, chartData, readSheet } from "./sheet.ts";
import type { Chart, Results, Sheet } from "./sheet.ts";

/** How far below the top of a Fabric text its first baseline is, for letters one pixel tall. */
export const BASELINE = 1.13 * (1 - 0.222);

export const drawChart = (sheet: Sheet, chart: Chart, results?: Results, size = CHART_SIZE) =>
  chartShapes(chart.kind, chart.title, chartData(sheet, chart.range, results), size);

/** A group of ordinary shapes and text, so a chart stays sharp and searchable in a PDF. */
export function chartGroup(shapes: Shape[], name: string) {
  const items = shapes.map((shape) => {
    if (shape.t === "rect") return new Rect({ left: shape.x, top: shape.y, width: shape.w, height: shape.h, fill: shape.fill, strokeWidth: 0 });
    if (shape.t === "path") {
      const path = new Path(shape.d, {
        fill: shape.fill ?? "", stroke: shape.stroke ?? null, strokeWidth: shape.stroke ? shape.line ?? 1 : 0, strokeLineCap: "round", strokeLineJoin: "round",
      });
      // Fabric leaves room for the line's width, but the path itself says where it goes.
      path.set({ left: path.pathOffset.x - path.width / 2 - path.strokeWidth / 2, top: path.pathOffset.y - path.height / 2 - path.strokeWidth / 2 });
      return path;
    }
    const text = new FabricText(shape.text, { fontSize: shape.size, fontFamily: CHART_FONT, fontWeight: shape.bold ? "bold" : "normal", fill: shape.fill, top: shape.y - shape.size * BASELINE });
    text.set({ left: shape.x - (shape.anchor === "end" ? text.width : shape.anchor === "middle" ? text.width / 2 : 0) });
    return text;
  });
  return named(new Group(items), name);
}

/** A new chart layer that follows a chart in a spreadsheet. */
export function chartLayer(shapes: Shape[], name: string, chart: ChartLink, place: { left: number; top: number; scaleX: number; scaleY: number }): Layer {
  const group = chartGroup(shapes, name), { id } = group as DesignObject;
  group.getObjects().forEach((item, index) => Object.assign(item, { id: `${id}-${index}` }));
  return { ...group.toObject(), ...place, chart } as unknown as Layer;
}

const PLACE = ["left", "top", "scaleX", "scaleY", "angle", "flipX", "flipY", "opacity", "visible", "shadow", "lockMovementX", "lockMovementY", "lockScalingX", "lockScalingY", "lockRotation"] as const;
/** Redraw a chart layer with new numbers, leaving its place, size, and settings alone. */
function redraw(layer: Layer, shapes: Shape[]): Layer {
  const group = chartGroup(shapes, "Chart") as DesignObject;
  group.id = layer.id;
  (group as unknown as Group).getObjects().forEach((item, index) => Object.assign(item, { id: `${layer.id}-${index}` }));
  const next = group.toObject() as unknown as Layer;
  for (const key of PLACE) if (layer[key] !== undefined) next[key] = layer[key];
  for (const key of ["layerName", "chart", "layout", "link", "entrance", "brand"] as const) if (layer[key] !== undefined) Object.assign(next, { [key]: layer[key] });
  return next;
}

/** Every page whose charts use this spreadsheet, with those charts drawn again. The rest stay the same objects. */
export function refreshCharts(pages: Page[], source: Page): Page[] {
  const mark = JSON.stringify(source.id);
  if (!pages.some((page) => page.id !== source.id && page.json?.includes(mark))) return pages;
  const sheet = readSheet(source.json), results = calculate(sheet), drawn = new Map<string, Shape[]>();
  const shapesFor = (id: string) => {
    const chart = sheet.charts?.find((item) => item.id === id);
    if (!chart) return undefined;
    if (!drawn.has(id)) drawn.set(id, drawChart(sheet, chart, results));
    return drawn.get(id);
  };
  return pages.map((page) => {
    if (page.id === source.id || !page.json?.includes(mark) || page.type === "sheet") return page;
    if (page.type === "doc") {
      const doc = readDoc(page.json);
      const blocks = doc.blocks.map((block) => {
        const shapes = block.kind === "chart" && block.sheet === source.id ? shapesFor(block.chart) : undefined;
        return shapes ? { ...block, shapes } : block;
      });
      const json = writeDoc({ ...doc, blocks } as typeof doc);
      return json === page.json ? page : { ...page, json };
    }
    if (isFlat(page)) return page;
    const canvas = JSON.parse(page.json) as CanvasJson;
    const visit = (layers: Layer[]): Layer[] => layers.map((layer) => {
      const shapes = layer.chart?.sheet === source.id ? shapesFor(layer.chart.id) : undefined;
      return shapes ? redraw(layer, shapes) : layer.objects ? { ...layer, objects: visit(layer.objects) } : layer;
    });
    const json = JSON.stringify({ ...canvas, objects: visit(canvas.objects) });
    return json === page.json ? page : { ...page, json };
  });
}
