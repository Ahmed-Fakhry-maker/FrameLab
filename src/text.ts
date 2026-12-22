// Text features Fabric does not have: lists with hanging indents, notes and sections with a colored
// area around their words, and styling only the selected words.
// Lists keep their markers out of the text itself, so editing, resizing, and exporting all agree.
import { FabricObject, Textbox } from "fabric";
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
      const letters = text.list === "bullet" ? ["•"] : [...`${number}.`];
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
