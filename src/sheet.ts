// Spreadsheet rules: typed cells, calculation, CSV files, sorting, filtering, and adding or
// removing rows. No browser code, so Node checks use it directly.
import { areaOf, CellError, compareValues, columnName, evaluate, mapRefs, parseFormula, readRef } from "./formula.ts";
import type { Area, Formula, Ref, Result, Value } from "./formula.ts";

export const currencies = { USD: "$", EUR: "€", GBP: "£", EGP: "E£", SAR: "SAR ", AED: "AED " } as const;
type Currency = keyof typeof currencies;
export type NumberFormat = "number" | "percent" | Currency;
export const numberFormats = ["number", "percent", ...Object.keys(currencies)] as NumberFormat[];
export type CellLook = { n?: NumberFormat; b?: true; a?: "left" | "center" | "right" };
/** A formula without its equals sign, or a value with a look of its own. Plain values are stored as they are. */
export type StyledCell = CellLook & { v?: string | number | boolean; f?: string };
export type Cell = Value | StyledCell;
export type FilterKind = "is" | "contains" | "more" | "less" | "filled";
export const filterKinds: FilterKind[] = ["is", "contains", "more", "less", "filled"];
/** Hides the rows under a heading that do not match. */
export type Filter = { row: number; col: number; kind: FilterKind; value: string };
export type ChartKind = "bar" | "line" | "pie";
export const chartKinds: ChartKind[] = ["bar", "line", "pie"];
export type Chart = { id: string; kind: ChartKind; title: string; range: string };
export type Sheet = {
  rows: Cell[][];
  /** Column widths that were changed, by column. */
  widths?: Record<number, number>;
  /** Whether tables start with a row of headings. Worked out from the cells when missing. */
  header?: boolean;
  filters?: Filter[];
  charts?: Chart[];
};
export const ROW_LIMIT = 20_000, COLUMN_LIMIT = 200, CELL_LIMIT = 200_000, CHART_LIMIT = 30, TEXT_LIMIT = 5000;
export const COLUMN_WIDTH = 110;

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const isStyled = (cell: Cell | undefined): cell is StyledCell => isObject(cell);
export const cellAt = (sheet: Sheet, row: number, col: number): Cell => sheet.rows[row]?.[col] ?? null;
const unpack = (cell: Cell): StyledCell => isStyled(cell) ? cell : cell === null ? {} : { v: cell };
const lookOf = ({ n, b, a }: StyledCell): CellLook => ({ ...(n ? { n } : {}), ...(b ? { b } : {}), ...(a ? { a } : {}) });
export const styleAt = (sheet: Sheet, row: number, col: number): CellLook => lookOf(unpack(cellAt(sheet, row, col)));
/** Store a cell as simply as possible, so large tables stay small. */
function pack(cell: StyledCell): Cell {
  const look = lookOf(cell), { v, f } = cell;
  if (f !== undefined) return { f, ...look };
  if (Object.keys(look).length) return v === undefined ? look : { v, ...look };
  return v ?? null;
}
export const widthOf = (sheet: Sheet) => sheet.rows.reduce((most, row) => Math.max(most, row.length), 0);
function trim(rows: Cell[][]) {
  const next = rows.map((row) => {
    let end = row.length;
    while (end && (row[end - 1] ?? null) === null) end--;
    return end === row.length ? row : row.slice(0, end);
  });
  while (next.length && !next.at(-1)!.length) next.pop();
  return next;
}

// Reading and writing what people type

const plainNumber = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)?(?:\.\d+)?(?:e[+-]?\d{1,3})?$/i;
/** A number as people write it. Codes such as 007 and very long card numbers stay text, so no digit is lost. */
function readNumber(text: string) {
  if (!/^-?[\d.]/.test(text) || !plainNumber.test(text) || /^-?0\d/.test(text) || text.replace(/\D/g, "").length > 15) return undefined;
  const value = Number(text.replaceAll(",", ""));
  return Number.isFinite(value) ? value : undefined;
}
/** The value a piece of text stands for, never a formula. */
export function readValue(source: string): StyledCell {
  const text = source.trim();
  if (!text) return {};
  const number = readNumber(text);
  if (number !== undefined) return { v: number, ...(text.includes(",") ? { n: "number" as const } : {}) };
  if (/^(true|false)$/i.test(text)) return { v: /^t/i.test(text) };
  if (text.endsWith("%")) {
    const percent = readNumber(text.slice(0, -1).trim());
    if (percent !== undefined) return { v: Number((percent / 100).toPrecision(15)), n: "percent" };
  }
  const money = /^(-?)(E£|[$€£])\s*(\d.*|\.\d+)$/.exec(text), amount = money ? readNumber(money[3]) : undefined;
  if (money && amount !== undefined)
    return { v: money[1] ? -amount : amount, n: (Object.keys(currencies) as Currency[]).find((code) => currencies[code] === money[2]) };
  return { v: source.slice(0, TEXT_LIMIT) };
}
/** What is stored when someone types into a cell. A leading apostrophe keeps the rest as text. */
export function typeCell(old: Cell, text: string): Cell {
  const look = lookOf(unpack(old));
  if (text.startsWith("'")) return pack({ ...look, v: text.slice(1, TEXT_LIMIT) });
  if (/^=./.test(text)) return pack({ ...look, f: text.slice(1, TEXT_LIMIT) });
  return pack({ ...look, ...readValue(text), ...(look.n ? { n: look.n } : {}) });
}
/** The text to edit for a stored cell, which gives the same cell back when it is typed again. */
export function editText(cell: Cell): string {
  const { v, f, n } = unpack(cell);
  if (f !== undefined) return `=${f}`;
  if (v === undefined) return "";
  if (n === "percent" && typeof v === "number") return `${Number((v * 100).toPrecision(15))}%`;
  if (typeof v !== "string") return String(v).toUpperCase();
  return typeCell(null, v) === v ? v : `'${v}`;
}

const general = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 12, useGrouping: false });
const two = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const upTo = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export function formatValue(value: Result, format?: NumberFormat): string {
  if (value instanceof CellError) return value.code;
  if (value === null) return "";
  if (typeof value === "boolean") return String(value).toUpperCase();
  if (typeof value === "string") return value;
  if (format === "number") return upTo.format(value);
  if (format === "percent") return `${upTo.format(value * 100)}%`;
  if (format) return `${value < 0 ? "-" : ""}${currencies[format]}${two.format(Math.abs(value))}`;
  const size = Math.abs(value);
  return size && (size >= 1e15 || size < 1e-7) ? String(Number(value.toPrecision(6))) : general.format(value);
}

// Calculation

const parsed = new Map<string, Formula>();
function formulaFor(text: string) {
  let found = parsed.get(text);
  if (!found) {
    if (parsed.size > ROW_LIMIT) parsed.clear();
    parsed.set(text, found = parseFormula(text));
  }
  return found;
}
export type Results = (row: number, col: number) => Result;
/** Work out every formula once, each after the cells it uses. Works for long chains, and finds circles. */
export function calculate(sheet: Sheet): Results {
  const formulas = new Map<number, Formula>(), byColumn = new Map<number, number[]>(), done = new Map<number, Result>();
  // Every cell past the filled part is empty, so no range needs to read further.
  const size = { rows: sheet.rows.length, cols: widthOf(sheet) };
  const key = (row: number, col: number) => row * COLUMN_LIMIT + col;
  sheet.rows.forEach((row, r) => row.forEach((cell, c) => {
    if (!isStyled(cell) || cell.f === undefined) return;
    formulas.set(key(r, c), formulaFor(cell.f));
    const column = byColumn.get(c);
    if (column) column.push(r); else byColumn.set(c, [r]);
  }));
  const read: Results = (row, col) => {
    const cell = cellAt(sheet, row, col);
    if (!isStyled(cell)) return cell;
    return cell.f === undefined ? cell.v ?? null : done.get(key(row, col)) ?? null;
  };
  /** The formulas inside the areas that a formula uses. */
  const needs = ({ areas }: Formula) => {
    const found: number[] = [];
    for (const { top, left, bottom, right } of areas) for (let col = left; col <= Math.min(right, COLUMN_LIMIT - 1); col++) {
      const rows = byColumn.get(col);
      if (!rows) continue;
      let low = 0, high = rows.length;
      while (low < high) { const middle = (low + high) >> 1; if (rows[middle] < top) low = middle + 1; else high = middle; }
      for (; low < rows.length && rows[low] <= bottom; low++) found.push(key(rows[low], col));
    }
    return found;
  };
  // Follow what each formula needs with a list, because a deep chain would overflow the call stack.
  const open = new Map<number, number>();
  for (const start of formulas.keys()) {
    if (done.has(start)) continue;
    const path: { at: number; needs: number[]; next: number }[] = [];
    const enter = (at: number) => { open.set(at, path.length); path.push({ at, needs: needs(formulas.get(at)!), next: 0 }); };
    enter(start);
    while (path.length) {
      const top = path.at(-1)!, next = top.needs[top.next++];
      if (next === undefined) {
        path.pop();
        open.delete(top.at);
        if (!done.has(top.at)) done.set(top.at, evaluate(formulas.get(top.at)!, read, size));
      } else if (open.has(next)) {
        for (const { at } of path.slice(open.get(next))) done.set(at, new CellError("#CYCLE!"));
      } else if (!done.has(next)) enter(next);
    }
  }
  return read;
}

// Changing cells

export type Edit = { row: number; col: number; cell: Cell };
export function setCells(sheet: Sheet, edits: Edit[]): Sheet {
  const rows = [...sheet.rows], copied = new Set<number>();
  for (const { row, col, cell } of edits) {
    if (row >= ROW_LIMIT || col >= COLUMN_LIMIT || (cell === null && (rows[row]?.[col] ?? null) === null)) continue;
    while (rows.length <= row) rows.push([]);
    if (!copied.has(row)) { rows[row] = [...rows[row]]; copied.add(row); }
    while (rows[row].length < col) rows[row].push(null);
    rows[row][col] = cell;
  }
  return { ...sheet, rows: trim(rows) };
}
export const cellsIn = ({ top, left, bottom, right }: Area) =>
  Array.from({ length: bottom - top + 1 }, (_, r) => Array.from({ length: right - left + 1 }, (_, c) => ({ row: top + r, col: left + c }))).flat();
export const styleCells = (sheet: Sheet, area: Area, look: { [K in keyof CellLook]: CellLook[K] | undefined }) =>
  setCells(sheet, cellsIn(area).map(({ row, col }) => ({ row, col, cell: pack({ ...unpack(cellAt(sheet, row, col)), ...look } as StyledCell) })));
/** Empty the cells but keep how they look. */
export const clearCells = (sheet: Sheet, area: Area) =>
  setCells(sheet, cellsIn(area).map(({ row, col }) => ({ row, col, cell: pack(styleAt(sheet, row, col)) })));
/** Copy a cell elsewhere, moving references along as spreadsheets do. */
export function moveFormula(cell: Cell, rows: number, cols: number): Cell {
  if (!isStyled(cell) || cell.f === undefined) return cell;
  const shift = (ref: Ref) => ({ ...ref, row: ref.fixedRow ? ref.row : ref.row + rows, col: ref.fixedCol ? ref.col : ref.col + cols });
  return { ...cell, f: mapRefs(cell.f, (from, to) => {
    const a = shift(from), b = shift(to);
    return Math.min(a.row, b.row, a.col, b.col) < 0 ? null : [a, b];
  }) };
}
/** Repeat the first row of an area down, or its first column across when it is one row high. */
export function fillArea(sheet: Sheet, area: Area): Sheet {
  const down = area.bottom > area.top;
  return setCells(sheet, cellsIn(area).filter(({ row, col }) => down ? row > area.top : col > area.left).map(({ row, col }) => ({
    row, col, cell: moveFormula(cellAt(sheet, down ? area.top : row, down ? col : area.left), down ? row - area.top : 0, down ? 0 : col - area.left),
  })));
}

/** Add (count > 0) or remove rows or columns, keeping formulas, charts, and filters on the same cells. */
export function resizeSheet(sheet: Sheet, axis: "row" | "col", at: number, count: number): Sheet {
  const gone = Math.max(0, -count);
  const start = (index: number) => index < at ? index : index < at + gone ? at : index + count;
  const end = (index: number) => index < at ? index : index < at + gone ? at - 1 : index + count;
  const adjust = (formula: string) => mapRefs(formula, (from, to) => {
    const [first, last] = from[axis] <= to[axis] ? [from, to] : [to, from];
    const a = start(first[axis]), b = end(last[axis]);
    return b < a ? null : [{ ...first, [axis]: a }, { ...last, [axis]: b }];
  });
  const resize = <T>(items: T[], empty: () => T) => items.length <= at ? items
    : [...items.slice(0, at), ...Array.from({ length: Math.max(0, count) }, empty), ...items.slice(at + gone)];
  const rows = (axis === "row" ? resize(sheet.rows, () => []) : sheet.rows.map((row) => resize(row, () => null)))
    .slice(0, ROW_LIMIT).map((row) => row.some((cell) => isStyled(cell) && cell.f !== undefined)
      ? row.map((cell) => isStyled(cell) && cell.f !== undefined ? { ...cell, f: adjust(cell.f) } : cell) : row);
  const survives = (index: number) => index < at || index >= at + gone;
  return {
    ...sheet, rows: trim(rows.map((row) => row.slice(0, COLUMN_LIMIT))),
    ...(sheet.widths && axis === "col" ? { widths: Object.fromEntries(Object.entries(sheet.widths)
      .filter(([col]) => survives(Number(col))).map(([col, width]) => [start(Number(col)), width])) } : {}),
    ...(sheet.filters ? { filters: sheet.filters.filter((filter) => survives(filter[axis])).map((filter) => ({ ...filter, [axis]: start(filter[axis]) })) } : {}),
    ...(sheet.charts ? { charts: sheet.charts.map((chart) => ({ ...chart, range: adjust(chart.range) })) } : {}),
  };
}

// Tables, sorting, and filtering

const isFilled = (sheet: Sheet, row: number, col: number) => {
  const { v, f } = unpack(cellAt(sheet, row, col));
  return v !== undefined || f !== undefined;
};
/** The block of filled cells around a place, which is what sorting and filtering treat as one table. */
export function tableAround(sheet: Sheet, row: number, col: number): Area {
  const area = { top: row, bottom: row, left: col, right: col }, width = widthOf(sheet);
  const across = (at: number) => { for (let c = Math.max(0, area.left - 1); c <= area.right + 1; c++) if (isFilled(sheet, at, c)) return true; return false; };
  const down = (at: number) => { for (let r = Math.max(0, area.top - 1); r <= area.bottom + 1; r++) if (isFilled(sheet, r, at)) return true; return false; };
  for (let grown = true; grown; ) {
    grown = false;
    while (area.bottom + 1 < sheet.rows.length && across(area.bottom + 1)) { area.bottom++; grown = true; }
    while (area.top > 0 && across(area.top - 1)) { area.top--; grown = true; }
    while (area.right + 1 < width && down(area.right + 1)) { area.right++; grown = true; }
    while (area.left > 0 && down(area.left - 1)) { area.left--; grown = true; }
  }
  return area;
}
export function hasHeader(sheet: Sheet, { top, left, bottom, right }: Area) {
  if (bottom === top) return false;
  if (sheet.header !== undefined) return sheet.header;
  for (let col = left; col <= right; col++) {
    const { v, f } = unpack(cellAt(sheet, top, col));
    if (f !== undefined || (v !== undefined && typeof v !== "string")) return false;
  }
  return true;
}
/** The rows of a table that hold its data: without headings above, and without totals below. */
export function dataRows(sheet: Sheet, area: Area): Area {
  const top = area.top + (hasHeader(sheet, area) ? 1 : 0);
  const isTotal = (row: number) => {
    for (let col = area.left; col <= area.right; col++) {
      const { f } = unpack(cellAt(sheet, row, col));
      if (f !== undefined && formulaFor(f).areas.some((used) => used.bottom > used.top && used.top < row && used.bottom >= top)) return true;
    }
    return false;
  };
  let { bottom } = area;
  while (bottom > top && isTotal(bottom)) bottom--;
  return { ...area, top, bottom };
}
/** Put the rows of an area in order. Formulas go with their row and keep using the cells of that row. */
export function sortRows(sheet: Sheet, area: Area, col: number, descending: boolean): Sheet {
  const results = calculate(sheet);
  const order = Array.from({ length: area.bottom - area.top + 1 }, (_, index) => area.top + index).map((row) => {
    const value = results(row, col);
    return { row, value: value instanceof CellError ? null : value };
  }).sort((a, b) => a.value === null || b.value === null ? Number(a.value === null) - Number(b.value === null)
    : descending ? compareValues(b.value, a.value) : compareValues(a.value, b.value));
  const now = new Map(order.map(({ row }, index) => [row, area.top + index]));
  const within = (at: number) => at >= area.left && at <= area.right;
  return setCells(sheet, order.flatMap(({ row }, index) => Array.from({ length: area.right - area.left + 1 }, (_, offset): Edit => {
    const at = area.left + offset, cell = cellAt(sheet, row, at);
    return { row: area.top + index, col: at, cell: isStyled(cell) && cell.f !== undefined ? { ...cell, f: mapRefs(cell.f, (from, to) =>
      from.row === to.row && within(from.col) && within(to.col) && now.has(from.row)
        ? [{ ...from, row: now.get(from.row)! }, { ...to, row: now.get(from.row)! }] : [from, to]) } : cell };
  })));
}
function matches({ kind, value }: Filter, result: Result) {
  const text = formatValue(result).toLowerCase(), wanted = value.trim().toLowerCase(), target = readValue(value).v;
  if (kind === "filled") return text !== "";
  if (!wanted) return true;
  if (kind === "contains") return text.includes(wanted);
  if (kind === "is") return typeof result === "number" && typeof target === "number" ? result === target : text === wanted;
  return typeof result === "number" && typeof target === "number" && (kind === "more" ? result > target : result < target);
}
/** The rows that filters hide. */
export function hiddenRows(sheet: Sheet, results: Results): Set<number> {
  const hidden = new Set<number>();
  for (const filter of sheet.filters ?? []) {
    const { bottom } = dataRows(sheet, tableAround(sheet, filter.row, filter.col));
    for (let row = filter.row + 1; row <= bottom; row++) if (!matches(filter, results(row, filter.col))) hidden.add(row);
  }
  return hidden;
}

// CSV files

/** Read CSV text. Commas, semicolons, and tabs all work, also inside quoted fields. `given` skips guessing which one. */
export function parseCsv(source: string, given?: "," | ";" | "\t"): string[][] {
  const text = source.replace(/^﻿/, ""), counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0 };
  let quoted = false;
  // The first line that has any separator shows which one the file uses.
  if (!given) for (const letter of text) {
    if (letter === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (letter === "\n" || letter === "\r") { if (Object.values(counts).some(Boolean)) break; }
    else if (letter in counts) counts[letter]++;
  }
  const separator = given ?? Object.keys(counts).reduce((best, key) => counts[key] > counts[best] ? key : best);
  const rows: string[][] = [];
  let row: string[] = [], at = 0;
  while (at < text.length || row.length) {
    let field = "";
    if (text[at] === '"') {
      for (at++; at < text.length; at++) {
        if (text[at] !== '"') field += text[at];
        else if (text[at + 1] === '"') { field += '"'; at++; }
        else { at++; break; }
      }
    }
    const from = at;
    while (at < text.length && text[at] !== separator && text[at] !== "\n" && text[at] !== "\r") at++;
    row.push(field + text.slice(from, at));
    if (text[at] === separator) { at++; continue; }
    at += text[at] === "\r" && text[at + 1] === "\n" ? 2 : 1;
    rows.push(row);
    row = [];
  }
  return rows;
}
/**
 * Cells from the clipboard. Other spreadsheets copy rows as lines of tab-separated text, so commas stay in
 * their cell, and a line without tabs is one cell. Excel also ends the last row with a line break, which
 * starts no row of its own: as one, it would clear the cell below what was pasted.
 */
export function parsePasted(source: string): string[][] {
  const text = source.replaceAll("\r\n", "\n").replace(/\n$/, "");
  return parseCsv(text.includes("\t") || text.includes('"') ? text : text.split("\n").map((line) => `"${line.replaceAll('"', '""')}"`).join("\n"), "\t");
}
/** Text that another spreadsheet would run as a formula. */
const runs = /^[=+@\t\r-]/;
/** Cells from a CSV file. Text that looks like a formula stays text. */
export function sheetFromCsv(text: string): { sheet: Sheet; dropped: number } {
  const rows = parseCsv(text), longest = rows.reduce((most, row) => Math.max(most, row.length), 1), columns = Math.min(COLUMN_LIMIT, longest);
  const kept = rows.slice(0, Math.min(ROW_LIMIT, Math.floor(CELL_LIMIT / columns)));
  const cell = (field: string) => /^'[=+@\t\r-]/.test(field) ? field.slice(1, TEXT_LIMIT) : pack(readValue(field));
  return { sheet: { rows: trim(kept.map((row) => row.slice(0, columns).map(cell))) }, dropped: rows.length - kept.length };
}
/** Values only: formulas are written as their results, and looks and charts are left out. */
export function toCsv(sheet: Sheet, results = calculate(sheet)) {
  const width = widthOf(sheet);
  const field = (value: Result) => {
    let text = value instanceof CellError ? value.code : value === null ? "" : typeof value === "boolean" ? String(value).toUpperCase() : String(value);
    if (typeof value === "string" && runs.test(text)) text = `'${text}`;
    return /[",;\t\r\n]|^\s|\s$/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return sheet.rows.map((_, row) => `${Array.from({ length: width }, (_, col) => field(results(row, col))).join(",")}\r\n`).join("");
}

// Charts

/** An area written as A1:C10, or undefined when it is not one. */
export function readArea(text: string): Area | undefined {
  const [first, last = first, more] = text.replaceAll("$", "").trim().split(":");
  const a = readRef(first), b = readRef(last);
  return a && b && more === undefined && Math.max(a.col, b.col) < COLUMN_LIMIT && Math.max(a.row, b.row) < ROW_LIMIT ? areaOf(a, b) : undefined;
}
export const writeArea = ({ top, left, bottom, right }: Area) => `${columnName(left)}${top + 1}:${columnName(right)}${bottom + 1}`;
export type ChartData = { labels: string[]; series: { name: string; values: (number | null)[]; format?: NumberFormat }[] };
/** What a chart shows. A first column of words becomes the labels, and a first row of words the names. */
export function chartData(sheet: Sheet, range: string, results = calculate(sheet)): ChartData | undefined {
  const area = readArea(range);
  if (!area) return undefined;
  const { top, left, right } = area, bottom = Math.max(top, Math.min(area.bottom, sheet.rows.length - 1));
  let named = bottom > top;
  for (let col = left; col <= right; col++) { const value = results(top, col); if (value !== null && typeof value !== "string") named = false; }
  const first = top + (named ? 1 : 0), rows = Array.from({ length: bottom - first + 1 }, (_, index) => first + index);
  const labeled = right > left && rows.some((row) => typeof results(row, left) === "string");
  const columns = Array.from({ length: right - left + 1 }, (_, index) => left + index).slice(labeled ? 1 : 0);
  return {
    labels: rows.map((row, index) => labeled ? formatValue(results(row, left), styleAt(sheet, row, left).n) : String(index + 1)),
    series: columns.map((col) => ({
      name: named && results(top, col) !== null ? formatValue(results(top, col)) : `Column ${columnName(col)}`,
      values: rows.map((row) => { const value = results(row, col); return typeof value === "number" ? value : null; }),
      format: rows.map((row) => styleAt(sheet, row, col).n).find(Boolean),
    })).filter(({ values }) => values.some((value) => value !== null)),
  };
}

// Saved files

const oneOf = <T extends string>(value: unknown, options: readonly T[]) => options.includes(value as T) ? value as T : undefined;
function parseCell(value: unknown): Cell {
  if (typeof value === "string") return value.slice(0, TEXT_LIMIT);
  if (typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) return value;
  if (!isObject(value)) return null;
  const v = isObject(value.v) ? null : parseCell(value.v) as Value;
  return pack({
    ...(v === null ? {} : { v }), ...(typeof value.f === "string" && value.f ? { f: value.f.slice(0, TEXT_LIMIT) } : {}),
    n: oneOf(value.n, numberFormats), b: value.b === true ? true : undefined, a: oneOf(value.a, ["left", "center", "right"] as const),
  });
}
const whole = (value: unknown, limit: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < limit;
const list = (value: unknown, limit: number): unknown[] => Array.isArray(value) ? value.slice(0, limit) : [];
export function parseSheet(value: unknown): Sheet {
  if (!isObject(value) || !Array.isArray(value.rows) || value.rows.length > ROW_LIMIT) throw new Error("Invalid spreadsheet");
  const rows = value.rows.map((row: unknown): Cell[] => {
    if (!Array.isArray(row) || row.length > COLUMN_LIMIT) throw new Error("Invalid spreadsheet");
    return row.map(parseCell);
  });
  const widths = isObject(value.widths) ? Object.entries(value.widths).filter(([col, width]) =>
    whole(Number(col), COLUMN_LIMIT) && typeof width === "number" && width >= 30 && width <= 800) : [];
  const ids = new Set<string>();
  const charts = list(value.charts, CHART_LIMIT).flatMap((chart): Chart[] => {
    if (!isObject(chart) || typeof chart.id !== "string" || !chart.id || chart.id.length > 100 || ids.has(chart.id) ||
      typeof chart.range !== "string" || chart.range.length > 40) return [];
    ids.add(chart.id);
    return [{ id: chart.id, kind: oneOf(chart.kind, chartKinds) ?? "bar", title: typeof chart.title === "string" ? chart.title.slice(0, 200) : "", range: chart.range }];
  });
  const filters = list(value.filters, COLUMN_LIMIT).flatMap((filter): Filter[] => {
    if (!isObject(filter)) return [];
    const { row, col, value: wanted } = filter, kind = oneOf(filter.kind, filterKinds);
    return kind && whole(row, ROW_LIMIT) && whole(col, COLUMN_LIMIT) ? [{ row, col, kind, value: typeof wanted === "string" ? wanted.slice(0, 200) : "" }] : [];
  });
  return {
    rows: trim(rows), ...(widths.length ? { widths: Object.fromEntries(widths) as Record<number, number> } : {}),
    ...(typeof value.header === "boolean" ? { header: value.header } : {}), ...(filters.length ? { filters } : {}), ...(charts.length ? { charts } : {}),
  };
}
const recent = new Map<string, Sheet>();
/** Read a saved spreadsheet, remembering a few because several parts of the editor ask for the same one. */
export function readSheet(json: string | null): Sheet {
  if (!json) return { rows: [] };
  let sheet = recent.get(json);
  if (!sheet) {
    sheet = parseSheet(JSON.parse(json));
    if (recent.size > 8) recent.delete(recent.keys().next().value!);
    recent.set(json, sheet);
  }
  return sheet;
}
export const writeSheet = (sheet: Sheet) => JSON.stringify(parseSheet(sheet));
