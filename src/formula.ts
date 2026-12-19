// Spreadsheet formulas: reading them, working them out, and moving their references.
// Formulas are parsed by this module and never run as code. No browser code, so Node checks use it directly.

export type Value = string | number | boolean | null;
export const errorCodes = ["#DIV/0!", "#REF!", "#NAME?", "#VALUE!", "#CYCLE!", "#ERROR!"] as const;
export type ErrorCode = (typeof errorCodes)[number];
/** A formula's result when it has none. It spreads to every formula that uses the cell. */
export class CellError { readonly code: ErrorCode; constructor(code: ErrorCode) { this.code = code; } }
export type Result = Value | CellError;

export type Ref = { row: number; col: number; fixedRow: boolean; fixedCol: boolean };
export const columnName = (col: number): string =>
  (col >= 26 ? columnName(Math.floor(col / 26) - 1) : "") + String.fromCharCode(65 + (col % 26));
export const cellName = (row: number, col: number) => `${columnName(col)}${row + 1}`;
const columnIndex = (name: string) => [...name.toUpperCase()].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
export function readRef(text: string): Ref | undefined {
  const match = /^(\$?)([a-z]{1,3})(\$?)([1-9]\d{0,5})$/i.exec(text);
  return match ? { fixedCol: !!match[1], col: columnIndex(match[2]), fixedRow: !!match[3], row: Number(match[4]) - 1 } : undefined;
}
export const writeRef = ({ row, col, fixedRow, fixedCol }: Ref) =>
  `${fixedCol ? "$" : ""}${columnName(col)}${fixedRow ? "$" : ""}${row + 1}`;

type Token = { kind: "number" | "text" | "ref" | "range" | "name" | "op" | "space" | "error"; text: string; from?: Ref; to?: Ref };
const pattern = /(\s+)|("(?:[^"]|"")*")|(\$?[a-z]{1,3}\$?[1-9]\d{0,5})(?::(\$?[a-z]{1,3}\$?[1-9]\d{0,5}))?(?![\w(.])|(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?)|([a-z_][\w.]*)|(#(?:DIV\/0!|REF!|NAME\?|VALUE!|CYCLE!|ERROR!))|(<>|<=|>=|[-+*/^&=<>(),;%])/iy;
/** Split a formula into parts, or undefined when something in it cannot be read. */
function tokenize(formula: string): Token[] | undefined {
  const tokens: Token[] = [];
  pattern.lastIndex = 0;
  while (pattern.lastIndex < formula.length) {
    const match = pattern.exec(formula);
    if (!match) return undefined;
    const [text, space, quoted, first, second, number, name, error] = match;
    if (space) tokens.push({ kind: "space", text });
    else if (quoted) tokens.push({ kind: "text", text });
    else if (first) tokens.push({ kind: second ? "range" : "ref", text, from: readRef(first), to: second ? readRef(second) : undefined });
    else if (number) tokens.push({ kind: "number", text });
    else if (name) tokens.push({ kind: "name", text });
    else if (error) tokens.push({ kind: "error", text });
    else tokens.push({ kind: "op", text });
  }
  return tokens;
}

/**
 * Rewrite the references in a formula. `change` gets both corners of a range, or the same
 * reference twice, and answers with new corners, or null when the cells no longer exist.
 */
export function mapRefs(formula: string, change: (from: Ref, to: Ref) => [Ref, Ref] | null) {
  return tokenize(formula)?.map(({ kind, text, from, to }) => {
    if (kind !== "ref" && kind !== "range") return text;
    const next = change(from!, to ?? from!);
    if (!next) return "#REF!";
    return kind === "range" ? `${writeRef(next[0])}:${writeRef(next[1])}` : writeRef(next[0]);
  }).join("") ?? formula;
}

export type Area = { top: number; left: number; bottom: number; right: number };
export const areaOf = (a: { row: number; col: number }, b: { row: number; col: number }): Area => ({
  top: Math.min(a.row, b.row), bottom: Math.max(a.row, b.row), left: Math.min(a.col, b.col), right: Math.max(a.col, b.col),
});
type Node =
  | { kind: "value"; value: Result }
  | { kind: "area"; area: Area }
  | { kind: "minus"; of: Node } | { kind: "plus"; of: Node } | { kind: "percent"; of: Node }
  | { kind: "binary"; op: string; a: Node; b: Node }
  | { kind: "call"; name: string; args: Node[] };
export type Formula = { root: Node; areas: Area[] };

const levels = [["=", "<>", "<", ">", "<=", ">="], ["&"], ["+", "-"], ["*", "/"], ["^"]];
const DEPTH = 60;
/** Read a formula without its equals sign. Anything unreadable becomes an error value. */
export function parseFormula(source: string): Formula {
  const tokens = tokenize(source)?.filter(({ kind }) => kind !== "space"), areas: Area[] = [];
  let at = 0, depth = 0;
  const wrong = (): never => { throw new CellError("#ERROR!"); };
  const isOp = (...ops: string[]) => tokens![at]?.kind === "op" && ops.includes(tokens![at].text);
  function binary(level: number): Node {
    if (level === levels.length) return unary();
    let a = binary(level + 1), length = 0;
    while (isOp(...levels[level])) {
      // A very long sum is a deep tree, so it has a limit too.
      if (++length > 1000) wrong();
      a = { kind: "binary", op: tokens![at++].text, a, b: binary(level + 1) };
    }
    return a;
  }
  function unary(): Node {
    // Like other spreadsheets, the minus of -2^2 belongs to the 2.
    if (++depth > DEPTH) wrong();
    let node: Node;
    if (isOp("-", "+")) { const kind = tokens![at++].text === "-" ? "minus" : "plus"; node = { kind, of: unary() }; }
    else node = primary();
    while (isOp("%")) { at++; node = { kind: "percent", of: node }; }
    depth--;
    return node;
  }
  function primary(): Node {
    const token = tokens![at++];
    if (!token) return wrong();
    if (token.kind === "number") return { kind: "value", value: Number(token.text) };
    if (token.kind === "text") return { kind: "value", value: token.text.slice(1, -1).replaceAll('""', '"') };
    if (token.kind === "error") return { kind: "value", value: new CellError(token.text.toUpperCase() as ErrorCode) };
    if (token.kind === "ref" || token.kind === "range") {
      const area = areaOf(token.from!, token.to ?? token.from!);
      areas.push(area);
      return { kind: "area", area };
    }
    if (token.kind === "name") {
      const name = token.text.toUpperCase();
      if (!isOp("(")) return { kind: "value", value: name === "TRUE" ? true : name === "FALSE" ? false : new CellError("#NAME?") };
      at++;
      const args: Node[] = [];
      while (!isOp(")")) {
        args.push(binary(0));
        if (isOp(",", ";")) { at++; if (isOp(")")) wrong(); } else if (!isOp(")")) wrong();
      }
      at++;
      return { kind: "call", name, args };
    }
    if (token.text !== "(") return wrong();
    const node = binary(0);
    if (!isOp(")")) wrong();
    at++;
    return node;
  }
  try {
    if (!tokens?.length) return wrong();
    const root = binary(0);
    if (at < tokens.length) wrong();
    return { root, areas };
  } catch (error) {
    if (!(error instanceof CellError)) throw error;
    return { root: { kind: "value", value: error }, areas: [] };
  }
}

const fail = (code: ErrorCode): never => { throw new CellError(code); };
const tidy = (value: number) => Number.isFinite(value) ? value : fail("#VALUE!");
function numberOf(value: Value): number {
  if (typeof value === "number") return value;
  if (value === null) return 0;
  if (typeof value === "boolean") return Number(value);
  const number = value.trim() ? Number(value.replaceAll(",", "")) : NaN;
  return Number.isFinite(number) ? number : fail("#VALUE!");
}
const textOf = (value: Value) => value === null ? "" : typeof value === "boolean" ? String(value).toUpperCase() : String(value);
const truth = (value: Value) => typeof value === "string"
  ? /^true$/i.test(value) ? true : /^false$/i.test(value) ? false : fail("#VALUE!") : !!value;
const rank = (value: Value) => typeof value === "number" ? 0 : typeof value === "string" ? 1 : typeof value === "boolean" ? 2 : 3;
const words = new Intl.Collator("en", { sensitivity: "base", numeric: true });
/** Numbers come before words, and empty cells last. */
export function compareValues(a: Value, b: Value) {
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  return typeof a === "string" ? words.compare(a, b as string) : Number(a) - Number(b);
}
function holds(op: string, a: Value, b: Value) {
  const empty = (other: Value) => typeof other === "string" ? "" : typeof other === "boolean" ? false : 0;
  if (a === null && b !== null) a = empty(b);
  if (b === null && a !== null) b = empty(a);
  // Unlike sorting, equality never treats "2" and "02" as the same word.
  const same = typeof a === "string" && typeof b === "string" ? a.toLowerCase() === b.toLowerCase() : a === b;
  if (op === "=") return same;
  if (op === "<>") return !same;
  const order = same ? 0 : compareValues(a, b);
  return op === "<" ? order < 0 : op === ">" ? order > 0 : op === "<=" ? order <= 0 : order >= 0;
}
/** A condition such as ">10", "<>done", or "apples", as COUNTIF and SUMIF take it. */
function condition(wanted: Value): (value: Value) => boolean {
  const [, op, rest] = /^(<>|<=|>=|=|<|>)?(.*)$/s.exec(textOf(wanted))!;
  const number = rest.trim() ? Number(rest) : NaN, target: Value = Number.isFinite(number) ? number : rest;
  return (value) => op === "<>" ? !holds("=", value, target)
    : value !== null && rank(value) === rank(target) && holds(op ?? "=", value, target);
}

export type Read = (row: number, col: number) => Result;
/** The values in an area, and how many of its cells are past the filled part, which are all empty. */
type Values = { value: Value; loose: boolean }[] & { skipped?: number };
type Arg = {
  one: () => Value;
  all: () => Values;
  /** The value in a place counted from the top left. Places past the filled part are empty and are not read. */
  at: (row: number, col: number) => Value;
  /** The rows and columns covered, and how many of each the filled part has from the top left onward. */
  shape: () => { rows: number; cols: number; filled: { rows: number; cols: number } };
};
const everything = (args: Arg[]) => args.flatMap((arg) => arg.all());
const numbers = (args: Arg[]) => everything(args).flatMap(({ value, loose }) =>
  // Words and empty cells inside a range are skipped. Words typed into the formula are a mistake.
  loose ? typeof value === "number" ? [value] : [] : [numberOf(value)]);
const expect = (args: Arg[], least: number, most = least) => { if (args.length < least || args.length > most) fail("#ERROR!"); };
const roundTo = (value: number, digits: number) => {
  const places = Math.trunc(digits), shifted = Number(`${Math.abs(value)}e${places}`);
  return Number.isNaN(shifted) ? value : Math.sign(value) * Number(`${Math.round(shifted)}e${-places}`);
};
const functions: Record<string, (args: Arg[]) => Value> = {
  SUM: (args) => numbers(args).reduce((sum, value) => sum + value, 0),
  PRODUCT: (args) => numbers(args).reduce((sum, value) => sum * value, 1),
  AVERAGE: (args) => { const all = numbers(args); return all.length ? all.reduce((sum, value) => sum + value, 0) / all.length : fail("#DIV/0!"); },
  COUNT: (args) => everything(args).filter(({ value }) => typeof value === "number").length,
  COUNTA: (args) => everything(args).filter(({ value }) => value !== null).length,
  // The least or most of no numbers is 0, as elsewhere.
  MIN: (args) => { const all = numbers(args); return all.length ? all.reduce((a, b) => Math.min(a, b)) : 0; },
  MAX: (args) => { const all = numbers(args); return all.length ? all.reduce((a, b) => Math.max(a, b)) : 0; },
  MEDIAN: (args) => {
    const all = numbers(args).sort((a, b) => a - b), half = all.length >> 1;
    return all.length ? all.length % 2 ? all[half] : (all[half - 1] + all[half]) / 2 : fail("#VALUE!");
  },
  COUNTIF: (args) => {
    expect(args, 2);
    const test = condition(args[1].one()), values = args[0].all();
    // Empty cells past the filled part count too when the condition takes them, as "<>done" does.
    return values.filter(({ value }) => test(value)).length + (values.skipped && test(null) ? values.skipped : 0);
  },
  SUMIF: (args) => {
    expect(args, 2, 3);
    const [range, wanted] = args, adding = args[2] ?? range, test = condition(wanted.one());
    // As in other spreadsheets, each match adds the cell in the same place counted from the top left of the
    // range to add, which takes the shape of the first range. Only the filled part can hold numbers to add.
    const { rows, cols } = range.shape(), { filled } = adding.shape();
    let sum = 0;
    for (let row = 0; row < Math.min(rows, filled.rows); row++) for (let col = 0; col < Math.min(cols, filled.cols); col++) {
      if (!test(range.at(row, col))) continue;
      const value = adding.at(row, col);
      if (typeof value === "number") sum += value;
    }
    return sum;
  },
  ABS: (args) => { expect(args, 1); return Math.abs(numberOf(args[0].one())); },
  ROUND: (args) => { expect(args, 1, 2); return roundTo(numberOf(args[0].one()), args[1] ? numberOf(args[1].one()) : 0); },
  IF: (args) => { expect(args, 2, 3); return truth(args[0].one()) ? args[1].one() : args[2] ? args[2].one() : false; },
  IFERROR: (args) => {
    expect(args, 2);
    try { return args[0].one(); } catch (error) { if (error instanceof CellError) return args[1].one(); throw error; }
  },
  AND: (args) => everything(args).filter(({ value }) => value !== null).every(({ value }) => truth(value)),
  OR: (args) => everything(args).filter(({ value }) => value !== null).some(({ value }) => truth(value)),
  NOT: (args) => { expect(args, 1); return !truth(args[0].one()); },
  CONCAT: (args) => everything(args).map(({ value }) => textOf(value)).join(""),
  LEN: (args) => { expect(args, 1); return textOf(args[0].one()).length; },
};
export const functionNames = Object.keys(functions);

/**
 * Work out a parsed formula, reading other cells through `read`. Cells past `size` are empty, so ranges
 * stop there: a range such as A1:ZZZ999999 would otherwise take minutes to read.
 */
export function evaluate(formula: Formula, read: Read, size = { rows: Infinity, cols: Infinity }): Result {
  const cell = (row: number, col: number) => { const value = read(row, col); if (value instanceof CellError) throw value; return value; };
  function one(node: Node): Value {
    if (node.kind === "value") { if (node.value instanceof CellError) throw node.value; return node.value; }
    if (node.kind === "area") {
      const { top, left, bottom, right } = node.area;
      return top === bottom && left === right ? cell(top, left) : fail("#VALUE!");
    }
    if (node.kind === "minus") return -numberOf(one(node.of));
    if (node.kind === "plus") return numberOf(one(node.of));
    if (node.kind === "percent") return numberOf(one(node.of)) / 100;
    if (node.kind === "call") {
      const run = Object.hasOwn(functions, node.name) ? functions[node.name] : undefined;
      if (!run) return fail("#NAME?");
      if (!node.args.length) return fail("#ERROR!");
      return run(node.args.map(argument));
    }
    const a = one(node.a), b = one(node.b);
    if (node.op === "&") return textOf(a) + textOf(b);
    if (levels[0].includes(node.op)) return holds(node.op, a, b);
    const x = numberOf(a), y = numberOf(b);
    if (node.op === "/" && y === 0) return fail("#DIV/0!");
    return tidy(node.op === "+" ? x + y : node.op === "-" ? x - y : node.op === "*" ? x * y : node.op === "/" ? x / y : x ** y);
  }
  function all(node: Node): Values {
    if (node.kind !== "area") return [{ value: one(node), loose: false }];
    const { top, left } = node.area, bottom = Math.min(node.area.bottom, size.rows - 1), right = Math.min(node.area.right, size.cols - 1), values: Values = [];
    for (let row = top; row <= bottom; row++) for (let col = left; col <= right; col++) values.push({ value: cell(row, col), loose: true });
    values.skipped = (node.area.bottom - top + 1) * (node.area.right - left + 1) - values.length;
    return values;
  }
  function argument(node: Node): Arg {
    if (node.kind !== "area")
      return { one: () => one(node), all: () => all(node), at: (row, col) => row || col ? null : one(node), shape: () => ({ rows: 1, cols: 1, filled: { rows: 1, cols: 1 } }) };
    const { top, left, bottom, right } = node.area;
    return {
      one: () => one(node), all: () => all(node),
      at: (row, col) => top + row < size.rows && left + col < size.cols ? cell(top + row, left + col) : null,
      shape: () => ({ rows: bottom - top + 1, cols: right - left + 1, filled: { rows: Math.max(0, size.rows - top), cols: Math.max(0, size.cols - left) } }),
    };
  }
  try {
    const value = one(formula.root);
    return value === null ? 0 : typeof value === "number" ? tidy(value) : value;
  } catch (error) {
    if (error instanceof CellError) return error;
    throw error;
  }
}
