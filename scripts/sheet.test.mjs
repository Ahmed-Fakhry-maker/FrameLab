// Checks for spreadsheet rules: formulas, sorting, filters, CSV files, and charts. These run in Node.
import test from "node:test";
import assert from "node:assert/strict";
import { CellError } from "../src/formula.ts";
import {
  calculate, cellAt, chartData, dataRows, editText, fillArea, formatValue, hiddenRows, parseCsv, parsePasted, parseSheet, readArea, readSheet, resizeSheet, setCells,
  sheetFromCsv, sortRows, styleCells, tableAround, toCsv, typeCell, writeSheet,
} from "../src/sheet.ts";

const sheet = (rows, more) => ({ rows: rows.map((row) => row.map((cell) => typeof cell === "string" ? typeCell(null, cell) : cell)), ...more });
const show = (value) => value instanceof CellError ? value.code : value;
/** The result of one formula, with other cells beside it from B1. */
const run = (formula, ...rows) => show(calculate(sheet([[`=${formula}`, ...(rows[0] ?? [])], ...rows.slice(1).map((row) => [null, ...row])]))(0, 0));

test("arithmetic follows spreadsheet order", () => {
  for (const [formula, result] of [["1+2*3", 7], ["(1+2)*3", 9], ["2^3^2", 64], ["-2^2", 4], ["2^-1", 0.5], ["10-4-3", 3], ["50%*8", 4], ["1.5e2+.5", 150.5],
    ["7/2", 3.5], ["1/0", "#DIV/0!"], ["0^-1", "#VALUE!"], ["1=1", true], ["1<>1", false], ["\"a\"=\"A\"", true], ["2>1+3", false], ["\"a\"&1+1", "a2"], ["\"say \"\"hi\"\"\"", 'say "hi"'],
    ["TRUE+1", 2], ["\"5\"+1", 6], ["\"five\"+1", "#VALUE!"], ["B9+1", 1], ["--3", 3], ["1 + 2 ", 3]])
    assert.equal(run(formula), result, formula);
});
test("functions match what spreadsheets give", () => {
  const cells = [[1, "apple"], [2, null], [3, "=1/4"], ["4x", true]];
  for (const [formula, result] of [["SUM(B1:B4)", 6], ["sum(B1:C4, 10)", 16.25], ["AVERAGE(B1:B4)", 2], ["COUNT(B1:C4)", 4], ["COUNTA(B1:C4)", 7], ["MIN(B1:B3)", 1], ["MAX(B1:B3;9)", 9],
    ["AVERAGE(C1:C2)", "#DIV/0!"], ["SUM(\"x\")", "#VALUE!"], ["MEDIAN(B1:B3)", 2], ["MIN(C1:C1)", 0], ["ROUND(2.345,2)", 2.35], ["ROUND(1.005,2)", 1.01], ["ROUND(-2.5)", -3], ["ROUND(1234,-2)", 1200],
    ["IF(B1>0,\"yes\",1/0)", "yes"], ["IF(B1>5,1)", false], ["IFERROR(1/0,\"none\")", "none"], ["AND(B1=1,B2=2)", true], ["OR(FALSE,B1=9)", false], ["NOT(1)", false],
    ["COUNTIF(B1:B4,\">1\")", 2], ["COUNTIF(C1:C4,\"APPLE\")", 1], ["SUMIF(B1:B3,\">=2\")", 5], ["CONCAT(B1:B2,\"!\")", "12!"], ["LEN(C1)", 5], ["PRODUCT(B1:B3)", 6],
    ["NOPE(1)", "#NAME?"], ["constructor(1)", "#NAME?"], ["toString(1)", "#NAME?"], ["banana", "#NAME?"], ["SUM(", "#ERROR!"], ["1+", "#ERROR!"], ["SUM()", "#ERROR!"], ["1 2", "#ERROR!"], ["B1:B3", "#VALUE!"], ["'x'", "#ERROR!"], ["#REF!+1", "#REF!"]])
    assert.equal(run(formula, ...cells), result, formula);
  assert.equal(run(`${"(".repeat(2000)}1${")".repeat(2000)}`), "#ERROR!", "a hostile formula cannot crash the page");
});
test("circles are found, and only spoil what depends on them", () => {
  const results = calculate(sheet([["=B1", "=C1", "=A1+1", "=A1", "=E1"], ["=SUM(A2:A3)", 5, "=B2*2"]]));
  assert.deepEqual([0, 1, 2, 3, 4].map((col) => show(results(0, col))), Array(5).fill("#CYCLE!"));
  assert.equal(show(results(1, 0)), "#CYCLE!");
  assert.equal(results(1, 2), 10);
});
test("a chain of 20,000 formulas works out quickly", () => {
  const start = performance.now();
  const long = sheet([[1], ...Array.from({ length: 19_999 }, (_, row) => [`=A${row + 1}+1`])]);
  assert.equal(calculate(long)(19_999, 0), 20_000);
  // The first row waits for the last one.
  assert.equal(calculate(sheet([...Array.from({ length: 5000 }, (_, row) => [`=A${row + 2}+1`]), [1]]))(0, 0), 5001);
  // Cells past the last row and column a spreadsheet can have are empty, so a huge range stops there.
  assert.equal(run("SUM(A2:ZZZ999999)", [], [7]), 7);
  assert.equal(run("COUNTA(B1:ZZZ999999)", [2, 3]), 2);
  assert.equal(run("COUNTIF(B1:B1000, \"<>x\")", ["x", "y"]), 999, "empty cells past the filled part still count");
  assert.equal(run("COUNTIF(B1:B1000, \">0\")", [1], [2]), 2);
  // SUMIF adds the cell in the same place as each match, even past the filled columns or rows.
  assert.equal(run("SUMIF(B1:C2,\">0\",C1:D2)", [1, 2], [-1, -1]), 2);
  assert.equal(run("SUMIF(B5:B6,\"<>x\",B1:B2)", [3], [4]), 7);
  assert.equal(run("SUMIF(B1:B999999,\">1\",C1:C999999)", [1, 10], [2, 20], [3, 30]), 50);
  assert.ok(performance.now() - start < 3000);
});
test("typed values keep their type, and editing gives the same cell back", () => {
  for (const [typed, cell, shown] of [["12", 12, "12"], ["-1,234.5", { v: -1234.5, n: "number" }, "-1,234.5"], ["12.5%", { v: 0.125, n: "percent" }, "12.5%"], ["$1,200", { v: 1200, n: "USD" }, "$1,200.00"], ["-£3", { v: -3, n: "GBP" }, "-£3.00"],
    ["007", "007", "007"], ["1234567890123456789", "1234567890123456789", "1234567890123456789"], ["+20 100 555", "+20 100 555", "+20 100 555"], ["true", true, "TRUE"], ["'=1+1", "=1+1", "=1+1"], ["'5", "5", "5"], ["=", "=", "="], ["2026-12-15", "2026-12-15", "2026-12-15"], ["1,2", "1,2", "1,2"], ["", null, ""], ["E£5", { v: 5, n: "EGP" }, "E£5.00"], ["-", "-", "-"], [".", ".", "."]]) {
    assert.deepEqual(typeCell(null, typed), cell, typed);
    assert.equal(formatValue(typeof cell === "object" && cell ? cell.v : cell, cell?.n), shown);
    assert.deepEqual(typeCell(cell, editText(cell)), cell, `editing ${typed}`);
  }
  assert.equal(formatValue(0.1 + 0.2), "0.3");
  assert.equal(formatValue(123456789012), "123456789012");
  assert.deepEqual(typeCell({ v: 1, n: "EUR", b: true }, "2"), { v: 2, n: "EUR", b: true }, "a new value keeps the look");
});

const shop = () => sheet([["Item", "Price", "Count", "Total"], ["Pears", 3, 10, "=B2*C2"], ["Apples", 2, 5, "=B3*C3"], ["Figs", 8, 1, "=B4*$C4"], ["Sum", null, "=SUM(C2:C4)", "=SUM(D2:D4)"]]);
const column = (source, col) => { const results = calculate(source); return source.rows.map((_, row) => show(results(row, col))); };
test("sorting moves rows whole and leaves headings and totals", () => {
  const source = shop(), area = dataRows(source, tableAround(source, 2, 1));
  assert.deepEqual(area, { top: 1, bottom: 3, left: 0, right: 3 });
  const sorted = sortRows(source, area, 1, false);
  assert.deepEqual(column(sorted, 0), ["Item", "Apples", "Pears", "Figs", "Sum"]);
  assert.deepEqual(column(sorted, 3), ["Total", 10, 30, 8, 48]);
  assert.deepEqual([sorted.rows[1][3].f, sorted.rows[2][3].f, sorted.rows[4][3].f], ["B2*C2", "B3*C3", "SUM(D2:D4)"]);
  assert.deepEqual(column(sortRows(source, area, 3, true), 0), ["Item", "Pears", "Apples", "Figs", "Sum"], "by a calculated column");
  const mixed = sheet([["b"], [null], [10], ["a"], [9], [true]]), order = (down) => column(sortRows(mixed, { top: 0, bottom: 5, left: 0, right: 0 }, 0, down), 0);
  assert.deepEqual(order(false), [9, 10, "a", "b", true]);
  assert.deepEqual(order(true), [true, "b", "a", 10, 9], "empty cells stay last");
});
test("adding and removing rows and columns keeps formulas on their cells", () => {
  const source = { ...shop(), charts: [{ id: "c", kind: "bar", title: "", range: "A1:B4" }], filters: [{ row: 0, col: 2, kind: "more", value: "1" }], widths: { 2: 200 } };
  const more = resizeSheet(source, "row", 2, 2);
  assert.deepEqual([more.rows[6][3].f, more.rows[4][3].f, more.charts[0].range], ["SUM(D2:D6)", "B5*C5", "A1:B6"]);
  assert.equal(show(calculate(more)(6, 3)), 48);
  const fewer = resizeSheet(source, "row", 1, -1);
  assert.deepEqual([fewer.rows[3][3].f, show(calculate(fewer)(3, 3)), fewer.charts[0].range], ["SUM(D2:D3)", 18, "A1:B3"]);
  const gone = resizeSheet(source, "col", 1, -1);
  assert.deepEqual([gone.rows[1][2].f, show(calculate(gone)(1, 2)), gone.filters[0].col, gone.widths], ["#REF!*B2", "#REF!", 1, { 1: 200 }]);
  assert.equal(resizeSheet(source, "row", 1, -3).rows[1][3].f, "SUM(#REF!)");
});
test("filling down moves references, except fixed ones", () => {
  const filled = fillArea(sheet([[2, "=A1*$A$1"], [3], [4]]), readArea("B1:B3"));
  assert.deepEqual([filled.rows[1][1].f, filled.rows[2][1].f, calculate(filled)(2, 1)], ["A2*$A$1", "A3*$A$1", 8]);
});
test("filters hide rows but not headings or totals", () => {
  const source = shop(), hidden = (...filters) => { const next = { ...source, filters }; return [...hiddenRows(next, calculate(next))]; };
  assert.deepEqual(hidden({ row: 0, col: 1, kind: "more", value: "2" }), [2]);
  assert.deepEqual(hidden({ row: 0, col: 0, kind: "contains", value: "P" }), [3]);
  assert.deepEqual(hidden({ row: 0, col: 3, kind: "less", value: "20" }, { row: 0, col: 0, kind: "is", value: "figs" }).sort(), [1, 2]);
  assert.deepEqual(hidden({ row: 0, col: 0, kind: "contains", value: "" }), []);
  assert.equal(calculate({ ...source, filters: [{ row: 0, col: 1, kind: "more", value: "2" }] })(4, 3), 48, "totals still count hidden rows");
});

test("CSV fields with quotes, separators, and line breaks come back the same", () => {
  assert.deepEqual(parseCsv('a,"b,1","say ""hi""","two\nlines"\r\n,,\n"",x'), [["a", "b,1", 'say "hi"', "two\nlines"], ["", "", ""], ["", "x"]]);
  assert.deepEqual(parseCsv("﻿a;b\n1,5;2"), [["a", "b"], ["1,5", "2"]]);
  assert.deepEqual(parseCsv("a\tb,c\td\n"), [["a", "b,c", "d"]]);
  assert.deepEqual(parseCsv("a,\nb,"), [["a", ""], ["b", ""]]);
  assert.deepEqual(parseCsv("a\r\n\r\nb"), [["a"], [""], ["b"]]);
  assert.deepEqual(parseCsv(""), []);
  // Cells copied from another spreadsheet are separated by tabs, even when commas outnumber them.
  assert.deepEqual(parseCsv("1,234\t5,678\nSmith, John\tNY", "\t"), [["1,234", "5,678"], ["Smith, John", "NY"]]);
  const source = sheet([["Name", "Note"], ['O"Neil, J', "two\nlines"], ["007", -5], ["'-dash", " pad "], [true, 0.5]]);
  assert.deepEqual(sheetFromCsv(toCsv(source)).sheet.rows, source.rows);
});
test("cells pasted from another spreadsheet keep their commas and add no empty row", () => {
  // Excel ends the last copied row with a line break. Google Sheets does not.
  assert.deepEqual(parsePasted("1,234\t5,678\r\nSmith, John\tNY\r\n"), [["1,234", "5,678"], ["Smith, John", "NY"]]);
  assert.deepEqual(parsePasted("Smith, John\r\nDoe, Jane\r\n"), [["Smith, John"], ["Doe, Jane"]]);
  assert.deepEqual(parsePasted("Smith, John\r\n"), [["Smith, John"]], "one copied cell stays one cell, so it can fill a selection");
  assert.deepEqual(parsePasted("Smith, John"), [["Smith, John"]]);
  assert.deepEqual(parsePasted('"two\nlines"\tx\r\n'), [["two\nlines", "x"]]);
  assert.deepEqual(parsePasted("a\n\n"), [["a"], [""]], "an empty cell copied under another still counts");
  assert.deepEqual(parsePasted("\r\n"), [[""]], "one empty copied cell clears where it lands");
});
test("formula-like text never runs, here or in another spreadsheet", () => {
  const { sheet: opened } = sheetFromCsv('=1+1,"=HYPERLINK(""http://x"")",+5,@a,-3\n');
  assert.deepEqual(opened.rows[0], ["=1+1", '=HYPERLINK("http://x")', "+5", "@a", -3]);
  assert.equal(calculate(opened)(0, 0), "=1+1");
  const csv = toCsv(opened);
  assert.equal(csv, `'=1+1,"'=HYPERLINK(""http://x"")",'+5,'@a,-3\r\n`);
  assert.deepEqual(sheetFromCsv(csv).sheet.rows, opened.rows);
  assert.equal(toCsv(sheet([["=1+1", "=1/0"]])), "2,#DIV/0!\r\n", "CSV carries values only");
});

test("1,000 rows: an edit and a sort keep totals and charts right after saving", () => {
  const csv = ["City,Visits", ...Array.from({ length: 1000 }, (_, i) => `City ${(i * 37) % 1000},${(i * 7919) % 5000}`)].join("\n");
  let { sheet: data } = sheetFromCsv(csv);
  data = setCells(data, [{ row: 0, col: 3, cell: { f: "SUM(B2:B1001)" } }, { row: 1, col: 3, cell: { f: "AVERAGE(B2:B1001)" } }]);
  data.charts = [{ id: "c", kind: "bar", title: "Visits", range: "A1:B11" }];
  const before = calculate(data)(0, 3), old = cellAt(data, 500, 1);
  data = setCells(data, [{ row: 500, col: 1, cell: 999_999 }]);
  data = readSheet(writeSheet(sortRows(data, { top: 1, bottom: 1000, left: 0, right: 1 }, 1, true)));
  const results = calculate(data);
  assert.equal(results(0, 3), before - old + 999_999);
  assert.equal(results(1, 3), (before - old + 999_999) / 1000);
  const chart = chartData(data, data.charts[0].range);
  assert.deepEqual([chart.labels.length, chart.series[0].name, chart.series[0].values[0]], [10, "Visits", 999_999]);
  assert.ok(chart.series[0].values.every((value, index, all) => !index || value <= all[index - 1]));
});
test("chart ranges find their own names and labels", () => {
  const source = sheet([["Year", "A", "B"], ["'2024", 1, null], ["'2025", 3, 4]]);
  const two = chartData(sheet([["Q1", 5], ["Q2", 6]]), "A1:B2");
  assert.deepEqual([two.labels, two.series.map(({ name, values }) => [name, values])], [["Q1", "Q2"], [["Column B", [5, 6]]]]);
  assert.deepEqual(chartData(source, "A1:C3").labels, ["2024", "2025"]);
  assert.deepEqual(chartData(source, "B1:C3").series.map(({ name, values }) => [name, values]), [["A", [1, 3]], ["B", [null, 4]]]);
  assert.deepEqual(chartData(source, "B2:B3").labels, ["1", "2"]);
  assert.equal(chartData(source, "#REF!"), undefined);
});
test("saved spreadsheets are checked", () => {
  assert.deepEqual(parseSheet({ rows: [[{ v: 1, n: "gold", b: "x" }, { f: 5 }, { v: { v: 1 } }, undefined, NaN, "ok"]], charts: [{ id: "a", range: "A1", kind: "cube" }, { id: "a", range: "B1" }, 7], filters: [{ row: -1, col: 0, kind: "is" }, null], widths: { 0: 5, 1: 90, x: 4 } }),
    { rows: [[1, null, null, null, null, "ok"]], widths: { 1: 90 }, charts: [{ id: "a", kind: "bar", title: "", range: "A1" }] });
  for (const bad of [null, {}, { rows: [1] }, { rows: Array(20_001).fill([]) }]) assert.throws(() => parseSheet(bad));
  assert.deepEqual(styleCells(sheet([[1]]), readArea("A1:B1"), { b: true }).rows, [[{ v: 1, b: true }, { b: true }]]);
});
