// The spreadsheet editor. Only the cells on screen are drawn, so long tables stay quick.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ClipboardEvent, KeyboardEvent, PointerEvent } from "react";
import { AlignCenter, AlignLeft, AlignRight, ArrowDownAZ, ArrowDownZA, Bold, ChartColumn, Download, ListFilter, Redo2, Settings2, Trash2, Undo2, Upload } from "lucide-react";
import { CHART_FONT, chartSvg } from "./chart";
import { drawChart } from "./chartLayers";
import type { FlatProps } from "./DocEditor";
import { areaOf, CellError, cellName, columnName } from "./formula";
import type { Area } from "./formula";
import { loadFont } from "./fonts";
import { PageFields } from "./PageFields";
import {
  calculate, cellAt, cellsIn, CHART_LIMIT, chartData, chartKinds, clearCells, COLUMN_LIMIT, COLUMN_WIDTH, currencies, dataRows, editText, fillArea, filterKinds, formatValue,
  hasHeader, hiddenRows, moveFormula, parseCsv, readArea, readSheet, resizeSheet, ROW_LIMIT, setCells, sortRows, styleAt, styleCells, tableAround, toCsv, typeCell, widthOf, writeArea, writeSheet,
} from "./sheet";
import type { Cell, Chart, ChartKind, Filter, FilterKind, NumberFormat, Sheet } from "./sheet";
import { ToolButton } from "./ToolButton";

type Place = { row: number; col: number };
type Props = FlatProps & {
  onImport: (file: File) => void;
  /** Put a chart on another page. */
  onPlace: (chart: Chart, page: string) => void;
  save: (blob: Blob, name: string) => void;
};
const ROW = 28, HEAD = 28, SIDE = 52;
const filterNames: Record<FilterKind, string> = { is: "is exactly", contains: "contains", more: "is more than", less: "is less than", filled: "is filled in" };
const chartNames: Record<ChartKind, string> = { bar: "Bars", line: "Lines", pie: "Pie" };
/** Cells copied here, so pasting them keeps formulas and looks. The text tells whether the clipboard still holds them. */
let copied: { text: string; cells: Cell[][]; from: Place } | null = null;

/** A chart range is only used once it can be read. */
function RangeField({ value, onChange }: { value: string; onChange: (range: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null), shown = draft ?? value, wrong = !readArea(shown);
  return (
    <label className="stacked-field">Cells
      <input type="text" aria-label="Chart cells" value={shown} spellCheck={false} aria-invalid={wrong} maxLength={40}
        onChange={(event) => { setDraft(event.target.value); const area = readArea(event.target.value); if (area) onChange(writeArea(area)); }} onBlur={() => setDraft(null)} />
    </label>
  );
}

export function SheetEditor({ page, pages, pendingRef, onChange, onPage, onTravel, canUndo, canRedo, onCopy, onDelete, onExport, notify, onImport, onPlace, save }: Props) {
  const { sheet, results, hidden } = useMemo(() => {
    const sheet = readSheet(page.json), results = calculate(sheet);
    return { sheet, results, hidden: hiddenRows(sheet, results) };
  }, [page.json]);
  const scroller = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null), input = useRef<HTMLInputElement>(null), bar = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState<Place>({ row: 0, col: 0 }), [end, setEnd] = useState<Place>({ row: 0, col: 0 });
  const [editing, setEditing] = useState<{ text: string; inBar: boolean } | null>(null);
  const [view, setView] = useState({ left: 0, top: 0, width: 900, height: 600 });
  const [sizing, setSizing] = useState<{ col: number; width: number } | null>(null);
  const [filling, setFilling] = useState<Place | null>(null);
  const [panel, setPanel] = useState(false);
  const live = useRef({ sheet, editing, active });
  useLayoutEffect(() => { live.current = { sheet, editing, active }; });

  const columns = Math.min(COLUMN_LIMIT, Math.max(26, widthOf(sheet) + 3)), rowCount = Math.min(ROW_LIMIT, Math.max(100, sheet.rows.length + 40));
  const rows = useMemo(() => Array.from({ length: rowCount }, (_, row) => row).filter((row) => !hidden.has(row)), [rowCount, hidden]);
  const lefts = useMemo(() => {
    const edges = [0];
    for (let col = 0; col < columns; col++) edges.push(edges[col] + (sizing?.col === col ? sizing.width : sheet.widths?.[col] ?? COLUMN_WIDTH));
    return edges;
  }, [columns, sheet.widths, sizing]);
  const lineOf = (row: number) => {
    let low = 0, high = rows.length;
    while (low < high) { const middle = (low + high) >> 1; if (rows[middle] < row) low = middle + 1; else high = middle; }
    return Math.min(low, rows.length - 1);
  };
  const area = areaOf(active, end), single = area.top === area.bottom && area.left === area.right;

  const commit = useCallback((next: Sheet, key?: string) => onChange(writeSheet(next), key), [onChange]);
  const finish = useCallback(() => {
    const { sheet: now, editing: text, active: at } = live.current;
    if (!text) return;
    live.current.editing = null;
    setEditing(null);
    const old = cellAt(now, at.row, at.col);
    if (editText(old) !== text.text) commit(setCells(now, [{ ...at, cell: typeCell(old, text.text) }]));
  }, [commit]);
  const finishNow = useRef(finish);
  useLayoutEffect(() => { finishNow.current = finish; });
  useEffect(() => {
    const run = () => finishNow.current();
    pendingRef.current = run;
    window.addEventListener("pagehide", run);
    return () => { run(); pendingRef.current = null; window.removeEventListener("pagehide", run); };
  }, [pendingRef]);
  useEffect(() => {
    const element = scroller.current!;
    const update = () => setView({ left: element.scrollLeft, top: element.scrollTop, width: element.clientWidth, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    element.addEventListener("scroll", update, { passive: true });
    return () => { observer.disconnect(); element.removeEventListener("scroll", update); };
  }, []);
  // Charts measure their words in this font.
  useEffect(() => { void loadFont(CHART_FONT); }, []);
  const inCell = !!editing && !editing.inBar;
  useLayoutEffect(() => { if (inCell) input.current?.focus({ preventScroll: true }); }, [inCell]);

  /** Bring a cell into view. */
  const reveal = ({ row, col }: Place) => {
    const element = scroller.current!, top = lineOf(row) * ROW, left = lefts[col], right = lefts[col + 1];
    if (top < element.scrollTop) element.scrollTop = top;
    else if (top + ROW + HEAD > element.scrollTop + element.clientHeight) element.scrollTop = top + ROW + HEAD - element.clientHeight;
    if (left < element.scrollLeft) element.scrollLeft = left;
    else if (right + SIDE > element.scrollLeft + element.clientWidth) element.scrollLeft = Math.min(left, right + SIDE - element.clientWidth);
  };
  const select = (from: Place, to = from) => {
    finish();
    setActive(from);
    setEnd(to);
    reveal(to);
  };
  const step = ({ row, col }: Place, down: number, across: number): Place => ({
    row: rows[Math.max(0, Math.min(rows.length - 1, lineOf(row) + down))], col: Math.max(0, Math.min(columns - 1, col + across)),
  });
  /** Jump over a run of filled or empty cells, like other spreadsheets do. */
  const jump = (from: Place, down: number, across: number) => {
    const filled = ({ row, col }: Place) => results(row, col) !== null;
    let at = step(from, down, across);
    const run = filled(from) && filled(at);
    for (let next = step(at, down, across); next.row !== at.row || next.col !== at.col; next = step(at, down, across)) {
      if (run ? !filled(next) : filled(at)) break;
      at = next;
    }
    return at;
  };
  const start = (text?: string, inBar = false) => setEditing({ text: text ?? editText(cellAt(sheet, active.row, active.col)), inBar });
  const back = () => scroller.current?.focus({ preventScroll: true });
  const key = (event: KeyboardEvent) => {
    if (event.target !== scroller.current) return;
    const mod = event.ctrlKey || event.metaKey, letter = event.key.toLowerCase();
    const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], PageUp: [-Math.max(1, Math.floor(view.height / ROW) - 2), 0], PageDown: [Math.max(1, Math.floor(view.height / ROW) - 2), 0] };
    const move = arrows[event.key];
    const run = (action: () => void) => { event.preventDefault(); event.stopPropagation(); action(); };
    if (move) run(() => { const to = (mod ? jump : step)(event.shiftKey ? end : active, ...move); select(event.shiftKey ? active : to, to); });
    else if (event.key === "Enter") run(() => event.shiftKey ? select(step(active, -1, 0)) : start());
    else if (event.key === "F2") run(() => start());
    else if (event.key === "Tab") { if (active.col || !event.shiftKey) run(() => select(step(active, 0, event.shiftKey ? -1 : 1))); }
    else if (event.key === "Home") run(() => { const to = { row: mod ? rows[0] : end.row, col: 0 }; select(event.shiftKey ? active : to, to); });
    else if (event.key === "End") run(() => { const to = { row: mod ? Math.max(0, sheet.rows.length - 1) : end.row, col: Math.max(0, widthOf(sheet) - 1) }; select(event.shiftKey ? active : to, to); });
    else if (event.key === "Delete" || event.key === "Backspace") run(() => commit(clearCells(sheet, area)));
    else if (event.key === "Escape") run(() => setEnd(active));
    else if (mod && letter === "a") run(() => { setActive({ row: 0, col: 0 }); setEnd({ row: Math.max(0, sheet.rows.length - 1), col: Math.max(0, widthOf(sheet) - 1) }); });
    else if (mod && letter === "b") run(() => commit(styleCells(sheet, area, { b: styleAt(sheet, active.row, active.col).b ? undefined : true })));
    else if (mod && letter === "d") run(() => commit(fillArea(sheet, area)));
    else if (event.key.length === 1 && !mod && !event.altKey) run(() => start(event.key));
  };
  const typed = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") { event.preventDefault(); live.current.editing = null; setEditing(null); back(); }
    else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      const sign = event.shiftKey ? -1 : 1;
      select(step(active, event.key === "Enter" ? sign : 0, event.key === "Tab" ? sign : 0));
      back();
    }
  };

  const copy = (event: ClipboardEvent, cut = false) => {
    if (event.target !== scroller.current) return;
    event.preventDefault();
    const shown = Array.from({ length: area.bottom - area.top + 1 }, (_, index) => area.top + index).filter((row) => !hidden.has(row) && row < Math.max(1, sheet.rows.length));
    const across = Array.from({ length: area.right - area.left + 1 }, (_, index) => area.left + index);
    const quote = (text: string) => /["\t\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    const text = shown.map((row) => across.map((col) => quote(formatValue(results(row, col), styleAt(sheet, row, col).n))).join("\t")).join("\n");
    event.clipboardData.setData("text/plain", text);
    copied = { text, cells: shown.map((row) => across.map((col) => cellAt(sheet, row, col))), from: { row: area.top, col: area.left } };
    if (cut) commit(clearCells(sheet, area));
  };
  const paste = (event: ClipboardEvent) => {
    if (event.target !== scroller.current) return;
    event.preventDefault();
    const text = event.clipboardData.getData("text/plain").replaceAll("\r\n", "\n"), own = copied?.text === text ? copied : null;
    if (!text && !own) return;
    // Other spreadsheets copy cells as lines of tab-separated text, so commas in them stay in their cell.
    const cells: (Cell | string)[][] = own?.cells ?? parseCsv(text.includes("\t") || text.includes('"') ? text : text.split("\n").map((line) => `"${line.replaceAll('"', '""')}"`).join("\n"), "\t");
    const high = cells.length, wide = Math.max(1, ...cells.map((row) => row.length));
    // One copied cell fills everything that is selected.
    const { bottom, right } = high === 1 && wide === 1 ? area : { bottom: area.top + high - 1, right: area.left + wide - 1 };
    if (bottom >= ROW_LIMIT || right >= COLUMN_LIMIT) { notify("This does not fit. A spreadsheet can have 20,000 rows and 200 columns."); return; }
    const edits = cellsIn({ top: area.top, left: area.left, bottom, right }).map(({ row, col }) => {
      const value = cells[(row - area.top) % high][(col - area.left) % wide] ?? null;
      return { row, col, cell: own ? moveFormula(value, row - own.from.row - (row - area.top) % high, col - own.from.col - (col - area.left) % wide) : typeCell(cellAt(sheet, row, col), String(value ?? "")) };
    });
    tryCommit(() => setCells(sheet, edits));
    setEnd({ row: bottom, col: right });
  };
  /** Changes that could pass the size limits say so instead of failing. */
  const tryCommit = (make: () => Sheet) => {
    try { commit(make()); }
    catch { notify("This does not fit. A spreadsheet can have 20,000 rows, 200 columns, and 200,000 filled cells."); }
  };

  // The pointer
  const placeAt = (event: PointerEvent): Place => {
    const box = scroller.current!.getBoundingClientRect(), x = event.clientX - box.left - SIDE + scroller.current!.scrollLeft, y = event.clientY - box.top - HEAD + scroller.current!.scrollTop;
    const col = lefts.findIndex((left, index) => x < lefts[index + 1] && x >= left);
    return { row: rows[Math.max(0, Math.min(rows.length - 1, Math.floor(y / ROW)))], col: col < 0 ? x < 0 ? 0 : columns - 1 : col };
  };
  const down = (event: PointerEvent) => {
    const target = event.target as HTMLElement, box = scroller.current!.getBoundingClientRect();
    if (event.button || target.closest("input, button") || event.clientX > box.left + scroller.current!.clientWidth || event.clientY > box.top + scroller.current!.clientHeight) return;
    const column = target.closest<HTMLElement>("[data-size]"), head = target.closest<HTMLElement>("[data-head]")?.dataset.head, side = target.closest<HTMLElement>("[data-side]")?.dataset.side;
    const element = scroller.current!;
    if (column) {
      const col = Number(column.dataset.size), from = event.clientX, before = lefts[col + 1] - lefts[col];
      const width = (at: number) => Math.max(30, Math.min(800, Math.round(before + at - from)));
      const move = (next: globalThis.PointerEvent) => setSizing({ col, width: width(next.clientX) });
      const done = (next: globalThis.PointerEvent) => {
        window.removeEventListener("pointermove", move);
        setSizing(null);
        if (next.clientX !== from) commit({ ...live.current.sheet, widths: { ...live.current.sheet.widths, [col]: width(next.clientX) } });
      };
      event.preventDefault();
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", done, { once: true });
      return;
    }
    if (head) { const col = Number(head); select(event.shiftKey ? { row: 0, col: active.col } : { row: 0, col }, { row: rowCount - 1, col }); element.scrollTop = view.top; return; }
    if (side) { const row = Number(side); select(event.shiftKey ? { row: active.row, col: 0 } : { row, col: 0 }, { row, col: columns - 1 }); element.scrollLeft = view.left; return; }
    const at = placeAt(event);
    // While writing a formula, choosing a cell puts its name in.
    if (editing && /^=(?:.*[=(,;:+\-*/^&<>])?\s*$/.test(editing.text)) {
      event.preventDefault();
      setEditing({ ...editing, text: editing.text + cellName(at.row, at.col) });
      return;
    }
    const fill = !!target.closest("[data-fill]"), from = event.shiftKey ? active : at;
    if (fill) setFilling(end);
    else select(from, at);
    // A finger scrolls the table, so only a mouse or pen selects by dragging.
    if (event.pointerType === "touch" && !fill) return;
    element.setPointerCapture(event.pointerId);
    drag.current = fill ? "fill" : "select";
  };
  const drag = useRef<"select" | "fill" | null>(null);
  /** Where a fill ends: in the direction that was dragged furthest. */
  const fillTo = (at: Place): Place => at.row - area.bottom >= at.col - area.right ? { row: Math.max(area.bottom, at.row), col: area.right } : { row: area.bottom, col: Math.max(area.right, at.col) };
  const over = (event: PointerEvent) => {
    if (!drag.current) return;
    const at = placeAt(event);
    if (drag.current === "select") { setEnd(at); reveal(at); return; }
    setFilling(fillTo(at));
  };
  const up = (event: PointerEvent) => {
    if (drag.current === "fill") {
      const filling = fillTo(placeAt(event)), { sheet: now } = live.current, across = filling.col > area.right, target = { ...area, bottom: filling.row, right: filling.col };
      if (filling.row !== area.bottom || across) {
        const high = area.bottom - area.top + 1, wide = area.right - area.left + 1;
        tryCommit(() => setCells(now, cellsIn(target).filter(({ row, col }) => row > area.bottom || col > area.right).map(({ row, col }) => {
          const from = { row: area.top + (row - area.top) % high, col: area.left + (col - area.left) % wide };
          return { row, col, cell: moveFormula(cellAt(now, from.row, from.col), row - from.row, col - from.col) };
        })));
        setActive({ row: area.top, col: area.left });
        setEnd(filling);
      }
    }
    drag.current = null;
    setFilling(null);
  };

  // Tables
  const table = tableAround(sheet, active.row, active.col), data = dataRows(sheet, table), headed = hasHeader(sheet, table);
  const sort = (descending: boolean) => {
    if (data.bottom <= data.top) { notify("Choose a cell in the table you want to sort."); return; }
    if (data.right - data.left > 0 && results(data.top, active.col) === null && results(data.bottom, active.col) === null) { notify("This column is empty. Choose another one to sort by."); return; }
    commit(sortRows(sheet, data, active.col, descending));
    notify(`Sorted ${(data.bottom - data.top + 1).toLocaleString("en")} rows by ${headed ? formatValue(results(table.top, active.col)) || `column ${columnName(active.col)}` : `column ${columnName(active.col)}`}`);
  };
  const filters = sheet.filters ?? [], headRow = headed ? table.top : -1, filter = filters.find((item) => item.col === active.col && item.row === headRow);
  const setFilter = (next: Partial<Filter> | null) => {
    const others = filters.filter((item) => item !== filter);
    commit({ ...sheet, filters: next ? [...others, { row: headRow, col: active.col, kind: "contains", value: "", ...filter, ...next }] : others }, next && "value" in next ? `filter:${active.col}` : undefined);
  };
  const chartList = sheet.charts ?? [];
  const setCharts = (charts: Chart[], mergeKey?: string) => commit({ ...sheet, charts }, mergeKey);
  const addChart = () => {
    if (chartList.length >= CHART_LIMIT) { notify(`A spreadsheet can have ${CHART_LIMIT} charts.`); return; }
    // Without a selection, chart the table around the chosen cell, leaving its totals out.
    const range = writeArea(single ? { ...table, bottom: data.bottom } : { ...area, bottom: Math.max(area.top, Math.min(area.bottom, sheet.rows.length - 1)), right: Math.max(area.left, Math.min(area.right, widthOf(sheet) - 1)) });
    const shown = chartData(sheet, range, results);
    if (!shown?.series.length) { notify("Choose some cells with numbers to make a chart."); return; }
    setCharts([...chartList, { id: crypto.randomUUID(), kind: "bar", title: shown.series.length === 1 ? shown.series[0].name : "", range }]);
    setPanel(true);
  };
  const change = (id: string, values: Partial<Chart>, mergeKey?: string) => setCharts(chartList.map((chart) => chart.id === id ? { ...chart, ...values } : chart), mergeKey && `${mergeKey}:${id}`);
  const style = (look: Parameters<typeof styleCells>[2]) => commit(styleCells(sheet, { ...area, bottom: Math.min(area.bottom, Math.max(area.top, sheet.rows.length - 1)), right: Math.min(area.right, Math.max(area.left, widthOf(sheet) - 1)) }, look));

  const look = styleAt(sheet, active.row, active.col);
  const summary = useMemo(() => {
    if (area.top === area.bottom && area.left === area.right) return "";
    const numbers: number[] = [];
    let filled = 0;
    for (let row = area.top; row <= Math.min(area.bottom, sheet.rows.length - 1); row++) {
      if (hidden.has(row)) continue;
      for (let col = area.left; col <= area.right; col++) { const value = results(row, col); if (value !== null) filled++; if (typeof value === "number") numbers.push(value); }
    }
    const total = numbers.reduce((sum, value) => sum + value, 0), show = (value: number) => formatValue(Math.round(value * 100) / 100, "number");
    return numbers.length ? `Sum ${show(total)} · Average ${show(total / numbers.length)} · Count ${filled}` : filled ? `Count ${filled}` : "";
  }, [area.top, area.left, area.bottom, area.right, sheet, results, hidden]);

  const first = Math.max(0, Math.floor(view.top / ROW) - 4), shownRows = rows.slice(first, Math.ceil((view.top + view.height) / ROW) + 4);
  const shownCols = lefts.slice(0, -1).map((_, col) => col).filter((col) => lefts[col + 1] > view.left - 200 && lefts[col] < view.left + view.width + 200);
  const boxOf = ({ top, left, bottom, right }: Area) => ({ top: lineOf(top) * ROW, left: lefts[left], width: lefts[right + 1] - lefts[left], height: (lineOf(bottom) - lineOf(top) + 1) * ROW });
  const lines = area.bottom - area.top + 1, wide = area.right - area.left + 1;
  const changeGrid = (value: string) => {
    const [axis, place] = value.split("-") as ["row" | "col", string], size = axis === "row" ? Math.min(lines, 500) : Math.min(wide, 50), at = axis === "row" ? area.top : area.left;
    tryCommit(() => resizeSheet(sheet, axis, place === "after" ? at + size : at, place === "remove" ? -(axis === "row" ? lines : wide) : size));
    back();
  };
  const targets = pages.filter((item) => item.type !== "sheet");
  return <>
    <div className="flat-toolbar" role="toolbar" aria-label="Spreadsheet tools">
      <ToolButton label="Undo (Ctrl Z)" icon={Undo2} onRun={() => { finish(); onTravel(-1); }} disabled={!canUndo} />
      <ToolButton label="Redo (Ctrl Shift Z)" icon={Redo2} onRun={() => { finish(); onTravel(1); }} disabled={!canRedo} />
      <span className="toolbar-divider" />
      <select aria-label="Number format" value={look.n ?? ""} onChange={(event) => style({ n: (event.target.value || undefined) as NumberFormat | undefined })}>
        <option value="">Plain</option><option value="number">1,234.50</option><option value="percent">Percent</option>
        {Object.keys(currencies).map((currency) => <option key={currency}>{currency}</option>)}
      </select>
      <ToolButton label="Bold (Ctrl B)" icon={Bold} onRun={() => { finish(); style({ b: look.b ? undefined : true }); }} active={!!look.b} />
      <ToolButton label="Align cells left" icon={AlignLeft} onRun={() => { finish(); style({ a: look.a === "left" ? undefined : "left" }); }} active={look.a === "left"} />
      <ToolButton label="Align cells center" icon={AlignCenter} onRun={() => { finish(); style({ a: look.a === "center" ? undefined : "center" }); }} active={look.a === "center"} />
      <ToolButton label="Align cells right" icon={AlignRight} onRun={() => { finish(); style({ a: look.a === "right" ? undefined : "right" }); }} active={look.a === "right"} />
      <span className="toolbar-divider" />
      <ToolButton label="Sort A to Z, or low to high" icon={ArrowDownAZ} onRun={() => { finish(); sort(false); }} />
      <ToolButton label="Sort Z to A, or high to low" icon={ArrowDownZA} onRun={() => { finish(); sort(true); }} />
      <ToolButton label="Filter this column" icon={ListFilter} onRun={() => { finish();
        if (filter) setFilter(null);
        else if (headRow < 0) notify("Filters need a row of headings. Choose a cell in a table that has one.");
        else { setFilter({ kind: "filled" }); setPanel(true); }
      }} active={!!filter} />
      <ToolButton label="Add a chart" icon={ChartColumn} onRun={() => { finish(); addChart(); }} />
      <select aria-label="Rows and columns" value="" onChange={(event) => { finish(); changeGrid(event.target.value); }}>
        <option value="" disabled>Rows and columns</option>
        <option value="row-before">Add {lines > 1 ? `${Math.min(lines, 500)} rows` : "a row"} above</option><option value="row-after">Add {lines > 1 ? `${Math.min(lines, 500)} rows` : "a row"} below</option>
        <option value="col-before">Add {wide > 1 ? `${Math.min(wide, 50)} columns` : "a column"} before</option><option value="col-after">Add {wide > 1 ? `${Math.min(wide, 50)} columns` : "a column"} after</option>
        <option value="row-remove">Delete {lines > 1 ? `${lines} rows` : "this row"}</option><option value="col-remove">Delete {wide > 1 ? `${wide} columns` : "this column"}</option>
      </select>
      <span className="flat-space" />
      <ToolButton label="Open a CSV file" icon={Upload} onRun={() => { finish(); file.current?.click(); }} />
      <ToolButton label="Download as CSV" icon={Download} onRun={() => { finish();
        save(new Blob(["﻿", toCsv(sheet, results)], { type: "text/csv" }), `${page.name}.csv`);
        notify("Saved as CSV. It holds values only, without formulas, styles, or charts.");
      }} />
      <ToolButton label="Charts and settings" icon={Settings2} onRun={() => { finish(); setPanel(!panel); }} active={panel} />
    </div>
    <div className="formula-bar">
      <output aria-label="Selected cells">{single ? cellName(active.row, active.col) : writeArea(area)}</output>
      <input ref={bar} aria-label="Cell contents" spellCheck={false} maxLength={5000} placeholder="Type a value, or = and a formula such as =SUM(A1:A5)" value={editing?.text ?? editText(cellAt(sheet, active.row, active.col))}
        onFocus={() => { if (!editing) start(undefined, true); }} onChange={(event) => setEditing({ text: event.target.value, inBar: true })} onKeyDown={typed}
        onBlur={(event) => { if (event.relatedTarget !== input.current) finish(); }} />
    </div>
    <div className="flat-body">
      <div className="sheet-scroll" ref={scroller} tabIndex={0} role="grid" aria-label={`${page.name} cells`} aria-rowcount={sheet.rows.length} aria-colcount={widthOf(sheet)} aria-activedescendant={`cell-${cellName(active.row, active.col)}`}
        onKeyDown={key} onCopy={(event) => copy(event)} onCut={(event) => copy(event, true)} onPaste={paste} onPointerDown={down} onPointerMove={over} onPointerUp={up} onPointerCancel={() => { drag.current = null; setFilling(null); }}
        onDoubleClick={(event) => { if (!(event.target as HTMLElement).closest("[data-head], [data-side], input")) start(); }}>
        <div className="sheet-canvas" style={{ width: lefts[columns] + SIDE, height: rows.length * ROW + HEAD }}>
          <div className="sheet-heads" role="row" style={{ height: HEAD }}>
            <span className="sheet-corner" style={{ width: SIDE }} />
            {shownCols.map((col) => <span key={col} role="columnheader" data-head={col} className={col >= area.left && col <= area.right ? "chosen" : ""} style={{ left: SIDE + lefts[col], width: lefts[col + 1] - lefts[col] }}>
              {columnName(col)}{filters.some((item) => item.col === col) && <ListFilter size={11} aria-label="filtered" />}<i data-size={col} />
            </span>)}
          </div>
          {shownRows.map((row, index) => <div key={row} role="row" aria-rowindex={row + 1} className="sheet-row" style={{ top: HEAD + (first + index) * ROW, height: ROW }}>
            <span role="rowheader" data-side={row} className={row >= area.top && row <= area.bottom ? "chosen" : ""} style={{ width: SIDE }}>{row + 1}</span>
            {shownCols.map((col) => {
              const value = results(row, col), { n, b, a } = styleAt(sheet, row, col);
              return <span key={col} id={`cell-${cellName(row, col)}`} role="gridcell" aria-colindex={col + 1} aria-selected={row >= area.top && row <= area.bottom && col >= area.left && col <= area.right}
                className={value instanceof CellError ? "wrong" : undefined} style={{ left: SIDE + lefts[col], width: lefts[col + 1] - lefts[col], fontWeight: b && 700, textAlign: a ?? (typeof value === "number" ? "right" : undefined) }}>
                {formatValue(value, n)}</span>;
            })}
          </div>)}
          <div className="sheet-layer" style={{ left: SIDE, top: HEAD }}>
            <div className="sheet-area" style={boxOf(area)} />
            {filling && <div className="sheet-filling" style={boxOf({ ...area, bottom: filling.row, right: filling.col })} />}
            <div className="sheet-active" style={boxOf(areaOf(active, active))} />
            {!editing && <i className="sheet-fill" data-fill style={{ left: lefts[area.right + 1] - 5, top: (lineOf(area.bottom) + 1) * ROW - 5 }} />}
            {editing && !editing.inBar && <input ref={input} aria-label={`Edit ${cellName(active.row, active.col)}`} spellCheck={false} maxLength={5000} value={editing.text}
              style={{ ...boxOf(areaOf(active, active)), width: Math.max(lefts[active.col + 1] - lefts[active.col], Math.min(420, editing.text.length * 8 + 24)) }}
              onChange={(event) => setEditing({ text: event.target.value, inBar: false })} onKeyDown={typed} onBlur={(event) => { if (event.relatedTarget !== bar.current) finish(); }} />}
          </div>
        </div>
      </div>
      <aside className={`flat-panel ${panel ? "open" : ""}`} aria-label="Spreadsheet settings">
        {filter && <section className="properties-section">
          <div className="section-heading"><h2>Filter: {formatValue(results(filter.row, filter.col)) || `column ${columnName(filter.col)}`}</h2></div>
          <label className="stacked-field">Show rows where it
            <select aria-label="Filter rule" value={filter.kind} onChange={(event) => setFilter({ kind: event.target.value as FilterKind })}>
              {filterKinds.map((kind) => <option key={kind} value={kind}>{filterNames[kind]}</option>)}
            </select></label>
          {filter.kind !== "filled" && <label className="stacked-field">Value
            <input type="text" aria-label="Filter value" maxLength={200} value={filter.value} onChange={(event) => setFilter({ value: event.target.value })} /></label>}
          <button className="panel-export-button" onClick={() => setFilter(null)}><Trash2 size={14} />Remove filter</button>
        </section>}
        {!!filters.length && <section className="properties-section">
          <p className="panel-note">{hidden.size.toLocaleString("en")} {hidden.size === 1 ? "row is" : "rows are"} hidden. Totals still count {hidden.size === 1 ? "it" : "them"}.</p>
          <button className="text-button" onClick={() => commit({ ...sheet, filters: [] })}>Show all rows</button>
        </section>}
        <section className="properties-section">
          <div className="section-heading"><h2>Charts</h2></div>
          {!chartList.length && <p className="panel-note">Choose cells with numbers, then add a chart. It follows those cells.</p>}
          {chartList.map((chart) => <div key={chart.id} className="sheet-chart">
            <div dangerouslySetInnerHTML={{ __html: chartSvg(drawChart(sheet, chart, results), chart.title || "Chart") }} />
            <label className="stacked-field">Title
              <input type="text" aria-label="Chart title" maxLength={200} value={chart.title} onChange={(event) => change(chart.id, { title: event.target.value }, "title")} /></label>
            <div className="flat-pair">
              <label className="stacked-field">Type
                <select aria-label="Chart type" value={chart.kind} onChange={(event) => change(chart.id, { kind: event.target.value as ChartKind })}>
                  {chartKinds.map((kind) => <option key={kind} value={kind}>{chartNames[kind]}</option>)}
                </select></label>
              <RangeField value={chart.range} onChange={(range) => change(chart.id, { range }, "range")} />
            </div>
            {!!targets.length && <select aria-label="Add chart to" value="" onChange={(event) => onPlace(chart, event.target.value)}>
              <option value="" disabled>Add to a page…</option>
              {targets.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>}
            <button className="panel-export-button" onClick={() => setCharts(chartList.filter(({ id }) => id !== chart.id))}><Trash2 size={14} />Delete chart</button>
          </div>)}
          <button className="panel-export-button" onClick={addChart}><ChartColumn size={14} />Add a chart</button>
        </section>
        <section className="properties-section">
          <div className="section-heading"><h2>Table</h2></div>
          <label className="check-field"><input type="checkbox" checked={headed} disabled={table.top === table.bottom} onChange={(event) => commit({ ...sheet, header: event.target.checked })} />First row is headings</label>
          <p className="panel-note">Headings stay at the top when you sort.</p>
        </section>
        <PageFields page={page} kind="Spreadsheet" onlyPage={pages.length < 2} onPage={onPage} onCopy={onCopy} onDelete={onDelete} onExport={onExport} />
      </aside>
    </div>
    <div className="flat-status">
      <span role="status">{summary || `${sheet.rows.length.toLocaleString("en")} ${sheet.rows.length === 1 ? "row" : "rows"}${hidden.size ? `, ${(sheet.rows.length - hidden.size).toLocaleString("en")} shown` : ""}`}</span>
    </div>
    <input ref={file} type="file" className="hidden-input" accept=".csv,.tsv,.txt,text/csv" aria-label="Choose a CSV file" onChange={(event) => {
      const [chosen] = event.target.files ?? [];
      if (chosen) onImport(chosen);
      event.target.value = "";
    }} />
  </>;
}
