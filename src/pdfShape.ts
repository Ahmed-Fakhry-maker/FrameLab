// Writes joined letters, such as Arabic, as real text in a PDF. The letters' shapes come from the font's
// own rules, as in the browser. Loaded with the PDF writer.
import type { PDFFont } from "pdf-lib";
import { inArabicFile } from "./arabicFonts.ts";

type Glyph = { id: number | string; codePoints: number[]; advanceWidth: number; path?: { commands: PathStep[] } };
export type PathStep = { command: "moveTo" | "lineTo" | "quadraticCurveTo" | "bezierCurveTo" | "closePath"; args: number[] };
type Position = { xAdvance: number; xOffset: number; yOffset: number };
/** The parts of the PDF library that turn letters into glyphs. */
type Embedder = {
  font: { /** Its cache of glyphs. */ _glyphs: object; unitsPerEm: number; layout(text: string, features?: object, script?: string, language?: string, direction?: "ltr" | "rtl"): { glyphs: Glyph[]; positions: Position[] }; glyphForCodePoint(code: number): Glyph };
  subset: { glyphs: (number | string)[] };
  glyphs: Glyph[]; glyphIdMap: Map<number | string, number>; glyphCache: { invalidate(): void };
};
/** A code of a font to show, moved `shift` thousandths of its size to the right first. */
export type Shown = { code: string; shift: number };
/** A vowel sign over or under a letter, as an outline at a place in thousandths of the size. */
export type Sign = { steps: PathStep[]; x: number; y: number; unit: number };
export type Part = { arabic: boolean; text: string };

const mirrored: Record<string, string> = { "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", "«": "»", "»": "«" };
/** Cut a run where its letters come from the font's other file. Spaces between Arabic words stay with them. */
export function partsOf(text: string, rtl: boolean): Part[] {
  const parts: Part[] = [];
  for (const letter of text) {
    const arabic = inArabicFile(letter) || (rtl && letter === " "), last = parts.at(-1);
    if (last?.arabic === arabic) last.text += letter; else parts.push({ arabic, text: letter });
  }
  // A space at the end of an Arabic run is the first thing drawn. Some programs lose it there, so it is written after the words.
  const last = parts.at(-1), end = rtl && last?.arabic ? /(?<=\S) +$/.exec(last.text)?.[0] : undefined;
  if (last && end) { last.text = last.text.slice(0, -end.length); parts.push({ arabic: true, text: end }); }
  return parts;
}

/**
 * The PDF library keeps only the letters a file uses, in a table that can only point at even places.
 * Fonts whose letters have odd lengths, such as Amiri, came out blank. Fill those up by one byte.
 */
export function evenGlyphs(pdfFont: PDFFont) {
  const { subset } = (pdfFont as unknown as { embedder: { subset?: { glyf: Uint8Array[]; offset: number; _addGlyph?(id: number): number } } }).embedder;
  if (!subset?._addGlyph) return;
  const add = subset._addGlyph.bind(subset);
  subset._addGlyph = (id) => {
    const at = add(id), data = subset.glyf[at];
    if (data.length % 2) {
      // The library writes its own kind of byte list, which this one is made from.
      const even = data.subarray(0, data.length), padded = new (even.constructor as typeof Uint8Array)(data.length + 1);
      padded.fill(0);
      padded.set(even);
      subset.glyf[at] = padded;
      subset.offset++;
    }
    return at;
  };
}

const codes = new WeakMap<object, Map<string, string>>();
/** The code of a glyph that stands for exactly these letters. One shape can stand for different letters. */
function codeOf(embedder: Embedder, id: number | string, letters: number[], advanceWidth: number) {
  let known = codes.get(embedder);
  if (!known) codes.set(embedder, known = new Map());
  const key = `${id} ${letters.join(" ")} ${advanceWidth}`;
  let code = known.get(key);
  if (!code) {
    const { subset, glyphs, glyphIdMap, glyphCache } = embedder, at = subset.glyphs.push(id) - 1;
    glyphs[at - 1] = { id: key, codePoints: letters, advanceWidth };
    glyphIdMap.set(key, at);
    glyphCache.invalidate();
    known.set(key, code = at.toString(16).padStart(4, "0"));
  }
  return code;
}

/** Shape letters of one font file, from left to right as they are drawn. Widths are in thousandths of the size. */
export function shape(pdfFont: PDFFont, text: string, rtl: boolean): { shown: Shown[]; signs: Sign[]; width: number } {
  const { embedder } = pdfFont as unknown as { embedder: Embedder }, { font } = embedder, unit = 1000 / font.unitsPerEm, shown: Shown[] = [], signs: Sign[] = [];
  const arabic = [...text].some(inArabicFile);
  // A glyph that was once loaded as a part of another one is kept without its letters. Start afresh.
  font._glyphs = {};
  // Signs in right-to-left text run the other way, and brackets face the other way.
  const turned = rtl && !arabic, letters = turned ? [...text].reverse() : [];
  const { glyphs, positions } = turned ? font.layout(letters.map((letter) => mirrored[letter] ?? letter).join(""), { liga: false }, undefined, undefined, "ltr")
    : font.layout(text, undefined, undefined, undefined, rtl ? "rtl" : "ltr");
  const blank = font.glyphForCodePoint(32).id;
  let place = 0;
  /** Letters and where their shape starts. */
  const placed: { id: number | string; said: number[]; at: number }[] = [];
  let over: number[] = [];
  glyphs.forEach(({ id, codePoints, path }, index) => {
    const { xAdvance, xOffset, yOffset } = positions[index], at = place + xOffset;
    const said = turned ? [letters[index].codePointAt(0)!] : rtl ? [...codePoints].reverse() : codePoints;
    // Readers find gaps in a word where a sign is moved over its letter. So the sign is drawn, and its letter's shape stands for both.
    const sign = !xAdvance && codePoints.length > 0 && codePoints.every((code) => /\p{M}/u.test(String.fromCodePoint(code)));
    // Some fonts add a short stroke that is part of no letter. It is drawn too.
    if (sign || !codePoints.length) signs.push({ steps: path?.commands ?? [], x: at * unit, y: yOffset * unit, unit });
    if (sign) over.push(...said);
    else if (said.length) { placed.push({ id, said: rtl ? [...over, ...said] : said, at }); over = []; }
    place += xAdvance;
  });
  if (over.length) placed.push({ id: blank, said: over, at: place });
  let pen = 0;
  placed.forEach(({ id, said, at }, index) => {
    // Each letter is as wide as the way to the next one. Moving back and forth would look like a gap in the word.
    const wide = Math.max(0, (placed[index + 1]?.at ?? place) - at) / said.length;
    // Several letters drawn as one shape: each gets part of its width, and the others an empty shape. Some programs turn pairs around otherwise.
    said.forEach((letter, part) => shown.push({ code: codeOf(embedder, part ? blank : id, [letter], Math.round(wide * 100) / 100), shift: part ? 0 : (at - pen) * unit }));
    pen = at + wide * said.length;
  });
  return { shown, signs, width: place * unit };
}
