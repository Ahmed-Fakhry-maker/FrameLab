// Text features Fabric does not have: lists with hanging indents, notes and sections with a colored
// area around their words, and styling only the selected words.
// Lists keep their markers out of the text itself, so editing, resizing, and exporting all agree.
import { cache, FabricObject, Textbox, util } from "fabric";
import { bidiRuns } from "./bidi.ts";
import { PADDING } from "./board.ts";
import { panelControls } from "./panelControls.ts";
import type { ListKind, Panel } from "./schema.ts";

type Style = Record<string, unknown> & { fontSize: number };
/** Where one list marker is drawn, measured from the layer's center. */
export type Marker = { row: number; y: number; glyphs: { text: string; x: number }[]; end: number; style: Style };
/** Fabric internals that lay text out and draw it. */
type Laid = Textbox & {
  list?: ListKind; listStart?: number; panel?: Panel;
  __charBounds: unknown[][]; _styleMap: Record<number, { line: number; offset: number }>; _textLines: string[][];
  _unwrappedTextLines?: string[][];
  _renderChar(method: "fillText" | "strokeText", context: CanvasRenderingContext2D, row: number, column: number, text: string, left: number, top: number): void;
  offsets: Record<"underline" | "overline" | "linethrough", number>;
  _fontSizeFraction: number; dynamicMinWidth: number; _forceClearCache: boolean;
  _getLineLeftOffset(row: number): number;
  _getTopOffset(): number;
  _getGraphemeBox(text: string, row: number, column: number, previous?: string, skipLeft?: boolean): { kernedWidth: number };
  _setTextStyles(context: CanvasRenderingContext2D, style: object): void;
  _createTextCharSpan(text: string, style: object, left: number, top: number, box: object): string;
  getCompleteStyleDeclaration(row: number, column: number): Style;
  getHeightOfLine(row: number): number;
};
const laid = (text: Textbox) => text as unknown as Laid;

// Fabric measures and draws text letter by letter, which breaks Arabic: its letters join, and change
// their shape with their neighbors. Right-to-left layers are measured and drawn in whole runs instead.

/** Letters of right-to-left text that are drawn together, measured from the layer's center. */
export type RtlRun = { row: number; /** The paragraph it is in. */ line: number; from: number; to: number; text: string; rtl: boolean; x: number; end: number; y: number; style: Style };
const isRtl = (text: Laid) => text.direction === "rtl" && !text.path;
const lookOf = (style: Style) => ["fontFamily", "fontSize", "fontWeight", "fontStyle", "fill", "underline", "overline", "linethrough", "deltaY", "stroke", "textBackgroundColor"].map((key) => style[key]).join("|");
let ruler: CanvasRenderingContext2D | undefined;
/** How wide joined letters are in one style. */
function measure(text: Laid, letters: string, style: Style) {
  const known = cache.getFontCache(style as never) as Map<string, number>, key = `run ${letters}`;
  let width = known.get(key);
  if (width === undefined) {
    ruler ??= util.createCanvasElement().getContext("2d")!;
    ruler.save();
    text._setTextStyles(ruler, { ...style, fontSize: 400 });
    width = ruler.measureText(letters).width;
    ruler.restore();
    known.set(key, width);
  }
  return width * style.fontSize / 400;
}
/** The runs of one line in reading order, placed from its left edge, and how wide it is. */
function rowRuns(text: Laid, row: number) {
  const letters = text._textLines[row], styles = letters.map((_, column) => text.getCompleteStyleDeclaration(row, column)), looks = styles.map(lookOf);
  const line = text._styleMap?.[row]?.line ?? row;
  const runs = bidiRuns(letters, (index) => looks[index] !== looks[index - 1], text._unwrappedTextLines?.[line]?.join("")).map((run) => {
    const words = letters.slice(run.from, run.to).join(""), style = styles[run.from];
    return { ...run, line, text: words, style, width: measure(text, words, style), x: 0 };
  });
  let width = 0;
  for (const run of [...runs].sort((a, b) => a.at - b.at)) { run.x = width; width += run.width; }
  return { runs, width };
}
/** Everything a right-to-left layer draws, line by line in reading order. */
export function rtlRuns(source: Textbox): RtlRun[] {
  const text = laid(source), found: RtlRun[] = [];
  let top = text._getTopOffset();
  text._textLines.forEach((_, row) => {
    const { runs, width } = rowRuns(text, row), left = text.width / 2 + text._getLineLeftOffset(row) - width, height = text.getHeightOfLine(row);
    const y = top + (height / text.lineHeight) * (1 - text._fontSizeFraction);
    for (const { line, from, to, text: words, rtl, x, width: wide, style } of runs) found.push({ row, line, from, to, text: words, rtl, x: left + x, end: left + x + wide, y: y + Number(style.deltaY ?? 0), style });
    top += height;
  });
  return found;
}
/** About where each letter of a run is, for links and the cursor. */
export function rtlLetters(source: Textbox, run: Pick<RtlRun, "from" | "to" | "row" | "x" | "end" | "rtl" | "style">) {
  const text = laid(source), letters = text._textLines[run.row].slice(run.from, run.to), widths = letters.map((letter) => measure(text, letter, run.style));
  const scale = (run.end - run.x) / (widths.reduce((sum, width) => sum + width, 0) || 1);
  let at = 0;
  return letters.map((letter, index) => {
    const start = at * scale, end = (at += widths[index]) * scale;
    return { text: letter, left: run.rtl ? run.end - end : run.x + start, right: run.rtl ? run.end - start : run.x + end };
  });
}
const paragraphs = (text: Textbox) => text.text.split("\n");
/** The number of the first item, for a list that goes on from an earlier page. */
const firstNumber = (text: Laid) => text.listStart ?? 1;

/** The room kept for markers beside every line. */
export function listIndent(text: Textbox) {
  const { list } = laid(text);
  if (!list) return 0;
  return text.fontSize * (list === "bullet" ? 1.15 : 0.65 + 0.65 * String(paragraphs(text).length + firstNumber(laid(text)) - 1).length);
}
const padding = (text: Laid) => text.panel ? PADDING[text.panel.kind] : 0;
/** The width that words cannot use. */
const reservedWidth = (text: Laid) => listIndent(text) + padding(text) * 2;
/** The marker of every list item. Empty lines have none, except while someone is typing there. */
export function listMarkers(source: Textbox): Marker[] {
  const text = laid(source), indent = listIndent(source);
  if (!indent) return [];
  const items = paragraphs(source), markers: Marker[] = [];
  let top = text._getTopOffset(), number = firstNumber(text) - 1;
  text._textLines.forEach((_, row) => {
    const height = text.getHeightOfLine(row), { line, offset } = text._styleMap[row];
    if (!offset && text._styleMap[row - 1]?.line !== line && (items[line]?.trim() || text.isEditing)) {
      number++;
      const style = { ...text.getCompleteStyleDeclaration(row, 0), underline: false, overline: false, linethrough: false };
      const letters = text.list === "bullet" ? ["•"] : text.direction === "rtl" ? [".", ...`${number}`] : [...`${number}.`];
      const widths = letters.map((letter) => text._getGraphemeBox(letter, row, 0, undefined, true).kernedWidth);
      const total = widths.reduce((sum, width) => sum + width, 0), edge = text._getLineLeftOffset(row);
      let x = text.direction === "rtl" ? text.width / 2 + edge + indent - total : -text.width / 2 + edge - indent;
      const glyphs = letters.map((letter, index) => { const at = { text: letter, x }; x += widths[index]; return at; });
      markers.push({ row, glyphs, end: x, style, y: top + (height / text.lineHeight) * (1 - text._fontSizeFraction) });
    }
    top += height;
  });
  return markers;
}

type Method = (this: Laid, ...values: never[]) => unknown;
const base = Textbox.prototype as unknown as Record<string, Method>;
/** Replace one Fabric method, keeping the original for text that is not a list. */
function extend<T extends Method>(name: string, wrap: (original: T) => T) {
  base[name] = wrap(base[name] as T);
}
/** Run Fabric's own layout as if the marker column and padding were not part of the layer. */
function inset<T>(text: Laid, run: () => T): T {
  const { width } = text;
  text.width = width - reservedWidth(text);
  try { return run(); } finally { text.width = width; }
}
extend<(this: Laid, line: number, width: number, data: object, reserved?: number) => string[][]>("_wrapLine", (original) =>
  function (line, width, data, reserved = 0) {
    if (!reservedWidth(this)) return original.call(this, line, width, data, reserved);
    // Fabric would count the reserved space twice after the first line, letting long lines run over.
    const least = this.dynamicMinWidth;
    this.dynamicMinWidth = 0;
    const lines = original.call(this, line, width, data, reserved + reservedWidth(this));
    this.dynamicMinWidth = Math.max(least, this.dynamicMinWidth);
    return lines;
  });
extend<(this: Laid, word: string[], line: number, offset?: number) => number>("_measureWord", (original) => function (word, line, offset = 0) {
  if (!isRtl(this)) return original.call(this, word, line, offset);
  let width = 0, from = 0;
  const styles = word.map((_, index) => this.getCompleteStyleDeclaration(line, offset + index)), looks = styles.map(lookOf);
  for (let index = 1; index <= word.length; index++)
    if (index === word.length || looks[index] !== looks[from]) { width += measure(this, word.slice(from, index).join(""), styles[from]); from = index; }
  return width;
});
extend<(this: Laid, row: number) => { width: number; numOfSpaces: number }>("_measureLine", (original) => function (row) {
  if (!isRtl(this)) return original.call(this, row);
  const { runs, width } = rowRuns(this, row), bounds: Laid["__charBounds"][number] = [];
  let left = 0;
  // Counted from where the line starts, which is what the cursor needs.
  for (const run of runs) for (const letter of rtlLetters(this, { ...run, row, end: run.x + run.width })) {
    const wide = letter.right - letter.left;
    bounds.push({ left, width: wide, kernedWidth: wide, height: run.style.fontSize, deltaY: 0 });
    left += wide;
  }
  this.__charBounds[row] = [...bounds, { left, width: 0, kernedWidth: 0, height: this.fontSize, deltaY: 0 }];
  return { width, numOfSpaces: 0 };
});
extend<(this: Laid, method: "fillText" | "strokeText", context: CanvasRenderingContext2D, line: string[], left: number, top: number, row: number) => void>("_renderChars", (original) =>
  function (method, context, line, left, top, row) {
    if (!isRtl(this)) return original.call(this, method, context, line, left, top, row);
    const { runs, width } = rowRuns(this, row), y = top - (this.getHeightOfLine(row) / this.lineHeight) * this._fontSizeFraction;
    context.save();
    context.textAlign = "left";
    for (const run of runs) {
      context.direction = run.rtl ? "rtl" : "ltr";
      this._renderChar(method, context, row, run.from, run.text, left - width + run.x, y);
    }
    context.restore();
  });
extend<(this: Laid, context: CanvasRenderingContext2D, type: "underline" | "overline" | "linethrough") => void>("_renderTextDecoration", (original) => function (context, type) {
  if (!isRtl(this)) return original.call(this, context, type);
  for (const { x, end, y, style } of rtlRuns(this)) {
    if (!style[type] || typeof style.fill !== "string") continue;
    const thickness = (this.fontSize * Number(style.textDecorationThickness ?? 66.667)) / 1000;
    context.fillStyle = (style.textDecorationColor as string) || style.fill;
    context.fillRect(x, y + this.offsets[type] * style.fontSize - (type === "linethrough" ? 0.5 : type === "overline" ? 1 : 0) * thickness, end - x, thickness);
  }
});
extend<(this: Laid, spans: string[], row: number, left: number, top: number) => void>("_setSVGTextLineText", (original) => function (spans, row, left, top) {
  if (!isRtl(this)) return original.call(this, spans, row, left, top);
  // Right-to-left text measures from its right edge. Marks around words in another direction keep them in order.
  for (const run of rtlRuns(this).filter((item) => item.row === row)) {
    const own = (this as unknown as { _getStyleDeclaration(row: number, column: number): object })._getStyleDeclaration(row, run.from);
    spans.push(this._createTextCharSpan(run.rtl ? run.text : `\u200e${run.text}\u200e`, own, run.end, top + (this.getHeightOfLine(row) * (1 - this._fontSizeFraction)) / this.lineHeight, {}));
  }
});
extend<(this: Laid, row: number) => number>("_getLineLeftOffset", (original) => function (row) {
  if (!reservedWidth(this)) return original.call(this, row);
  return inset(this, () => original.call(this, row)) + (listIndent(this) + padding(this)) * (this.direction === "rtl" ? -1 : 1);
});
extend<(this: Laid) => void>("enlargeSpaces", (original) => function () {
  if (!reservedWidth(this)) original.call(this);
  else inset(this, () => original.call(this));
});
extend<(this: Laid, context: CanvasRenderingContext2D) => void>("_renderText", (original) => function (context) {
  original.call(this, context);
  for (const { glyphs, y, style } of listMarkers(this)) {
    if (typeof style.fill !== "string" || !style.fill) continue;
    context.save();
    this._setTextStyles(context, style);
    context.direction = "ltr";
    context.textAlign = "left";
    context.fillStyle = style.fill;
    for (const { text, x } of glyphs) context.fillText(text, x, y);
    context.restore();
  }
});
extend<(this: Laid) => { textSpans: string[]; textBgRects: string[] }>("_getSVGTextAndBg", (original) => function (...values) {
  const result = original.call(this, ...values);
  for (const { glyphs, row, y, end, style } of listMarkers(this))
    for (const [index, { text, x: left }] of glyphs.entries()) {
      // Right-to-left text measures from its right edge.
      const x = this.direction === "rtl" ? glyphs[index + 1]?.x ?? end : left;
      const own = (this as unknown as { _getStyleDeclaration(row: number, column: number): object })._getStyleDeclaration(row, 0);
      result.textSpans.push(this._createTextCharSpan(text, { ...own, fill: style.fill, underline: false }, x, y, {}));
    }
  return result;
});
extend<(this: Laid) => void>("initDimensions", (original) => function () {
  original.call(this);
  if (!this.panel || !this.initialized) return;
  this.height = Math.max(this.panel.height, this.height + padding(this) * 2);
  if (this.controls.br !== panelControls.br) this.controls = { ...this.controls, ...panelControls };
});
extend<(this: Laid) => number>("_getTopOffset", (original) => function () {
  if (!this.panel) return original.call(this);
  // A note's words sit in the middle. A section's name sits at the top.
  return this.panel.kind === "note" ? -this.calcTextHeight() / 2 : -this.height / 2 + padding(this);
});
extend<(this: Laid) => { textTop: number }>("_getSVGLeftTopOffsets", (original) => function () {
  return { ...original.call(this), textTop: this._getTopOffset() };
});
const lists = Textbox as unknown as { textLayoutProperties: string[]; cacheProperties: string[] };
lists.textLayoutProperties = [...lists.textLayoutProperties, "list", "listStart", "panel"];
lists.cacheProperties = [...lists.cacheProperties, "list", "listStart", "panel"];

/** One line as it is drawn, measured from the top left of an unscaled layer. */
export type Row = {
  /** The paragraph it belongs to, and where in it the line starts. */ line: number; offset: number;
  top: number; /** Without the space under it. */ height: number; /** Where every letter starts and ends. */ letters: { left: number; right: number }[];
};
export function textRows(source: Textbox): Row[] {
  const text = laid(source);
  let top = 0;
  if (isRtl(text)) {
    const runs = rtlRuns(source);
    return text._textLines.map((_, row) => {
      const full = text.getHeightOfLine(row), letters = runs.filter((run) => run.row === row).flatMap((run) => rtlLetters(source, run)).map(({ left, right }) => ({ left: left + text.width / 2, right: right + text.width / 2 }));
      top += full;
      return { ...text._styleMap[row], top: top - full, height: full / text.lineHeight, letters };
    });
  }
  return text._textLines.map((letters, row) => {
    const full = text.getHeightOfLine(row), left = text._getLineLeftOffset(row), bounds = text.__charBounds[row] as { left: number; width: number }[];
    const result = { ...text._styleMap[row], top, height: full / text.lineHeight, letters: letters.map((_, index) => ({ left: left + bounds[index].left, right: left + bounds[index].left + bounds[index].width })) };
    top += full;
    return result;
  });
}

/** Turn a list on or off, replacing markers that were typed by hand. */
export function setList(text: Textbox, list: ListKind | undefined) {
  if (list) {
    const typed = /^\s*(?:[•●▪◦‣·*–-]|\d{1,2}[.)])\s+/;
    let end = text.text.length;
    for (const item of paragraphs(text).reverse()) {
      const start = end - item.length, marker = typed.exec(item)?.[0];
      if (marker) {
        const from = text.graphemeSplit(text.text.slice(0, start)).length;
        text.removeChars(from, from + marker.length);
      }
      end = start - 1;
    }
    if (text.isEditing && text.hiddenTextarea) {
      text.hiddenTextarea.value = text.text;
      text.selectionStart = text.selectionEnd = Math.min(text.selectionEnd, text.graphemeSplit(text.text).length);
    }
  }
  text.set({ list, listStart: undefined });
}

/** Properties that can differ from word to word. */
const wordStyles = ["fill", "fontFamily", "fontSize", "fontStyle", "fontWeight", "underline"];
const chosenWords = (object: FabricObject): object is Textbox =>
  object instanceof Textbox && object.isEditing && object.selectionStart !== object.selectionEnd;

/** Style the selected words when there are some, and otherwise the whole layer. Returns whether it was only words. */
export function styleLayer(object: FabricObject, values: Record<string, unknown>) {
  const words = chosenWords(object) && Object.keys(values).every((key) => wordStyles.includes(key));
  if (words) {
    object.setSelectionStyles(values);
    object.initDimensions();
  } else {
    // A new look for the whole layer includes words that were styled on their own.
    if (object instanceof Textbox)
      for (const key of wordStyles) if (key in values) object.removeStyle(key as "fill");
    object.set(values);
  }
  object.set("dirty", true);
  return words;
}
/** A style of the selected words, or of the whole layer. Mixed words give the layer's own value. */
export function styleOf<K extends "fill" | "fontFamily" | "fontSize" | "fontStyle" | "fontWeight" | "underline">(text: Textbox, key: K): Textbox[K] {
  if (!chosenWords(text)) return text[key];
  const values = text.getSelectionStyles(text.selectionStart, text.selectionEnd, true).map((style) => (style as Textbox)[key]);
  return values.every((value) => value === values[0]) ? values[0] : text[key];
}
export const isBold = (weight: unknown) => weight === "bold" || Number(weight) >= 600;
