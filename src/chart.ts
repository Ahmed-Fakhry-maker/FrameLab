// Draws charts as a short list of plain shapes. The spreadsheet, documents, and artboards all show
// these same shapes. No browser code, so Node checks use it directly.
import { currencies, formatValue } from "./sheet.ts";
import type { ChartData, ChartKind, NumberFormat } from "./sheet.ts";

export type Shape =
  | { t: "rect"; x: number; y: number; w: number; h: number; fill: string }
  | { t: "path"; d: string; fill?: string; stroke?: string; line?: number; tip?: string }
  | { t: "text"; x: number; /** The baseline. */ y: number; text: string; size: number; fill: string; anchor?: "middle" | "end"; bold?: true };

/** Checked for color blindness in this order. Series keep their color when others are added after them. */
export const seriesColors = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"];
const INK = "#191919", QUIET = "#666666", GRID = "#e7e7e7", AXIS = "#c2c2c2", SURFACE = "#ffffff", REST = "#9a9a9a";
export const CHART_FONT = "DM Sans";
export const CHART_SIZE = { width: 560, height: 340 };
/** More than this cannot be told apart, so the chart says that it shows only the first ones. */
const LIMITS: Record<ChartKind, number> = { bar: 60, line: 400, pie: Infinity };
const PAD = 18, TICK = 11;

const round = (value: number) => Math.round(value * 100) / 100;
/** Close enough for leaving room. DM Sans letters are a little over half as wide as they are tall. */
const room = (text: string, size: number) => text.length * size * 0.57;
function shorten(text: string, width: number, size: number) {
  const most = Math.max(1, Math.floor(width / (size * 0.57)));
  return text.length <= most ? text : `${text.slice(0, Math.max(1, most - 1)).trimEnd()}…`;
}
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
function tickText(value: number, format: NumberFormat | undefined, most: number) {
  if (format === "percent") return formatValue(value, "percent");
  const money = format && format !== "number" ? currencies[format] : "";
  const size = Math.abs(value);
  return `${value < 0 ? "-" : ""}${money}${most >= 10_000 ? compact.format(size) : formatValue(size, "number")}`;
}
/** Round numbers that cover the values and zero, when `zero` is set. */
export function ticksFor(values: number[], zero: boolean) {
  let low = Math.min(...values, ...(zero ? [0] : [])), high = Math.max(...values, ...(zero ? [0] : []));
  if (low === high) { high = low > 0 ? low : low + 1; low = Math.min(0, low); }
  const rough = (high - low) / 4, power = 10 ** Math.floor(Math.log10(rough));
  const step = power * [1, 2, 2.5, 5, 10].find((size) => size * power >= rough * 0.999)!;
  const first = Math.floor(low / step + 1e-9), last = Math.ceil(high / step - 1e-9);
  return Array.from({ length: last - first + 1 }, (_, index) => Number(((first + index) * step).toPrecision(12)));
}
/** A bar whose free end is rounded and whose other end sits flat on the baseline. */
function bar(x: number, width: number, base: number, end: number) {
  const radius = Math.min(4, width / 2, Math.abs(end - base)), way = end < base ? 1 : -1, turn = way > 0 ? 1 : 0;
  return `M ${round(x)} ${round(base)} L ${round(x)} ${round(end + way * radius)} A ${round(radius)} ${round(radius)} 0 0 ${turn} ${round(x + radius)} ${round(end)} ` +
    `L ${round(x + width - radius)} ${round(end)} A ${round(radius)} ${round(radius)} 0 0 ${turn} ${round(x + width)} ${round(end + way * radius)} L ${round(x + width)} ${round(base)} Z`;
}
const disc = (x: number, y: number, r: number) =>
  `M ${round(x - r)} ${round(y)} A ${r} ${r} 0 1 1 ${round(x + r)} ${round(y)} A ${r} ${r} 0 1 1 ${round(x - r)} ${round(y)} Z`;

export function chartShapes(kind: ChartKind, title: string, source: ChartData | undefined, { width, height } = CHART_SIZE): Shape[] {
  const shapes: Shape[] = [{ t: "rect", x: 0, y: 0, w: width, h: height, fill: SURFACE }];
  const text = (value: string, x: number, y: number, size: number, fill = QUIET, more: { anchor?: "middle" | "end"; bold?: true } = {}) => {
    if (value) shapes.push({ t: "text", x: round(x), y: round(y), text: value, size, fill, ...more });
  };
  let top = PAD;
  if (title.trim()) { text(shorten(title.trim(), width - PAD * 2, 15), PAD, top + 14, 15, INK, { bold: true }); top += 26; }
  const count = source?.labels.length ?? 0, all = kind === "pie" ? source?.series.slice(0, 1) ?? [] : source?.series.slice(0, seriesColors.length) ?? [];
  const shown = Math.min(count, LIMITS[kind]), labels = source?.labels.slice(0, shown) ?? [];
  const series = all.map((one) => ({ ...one, values: one.values.slice(0, shown) }));
  const left = [
    ...(shown < count ? [`first ${shown} of ${count.toLocaleString("en-US")} rows`] : []),
    ...(all.length < (source?.series.length ?? 0) ? [`first ${all.length} of ${source!.series.length} columns`] : []),
  ].join(", ");
  if (left) { text(`Shows the ${left}`, PAD, top + 10, TICK); top += 20; }
  if (!series.some(({ values }) => values.some((value) => value !== null))) {
    text("No numbers to show", width / 2, height / 2, 13, QUIET, { anchor: "middle" });
    return shapes;
  }
  if (kind === "pie") { pie(); return shapes; }

  if (series.length > 1) {
    let x = PAD;
    series.forEach(({ name }, index) => {
      const label = shorten(name, 130, TICK), wide = 16 + room(label, TICK) + 14;
      if (x > PAD && x + wide > width - PAD) { x = PAD; top += 17; }
      shapes.push({ t: "path", d: disc(x + 4, top + 6, 4), fill: seriesColors[index] });
      text(label, x + 14, top + 10, TICK);
      x += wide;
    });
    top += 22;
  }
  const numbers = series.flatMap(({ values }) => values.filter((value) => value !== null)), format = series.find((one) => one.format)?.format;
  // Bars are compared by length, so they always start at zero. Lines only do when zero is near.
  const ticks = ticksFor(numbers, kind === "bar" || Math.min(...numbers) >= 0 && Math.min(...numbers) < Math.max(...numbers) * 0.5);
  const most = Math.max(...ticks.map(Math.abs)), names = ticks.map((tick) => tickText(tick, format, most));
  const start = PAD + Math.max(...names.map((name) => room(name, TICK))) + 8, end = width - PAD, floor = height - PAD - 20, ceiling = top + 10;
  const y = (value: number) => floor - (value - ticks[0]) / (ticks.at(-1)! - ticks[0]) * (floor - ceiling);
  ticks.forEach((tick, index) => {
    shapes.push({ t: "path", d: `M ${round(start)} ${round(y(tick))} L ${end} ${round(y(tick))}`, stroke: tick === 0 ? AXIS : GRID, line: 1 });
    text(names[index], start - 8, y(tick) + 4, TICK, QUIET, { anchor: "end" });
  });
  const band = (end - start) / shown, middle = (index: number) => start + band * (index + 0.5);
  const widest = Math.max(...labels.map((label) => room(label, TICK))) + 10, every = Math.max(1, Math.ceil(Math.min(widest, 76) / band));
  labels.forEach((label, index) => { if (index % every === 0) text(shorten(label, band * every - 6, TICK), middle(index), floor + 17, TICK, QUIET, { anchor: "middle" }); });
  const tip = (name: string, index: number, value: number) =>
    `${series.length > 1 ? `${name}, ` : ""}${labels[index]}: ${formatValue(value, format ?? "number")}`;

  if (kind === "bar") {
    const gap = 2, thick = Math.max(0.5, Math.min(24, (band * 0.76 - gap * (series.length - 1)) / series.length)), group = thick * series.length + gap * (series.length - 1);
    const direct = series.length === 1 && shown <= 8;
    series.forEach(({ name, values }, at) => values.forEach((value, index) => {
      if (value === null) return;
      const x = middle(index) - group / 2 + at * (thick + gap), tipY = y(value);
      if (value !== 0) shapes.push({ t: "path", d: bar(x, thick, y(0), tipY), fill: seriesColors[at], tip: tip(name, index, value) });
      if (direct) text(tickText(value, format, Math.abs(value)), middle(index), value < 0 ? tipY + 13 : tipY - 5, TICK, INK, { anchor: "middle" });
    }));
    return shapes;
  }
  series.forEach(({ name, values }, at) => {
    let d = "", joined = false, last = -1;
    values.forEach((value, index) => {
      if (value === null) { joined = false; return; }
      d += `${d ? " " : ""}${joined ? "L" : "M"} ${round(middle(index))} ${round(y(value))}`;
      // A point with gaps on both sides would otherwise draw nothing.
      if (!joined && (values[index + 1] ?? null) === null) d += ` L ${round(middle(index) + 0.01)} ${round(y(value))}`;
      joined = true;
      last = index;
    });
    if (last < 0) return;
    shapes.push({ t: "path", d, stroke: seriesColors[at], line: 2 });
    if (shown <= 60) values.forEach((value, index) => {
      if (value !== null && index !== last) shapes.push({ t: "path", d: disc(middle(index), y(value), 2.5), fill: seriesColors[at], tip: tip(name, index, value) });
    });
    shapes.push({ t: "path", d: disc(middle(last), y(values[last]!), 6), fill: SURFACE },
      { t: "path", d: disc(middle(last), y(values[last]!), 4), fill: seriesColors[at], tip: tip(name, last, values[last]!) });
  });
  return shapes;

  function pie() {
    const parts = labels.map((label, index) => ({ label, value: series[0].values[index] ?? 0 })).filter(({ value }) => value > 0);
    const total = parts.reduce((sum, { value }) => sum + value, 0);
    if (!total) { text("A pie needs numbers above zero", width / 2, height / 2, 13, QUIET, { anchor: "middle" }); return; }
    const kept = new Set([...parts].sort((a, b) => b.value - a.value).slice(0, parts.length > 6 ? 5 : 6));
    const slices: { label: string; value: number; fill: string }[] = parts.filter((part) => kept.has(part)).map((part, index) => ({ ...part, fill: seriesColors[index] }));
    if (slices.length < parts.length) slices.push({ label: `Other (${parts.length - slices.length})`, value: total - slices.reduce((sum, { value }) => sum + value, 0), fill: REST });
    const radius = Math.min((height - top - PAD) / 2, width * 0.24), cx = PAD + radius, cy = top + (height - top - PAD) / 2, inner = radius * 0.58;
    const point = (angle: number, r: number) => `${round(cx + Math.sin(angle) * r)} ${round(cy - Math.cos(angle) * r)}`;
    const share = (value: number) => `${(value / total * 100).toFixed(value / total < 0.1 ? 1 : 0)}%`;
    let from = 0;
    for (const { label, value, fill } of slices) {
      // A whole circle has no start and end, so its arc stops just short.
      const to = from + Math.min(value / total, 0.99999) * Math.PI * 2, large = to - from > Math.PI ? 1 : 0;
      shapes.push({ t: "path", d: `M ${point(from, radius)} A ${round(radius)} ${round(radius)} 0 ${large} 1 ${point(to, radius)} L ${point(to, inner)} A ${round(inner)} ${round(inner)} 0 ${large} 0 ${point(from, inner)} Z`,
        fill, ...(slices.length > 1 ? { stroke: SURFACE, line: 2 } : {}), tip: `${label}: ${formatValue(value, series[0].format ?? "number")} (${share(value)})` });
      from = to;
    }
    const x = cx + radius + 34, row = Math.min(26, (height - top - PAD) / slices.length);
    slices.forEach(({ label, value, fill }, index) => {
      const line = cy - row * slices.length / 2 + row * (index + 0.5);
      shapes.push({ t: "path", d: disc(x + 5, line, 5), fill });
      text(shorten(label, width - PAD - x - 70, 12), x + 18, line + 4, 12, INK);
      text(share(value), width - PAD, line + 4, 12, INK, { anchor: "end" });
    });
  }
}

const escape = (text: string) => text.replace(/[&<>"]/g, (letter) => `&#${letter.charCodeAt(0)};`);
/** The shapes as SVG markup, with each mark's value shown when the pointer rests on it. */
export const chartSvg = (shapes: Shape[], label: string, { width, height } = CHART_SIZE) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(label)}" font-family="'${CHART_FONT}', 'DM Sans Variable', sans-serif">${shapes.map((shape) => {
    if (shape.t === "rect") return `<rect x="${shape.x}" y="${shape.y}" width="${shape.w}" height="${shape.h}" fill="${escape(shape.fill)}"/>`;
    if (shape.t === "text") return `<text x="${shape.x}" y="${shape.y}" font-size="${shape.size}" fill="${escape(shape.fill)}"${shape.bold ? ' font-weight="700"' : ""}${shape.anchor ? ` text-anchor="${shape.anchor}"` : ""}>${escape(shape.text)}</text>`;
    const look = `fill="${escape(shape.fill ?? "none")}"${shape.stroke ? ` stroke="${escape(shape.stroke)}" stroke-width="${shape.line ?? 1}" stroke-linejoin="round" stroke-linecap="round"` : ""}`;
    return `<path d="${escape(shape.d)}" ${look}${shape.tip ? `><title>${escape(shape.tip)}</title></path>` : "/>"}`;
  }).join("")}</svg>`;

const SHAPE_LIMIT = 3000;
/** Check shapes from a saved file. */
export function parseShapes(value: unknown): Shape[] {
  if (!Array.isArray(value)) return [];
  const color = (paint: unknown) => typeof paint === "string" && /^#[0-9a-f]{6}$/i.test(paint) ? paint : undefined;
  return value.slice(0, SHAPE_LIMIT).flatMap((item): Shape[] => {
    if (!item || typeof item !== "object") return [];
    const shape = item as Record<string, unknown>, fill = color(shape.fill);
    const fine = (...keys: string[]) => keys.every((key) => Number.isFinite(shape[key]) && Math.abs(shape[key] as number) < 10_000);
    const { x, y, w, h, size } = shape as Record<string, number>;
    if (shape.t === "rect" && fill && fine("x", "y", "w", "h")) return [{ t: "rect", x, y, w, h, fill }];
    if (shape.t === "text" && fill && fine("x", "y", "size") && typeof shape.text === "string")
      return [{ t: "text", x, y, size, fill, text: shape.text.slice(0, 300), ...(shape.anchor === "middle" || shape.anchor === "end" ? { anchor: shape.anchor } : {}), ...(shape.bold === true ? { bold: true } : {}) }];
    const stroke = color(shape.stroke);
    if (shape.t === "path" && typeof shape.d === "string" && /^[MLAZ\d\s.e-]{1,100000}$/.test(shape.d) && (fill || stroke))
      return [{ t: "path", d: shape.d, ...(fill ? { fill } : {}), ...(stroke ? { stroke, line: fine("line") ? shape.line as number : 1 } : {}), ...(typeof shape.tip === "string" ? { tip: shape.tip.slice(0, 300) } : {}) }];
    return [];
  });
}
