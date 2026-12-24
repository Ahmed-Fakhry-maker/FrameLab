// PDF files with real text. Everything else on the artboard keeps its exact look:
// simple bars and lines stay vector, and the rest is drawn as pictures around the text.
// This module is loaded the first time someone exports a PDF.
import fontkit from "@pdf-lib/fontkit";
import { Color, FabricText, Group, Line, Rect, Textbox, util } from "fabric";
import type { FabricObject, StaticCanvas } from "fabric";
import {
  PDFDocument, PDFHexString, PDFName, PDFNumber, PDFOperator, PDFOperatorNames, PDFString, StandardFonts,
} from "pdf-lib";
import type { PDFFont, PDFPage, PDFRef } from "pdf-lib";
import type { DesignObject } from "./editor.ts";
import { arabicFonts } from "./arabicFonts.ts";
import { loadedFont } from "./fonts.ts";
import { evenGlyphs, partsOf, shape } from "./pdfShape.ts";
import type { Shown, Sign } from "./pdfShape.ts";
import { linkAddress, overlaps, POINTS, readingOrder } from "./paper.ts";
import type { Box } from "./paper.ts";
import { renderFullPhotos } from "./photoRender.ts";
import { withSurface } from "./render.ts";
import type { PrintPage } from "./docLayout.ts";
import { listMarkers, rtlLetters, rtlRuns } from "./text.ts";

// PDF viewers need the font file itself, and the library can only trim the older WOFF format.
const fontFiles = import.meta.glob<string>(
  "../node_modules/@fontsource/{amiri,bebas-neue,cairo,caveat,dm-sans,dm-serif-display,inter,lora,montserrat,oswald,playfair-display,space-grotesk,tajawal}/files/*-{latin,arabic}-{400,700}-normal.woff",
  { eager: true, query: "?url", import: "default" });
/** Built-in PDF fonts with the same letter widths as common system fonts. */
const standard: Record<string, [string, string, string, string]> = {
  Arial: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  "Times New Roman": [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  "Courier New": [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};
/** Browsers slant fonts without an italic by this much. */
const SLANT = Math.tan((14 * Math.PI) / 180);

const fontData = new Map<string, Promise<ArrayBuffer>>();
function fontFile(url: string) {
  let data = fontData.get(url);
  if (!data) {
    data = fetch(url).then((response) => {
      if (!response.ok) throw new Error("A font could not be loaded");
      return response.arrayBuffer();
    });
    data.catch(() => fontData.delete(url));
    fontData.set(url, data);
  }
  return data;
}

type CharStyle = {
  fontFamily: string; fontSize: number; fontWeight: string | number; fontStyle: string; fill: unknown;
  stroke?: unknown; strokeWidth?: number; deltaY?: number; textBackgroundColor?: string;
  underline?: boolean; overline?: boolean; linethrough?: boolean;
  textDecorationColor?: string; textDecorationThickness?: number;
};
type CharBox = { left: number; width: number };
/** The parts of Fabric's text layout that say where each character was drawn. */
type Laid = FabricText & {
  _textLines: string[][]; __charBounds: CharBox[][]; _fontSizeFraction: number;
  offsets: Record<"underline" | "overline" | "linethrough", number>;
  getHeightOfLine(line: number): number; getLineWidth(line: number): number;
  _getLineLeftOffset(line: number): number;
  _getTopOffset(): number;
  getCompleteStyleDeclaration(line: number, char: number): CharStyle;
};
/** What a file says about itself. Files with this also carry the structure of their text, for screen readers. */
export type PdfInfo = { author: string; subject: string; /** Such as "en". */ language: string; /** Describes the photo to people who cannot see it. */ photo?: string };
/** What each layer of a CV or letter is, in a PDF's own terms. */
const parts: Record<string, string> = { Name: "H1", "Section title": "H2", "Job title": "H3" };
type Mark = { ref: PDFRef; begin: PDFOperator };
/** The structure of a file: headings, paragraphs, lists, links, and pictures, in reading order. */
class Outline {
  private doc: PDFDocument;
  private root: PDFRef;
  private body: PDFRef;
  private order: PDFRef[] = [];
  /** What is on each page, by the number its marks use, and what each link belongs to. */
  private pages = new Map<PDFPage, PDFRef[]>();
  private links: PDFRef[] = [];
  constructor(doc: PDFDocument) { this.doc = doc; this.root = doc.context.nextRef(); this.body = doc.context.nextRef(); }
  private add(kind: string, parent: PDFRef, more: object) { return this.doc.context.register(this.doc.context.obj({ Type: "StructElem", S: kind, P: parent, ...more })); }
  /** Text or a picture that is about to be written. Inside a list, `list` holds its items. */
  mark(page: PDFPage, kind: string, more: object = {}, list?: { ref: PDFRef; items: PDFRef[] }): Mark {
    let marks = this.pages.get(page);
    if (!marks) this.pages.set(page, marks = []);
    const id = marks.length, content = { Pg: page.ref, K: id, ...more };
    let ref: PDFRef;
    if (list) {
      const item = this.doc.context.nextRef();
      ref = this.add("LBody", item, content);
      this.doc.context.assign(item, this.doc.context.obj({ Type: "StructElem", S: "LI", P: list.ref, K: [ref] }));
      list.items.push(item);
    } else this.order.push(ref = this.add(kind, this.body, content));
    marks.push(ref);
    return { ref, begin: PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [PDFName.of(list ? "LBody" : kind), this.doc.context.obj({ MCID: id })] as never) };
  }
  list(numbered: boolean) {
    const ref = this.doc.context.nextRef(), items: PDFRef[] = [];
    this.order.push(ref);
    return { ref, items, end: () => this.doc.context.assign(ref, this.doc.context.obj({ Type: "StructElem", S: "L", P: this.body, K: items, A: { O: "List", ListNumbering: numbered ? "Decimal" : "Disc" } })) };
  }
  link(page: PDFPage, annotation: PDFRef) {
    this.order.push(this.links[this.links.push(this.add("Link", this.body, { Pg: page.ref, K: [{ Type: "OBJR", Obj: annotation, Pg: page.ref }] })) - 1]);
    return 10_000 + this.links.length - 1;
  }
  finish(language: string) {
    const { context, catalog } = this.doc, numbers: unknown[] = [];
    this.doc.getPages().forEach((page, index) => {
      page.node.set(PDFName.of("StructParents"), PDFNumber.of(index));
      page.node.set(PDFName.of("Tabs"), PDFName.of("S"));
      numbers.push(index, this.pages.get(page) ?? []);
    });
    this.links.forEach((ref, index) => numbers.push(10_000 + index, ref));
    context.assign(this.body, context.obj({ Type: "StructElem", S: "Document", P: this.root, K: this.order }));
    context.assign(this.root, context.obj({ Type: "StructTreeRoot", K: [this.body], ParentTree: context.register(context.obj({ Nums: numbers } as never)), ParentTreeNextKey: 10_000 + this.links.length }));
    catalog.set(PDFName.of("StructTreeRoot"), this.root);
    catalog.set(PDFName.of("MarkInfo"), context.obj({ Marked: true }));
    this.doc.setLanguage(language);
  }
}
/** Decoration that screen readers skip. */
const decoration = PDFOperator.of(PDFOperatorNames.BeginMarkedContent, [PDFName.of("Artifact")] as never), endMark = PDFOperator.of(PDFOperatorNames.EndMarkedContent);
type Face = { key: string; builtIn: boolean; font: PDFFont; has: Set<number>; slant: number };
type Glyph = { text: string; x: number };
type Run = { /** From left to right. */ glyphs: Glyph[]; /** Letters that are drawn together, in the order they are read. */ joined?: { text: string; rtl: boolean }; end: number; y: number; style: CharStyle; /** The paragraph it is in. */ line: number };
type Words = { object: Laid; runs: Run[]; box: Box; live: boolean };
type Graphic = { object: FabricObject; kind: "picture" | "bar" | "line"; box: Box };
type Batch = { graphics: Graphic[]; words: Words[] };

const op = (name: PDFOperatorNames, ...values: (number | string | PDFHexString | PDFName)[]) =>
  PDFOperator.of(name, values.map((value) => (typeof value === "number" ? PDFNumber.of(Number(value.toFixed(5))) : value)) as never);
const solid = (paint: unknown) => typeof paint === "string" && paint && paint !== "transparent"
  ? new Color(paint).getSource() : undefined;
const plain = (object: FabricObject) =>
  !object.clipPath && !object.shadow && object.globalCompositeOperation === "source-over";
const styleKey = (style: CharStyle) =>
  [style.fontFamily, style.fontSize, style.fontWeight, style.fontStyle, style.fill, style.deltaY,
    style.underline, style.overline, style.linethrough, style.textDecorationColor, style.textDecorationThickness].join("|");

/**
 * Build letter spacing into the widths an embedded font declares. Readers that
 * judge gaps by eye then see "EXPERIENCE", not "E X P E R I E N C E".
 */
function widen(font: PDFFont, spacing: number) {
  const { embedder } = font as unknown as { embedder: { computeWidths: () => (number | number[])[] } };
  const measure = embedder.computeWidths.bind(embedder);
  embedder.computeWidths = () => measure().map((part) => Array.isArray(part) ? part.map((width) => width + spacing) : part);
}

/** Where every character of a text layer sits, measured from the layer's center. */
function layOut(object: Laid): Run[] {
  const runs: Run[] = [];
  const markers = object instanceof Textbox ? listMarkers(object) : [];
  let top = object._getTopOffset();
  if (object.direction === "rtl" && object instanceof Textbox) {
    let last = -1;
    for (const run of rtlRuns(object)) {
      if (run.row !== last) for (const { glyphs, end, y, style } of markers.filter((marker) => marker.row === run.row)) runs.push({ glyphs, end, y, style: style as unknown as CharStyle, line: run.line });
      last = run.row;
      const glyphs = rtlLetters(object, run).map(({ text, left }) => ({ text: /\s/.test(text) ? " " : text, x: left })).sort((a, b) => a.x - b.x);
      runs.push({ glyphs, joined: { text: run.text.replace(/\s/g, " "), rtl: run.rtl }, end: run.end, y: run.y, style: run.style as unknown as CharStyle, line: run.line });
    }
    return runs;
  }
  object._textLines.forEach((line, row) => {
    const height = object.getHeightOfLine(row), left = -object.width / 2 + object._getLineLeftOffset(row);
    const baseline = top + (height / object.lineHeight) * (1 - object._fontSizeFraction), paragraph = (object as unknown as { _styleMap?: Record<number, { line: number }> })._styleMap?.[row]?.line ?? row;
    let key = "";
    // Each marker comes right before its own line, so copied text reads as a list.
    for (const { glyphs, end, y, style } of markers.filter((marker) => marker.row === row))
      runs.push({ glyphs, end, y, style: style as unknown as CharStyle, line: paragraph });
    line.forEach((text, column) => {
      const style = object.getCompleteStyleDeclaration(row, column), bounds = object.__charBounds[row][column];
      if (!column || styleKey(style) !== key) {
        key = styleKey(style);
        runs.push({ glyphs: [], end: 0, y: baseline + (style.deltaY ?? 0), style, line: paragraph });
      }
      const run = runs.at(-1)!;
      run.glyphs.push({ text: /\s/.test(text) ? " " : text, x: left + bounds.left });
      run.end = left + bounds.left + bounds.width;
    });
    top += height;
  });
  return runs;
}
/** The area the words themselves cover, which can be narrower than their text box. */
function wordsBox(object: Laid, runs: Run[]): Box {
  const inked = runs.filter((run) => run.glyphs.some(({ text }) => text.trim()));
  if (!inked.length) return object.getBoundingRect();
  const left = Math.min(...inked.map((run) => run.glyphs[0].x)), right = Math.max(...inked.map((run) => run.end));
  const top = Math.min(...inked.map((run) => run.y - run.style.fontSize * 0.85));
  const bottom = Math.max(...inked.map((run) => run.y + run.style.fontSize * 0.25));
  const matrix = object.calcTransformMatrix();
  return util.makeBoundingBoxFromPoints([[left, top], [right, top], [right, bottom], [left, bottom]]
    .map(([x, y]) => util.transformPoint({ x, y }, matrix)));
}

/** Draw an outline. `at` turns thousandths of the text size into places on the page. */
function outlined({ steps, x, y, unit }: Sign, at: (x: number, y: number) => [number, number]): PDFOperator[] {
  const operators: PDFOperator[] = [], place = (px: number, py: number) => at(x + px * unit, y + py * unit);
  let from: [number, number] = [0, 0];
  for (const { command, args } of steps) {
    if (command === "moveTo") operators.push(op(PDFOperatorNames.MoveTo, ...place(args[0], args[1])));
    else if (command === "lineTo") operators.push(op(PDFOperatorNames.LineTo, ...place(args[0], args[1])));
    else if (command === "closePath") operators.push(op(PDFOperatorNames.ClosePath));
    else {
      // PDFs have no curves with one control point.
      const [a, b, c, d, e, f] = command === "bezierCurveTo" ? args : [from[0] + 2 / 3 * (args[0] - from[0]), from[1] + 2 / 3 * (args[1] - from[1]), args[2] + 2 / 3 * (args[0] - args[2]), args[3] + 2 / 3 * (args[1] - args[3]), args[2], args[3]];
      operators.push(op(PDFOperatorNames.AppendBezierCurve, ...place(a, b), ...place(c, d), ...place(e, f)));
    }
    if (args.length) from = [args.at(-2)!, args.at(-1)!];
  }
  return operators.length ? [...operators, op(PDFOperatorNames.FillNonZero)] : [];
}

class Writer {
  readonly doc: PDFDocument;
  /** Files that say what they are carry their structure too. */
  readonly outline?: Outline;
  private info?: PdfInfo;
  private faces = new Map<string, Promise<Face | undefined>>();
  private hidden = new Map<string, { code: number; text: string; width: number }>();
  private hiddenRef?: PDFRef;
  private states = new Map<number, PDFRef>();
  private names = new Map<PDFPage, Map<PDFRef, PDFName>>();
  constructor(doc: PDFDocument, info?: PdfInfo) {
    this.doc = doc;
    doc.registerFontkit(fontkit);
    if (info) { this.info = info; this.outline = new Outline(doc); }
  }
  /** Mark what `operators` draw as decoration, in files with a structure. */
  private quiet(operators: PDFOperator[]) { return this.outline ? [decoration, ...operators, endMark] : operators; }

  /** The embedded font for a style, or undefined when only the browser can draw it. */
  private face({ fontFamily, fontWeight, fontStyle }: CharStyle, spacing: number, script = "latin") {
    const bold = fontWeight === "bold" || Number(fontWeight) >= 600, italic = fontStyle === "italic" || fontStyle === "oblique";
    const builtIn = standard[fontFamily]?.[(bold ? 1 : 0) + (italic ? 2 : 0)];
    const slug = fontFamily.toLowerCase().replaceAll(" ", "-");
    const file = Object.entries(fontFiles).find(([path]) => path.endsWith(`/${slug}-${script}-${bold ? 700 : 400}-normal.woff`))?.[1];
    const source = builtIn ?? file, key = builtIn ?? `${file} ${spacing}`;
    if (!source) return Promise.resolve(undefined);
    let face = this.faces.get(key);
    if (!face) {
      face = (async () => {
        const font = builtIn ? await this.doc.embedFont(builtIn)
          : await this.doc.embedFont(await fontFile(source), { subset: true, features: { liga: false, kern: false } });
        if (!builtIn) evenGlyphs(font);
        if (!builtIn && spacing) widen(font, spacing);
        return { key, builtIn: !!builtIn, font, has: new Set(font.getCharacterSet()), slant: 0 };
      })();
      this.faces.set(key, face);
    }
    return face.then((found) => found && { ...found, slant: italic && !builtIn ? SLANT : 0 });
  }
  /** Whether the PDF can draw this layer's text exactly as the canvas does. */
  async canWrite(object: Laid, runs: Run[]) {
    if (!plain(object) || object.path || object.textBackgroundColor || object.backgroundColor) return false;
    for (const { style, glyphs, joined } of runs) {
      if ((style.stroke && style.strokeWidth) || style.textBackgroundColor || (style.fill && typeof style.fill !== "string")) return false;
      if (joined) {
        for (const { arabic, text } of partsOf(joined.text, joined.rtl)) {
          const face = await this.face(style, 0, arabic ? "arabic" : "latin");
          if (!face || face.builtIn || [...text].some((letter) => !face.has.has(letter.codePointAt(0)!))) return false;
        }
        continue;
      }
      const face = await this.face(style, object.charSpacing);
      if (!face || glyphs.some(({ text }) => [...text].length !== 1 || !face.has.has(text.codePointAt(0)!))) return false;
    }
    return true;
  }
  /** Name a shared font or setting once per page, however often the page uses it. */
  private named(page: PDFPage, ref: PDFRef, add: () => PDFName) {
    let names = this.names.get(page);
    if (!names) this.names.set(page, names = new Map());
    let name = names.get(ref);
    if (!name) names.set(ref, name = add());
    return name;
  }
  private opacity(page: PDFPage, value: number) {
    let state = this.states.get(value);
    if (!state) {
      state = this.doc.context.register(this.doc.context.obj({ Type: "ExtGState", ca: value, CA: value }));
      this.states.set(value, state);
    }
    const ref = state;
    return op(PDFOperatorNames.SetGraphicsStateParams, this.named(page, ref, () => page.node.newExtGState("Fade", ref)));
  }
  /** Position every character where the canvas drew it, so lines never drift or rewrap. */
  private show(run: Run, spacing: number, width: (text: string) => number, encode: (text: string) => string) {
    const { glyphs, style: { fontSize } } = run;
    const parts = this.doc.context.obj([]);
    let pending = "";
    glyphs.forEach(({ text, x }, index) => {
      pending += encode(text);
      const next = glyphs[index + 1];
      if (!next) return;
      const shift = width(text) + spacing - ((next.x - x) / fontSize) * 1000;
      if (Math.abs(shift) < 0.05) return;
      parts.push(PDFHexString.of(pending));
      parts.push(PDFNumber.of(Number(shift.toFixed(2))));
      pending = "";
    });
    if (pending) parts.push(PDFHexString.of(pending));
    return PDFOperator.of(PDFOperatorNames.ShowTextAdjusted, [parts as never]);
  }
  /** Codes for invisible characters, each declared exactly as wide as it was drawn. */
  private hide({ glyphs, end, style }: Run) {
    return PDFHexString.of(glyphs.map(({ text, x }, index) => {
      const width = Math.max(0, Math.round((((glyphs[index + 1]?.x ?? end) - x) / style.fontSize) * 1000));
      const key = `${width} ${text}`;
      let entry = this.hidden.get(key);
      if (!entry) this.hidden.set(key, entry = { code: this.hidden.size + 1, text, width });
      return entry.code.toString(16).padStart(4, "0");
    }).join(""));
  }
  /** Joined letters, each part placed where the canvas drew it. */
  private async join(page: PDFPage, { joined, style, glyphs: [{ x }], end, y }: Run): Promise<{ text: PDFOperator[]; after: PDFOperator[] }> {
    const { text, rtl } = joined!, { fontSize } = style, parts: { face: Face; shown: Shown[]; signs: Sign[]; width: number }[] = [], after: PDFOperator[] = [];
    for (const { arabic, text: words } of partsOf(text, rtl)) {
      const face = (await this.face(style, 0, arabic ? "arabic" : "latin"))!;
      parts.push({ face, ...shape(face.font, words, rtl) });
    }
    // The browser rounds some widths, so stretch by a hair to match.
    const total = parts.reduce((sum, { width }) => sum + width, 0) * fontSize / 1000, ratio = (end - x) / total, stretch = ratio > 0.9 && ratio < 1.1 ? ratio : 1;
    let left = x, right = end;
    const written = parts.flatMap(({ face, shown, signs, width }) => {
      const wide = width * fontSize / 1000 * stretch, start = rtl ? right -= wide : left;
      left += wide;
      const operators = [op(PDFOperatorNames.SetFontAndSize, this.named(page, face.font.ref, () => page.node.newFontDictionary("Font", face.font.ref)), fontSize),
        op(PDFOperatorNames.SetTextMatrix, stretch, 0, face.slant, -1, start, y)];
      const list = this.doc.context.obj([]);
      for (const { code, shift } of shown) {
        if (Math.abs(shift) > 0.05) list.push(PDFNumber.of(Number((-shift).toFixed(2))));
        list.push(PDFHexString.of(code));
      }
      operators.push(PDFOperator.of(PDFOperatorNames.ShowTextAdjusted, [list as never]));
      for (const sign of signs) after.push(...outlined(sign, (px, py) => [start + (px * stretch + py * face.slant) * fontSize / 1000, y - py * fontSize / 1000]));
      return operators;
    });
    return { text: written, after };
  }
  async write(page: PDFPage, { object, runs, live }: Words) {
    const operators = [op(PDFOperatorNames.PushGraphicsState),
      op(PDFOperatorNames.ConcatTransformationMatrix, ...object.calcTransformMatrix())];
    const { layerName = "", list } = object as Laid & { layerName?: string; list?: string }, { outline } = this;
    const items = outline && list ? outline.list(list === "number") : undefined;
    let open = -1;
    for (const run of runs) {
      const { style, glyphs: [{ x }] } = run, paint = solid(style.fill);
      if (live && !paint) continue;
      if (outline && run.line !== open) {
        if (open >= 0) operators.push(endMark);
        operators.push(layerName === "Page note" ? decoration : outline.mark(page, parts[layerName] ?? "P", {}, items).begin);
        open = run.line;
      }
      operators.push(op(PDFOperatorNames.BeginText));
      const joined = live && run.joined ? await this.join(page, run) : undefined;
      if (joined) {
        const [r, g, b, alpha] = paint!;
        operators.push(this.opacity(page, object.opacity * alpha), op(PDFOperatorNames.NonStrokingColorRgb, r / 255, g / 255, b / 255), ...joined!.text);
      } else if (live) {
        const face = (await this.face(style, object.charSpacing))!, [r, g, b, alpha] = paint!;
        const tracked = face.builtIn && object.charSpacing !== 0;
        // Built-in fonts cannot carry the spacing themselves, so say what the letters spell.
        if (tracked) operators.push(
          PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [PDFName.of("Span"),
            this.doc.context.obj({ ActualText: PDFHexString.fromText(run.glyphs.map(({ text }) => text).join("")) })] as never),
          op(PDFOperatorNames.SetCharacterSpacing, (object.charSpacing * style.fontSize) / 1000));
        operators.push(this.opacity(page, object.opacity * alpha),
          op(PDFOperatorNames.NonStrokingColorRgb, r / 255, g / 255, b / 255),
          op(PDFOperatorNames.SetFontAndSize, this.named(page, face.font.ref, () => page.node.newFontDictionary("Font", face.font.ref)), style.fontSize),
          op(PDFOperatorNames.SetTextMatrix, 1, 0, face.slant, -1, x, run.y),
          this.show(run, object.charSpacing, (text) => face.font.widthOfTextAtSize(text, 1000),
            (text) => face.font.encodeText(text).asString()));
        if (tracked) operators.push(op(PDFOperatorNames.EndMarkedContent));
      } else {
        // The picture shows these words. Invisible copies on top keep them selectable and searchable.
        const hidden = this.hiddenRef ??= this.doc.context.nextRef();
        operators.push(op(PDFOperatorNames.SetTextRenderingMode, 3),
          op(PDFOperatorNames.SetFontAndSize, this.named(page, hidden, () => page.node.newFontDictionary("Hidden", hidden)), style.fontSize),
          op(PDFOperatorNames.SetTextMatrix, 1, 0, 0, -1, x, run.y),
          op(PDFOperatorNames.ShowText, this.hide(run)));
      }
      operators.push(op(PDFOperatorNames.EndText));
      if (joined?.after.length) operators.push(...joined.after);
      if (live) operators.push(...this.decorate(object, run, paint!));
    }
    if (open >= 0) operators.push(endMark);
    items?.end();
    page.pushOperators(...operators, op(PDFOperatorNames.PopGraphicsState));
  }
  private decorate(object: Laid, { style, glyphs, end, y }: Run, fill: number[]) {
    const thickness = (object.fontSize * (style.textDecorationThickness ?? 66.667)) / 1000;
    const [r, g, b] = solid(style.textDecorationColor) ?? fill;
    return (["underline", "overline", "linethrough"] as const).filter((type) => style[type]).flatMap((type) => {
      const align = type === "linethrough" ? 0.5 : type === "overline" ? 1 : 0;
      const top = y + object.offsets[type] * style.fontSize - align * thickness;
      return [op(PDFOperatorNames.NonStrokingColorRgb, r / 255, g / 255, b / 255),
        op(PDFOperatorNames.AppendRectangle, glyphs[0].x, top, end - glyphs[0].x, thickness), op(PDFOperatorNames.FillNonZero)];
    });
  }
  bar(page: PDFPage, object: FabricObject, kind: "bar" | "line") {
    const [r, g, b, alpha] = solid(kind === "bar" ? object.fill : object.stroke)!;
    const operators = [op(PDFOperatorNames.PushGraphicsState),
      op(PDFOperatorNames.ConcatTransformationMatrix, ...object.calcTransformMatrix()), this.opacity(page, object.opacity * alpha)];
    if (kind === "bar") operators.push(op(PDFOperatorNames.NonStrokingColorRgb, r / 255, g / 255, b / 255),
      op(PDFOperatorNames.AppendRectangle, -object.width / 2, -object.height / 2, object.width, object.height), op(PDFOperatorNames.FillNonZero));
    else {
      const { x1, y1, x2, y2 } = (object as Line).calcLinePoints();
      operators.push(op(PDFOperatorNames.StrokingColorRgb, r / 255, g / 255, b / 255),
        op(PDFOperatorNames.SetLineWidth, object.strokeWidth), op(PDFOperatorNames.MoveTo, x1, y1),
        op(PDFOperatorNames.LineTo, x2, y2), op(PDFOperatorNames.StrokePath));
    }
    page.pushOperators(...this.quiet([...operators, op(PDFOperatorNames.PopGraphicsState)]));
  }
  fill(page: PDFPage, [r, g, b, alpha]: number[], width: number, height: number) {
    page.pushOperators(...this.quiet([op(PDFOperatorNames.PushGraphicsState), this.opacity(page, alpha),
      op(PDFOperatorNames.NonStrokingColorRgb, r / 255, g / 255, b / 255),
      op(PDFOperatorNames.AppendRectangle, 0, 0, width, height), op(PDFOperatorNames.FillNonZero), op(PDFOperatorNames.PopGraphicsState)]));
  }
  async picture(page: PDFPage, source: HTMLCanvasElement, box: Box, photo = false) {
    const { width, height } = source;
    const { data } = source.getContext("2d")!.getImageData(0, 0, width, height);
    const color = new Uint8Array((width * 3 + 1) * height), alpha = new Uint8Array((width + 1) * height);
    let clear = false;
    for (let y = 0, from = 0, c = 0, a = 0; y < height; y++) {
      // Storing the change from the pixel on the left compresses far better than the pixel itself.
      color[c++] = 1;
      alpha[a++] = 1;
      let r = 0, g = 0, b = 0, o = 0;
      for (let x = 0; x < width; x++, from += 4) {
        color[c++] = data[from] - r;
        color[c++] = data[from + 1] - g;
        color[c++] = data[from + 2] - b;
        alpha[a++] = data[from + 3] - o;
        r = data[from]; g = data[from + 1]; b = data[from + 2]; o = data[from + 3];
        if (o !== 255) clear = true;
      }
    }
    const add = async (bytes: Uint8Array<ArrayBuffer>, space: string, colors: number, mask?: PDFRef) => {
      const packed = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer();
      return this.doc.context.register(this.doc.context.stream(new Uint8Array(packed), {
        Type: "XObject", Subtype: "Image", Width: width, Height: height, ColorSpace: space, BitsPerComponent: 8,
        Filter: "FlateDecode", DecodeParms: { Predictor: 15, Colors: colors, BitsPerComponent: 8, Columns: width },
        ...(mask ? { SMask: mask } : {}),
      }));
    };
    const image = await add(color, "DeviceRGB", 3, clear ? await add(alpha, "DeviceGray", 1) : undefined);
    const operators = [op(PDFOperatorNames.PushGraphicsState),
      op(PDFOperatorNames.ConcatTransformationMatrix, box.width, 0, 0, -box.height, box.left, box.top + box.height),
      op(PDFOperatorNames.DrawObject, page.node.newXObject("Picture", image)), op(PDFOperatorNames.PopGraphicsState)];
    page.pushOperators(...photo && this.outline && this.info?.photo
      ? [this.outline.mark(page, "Figure", { Alt: PDFHexString.fromText(this.info.photo) }).begin, ...operators, endMark] : this.quiet(operators));
  }
  link(page: PDFPage, { left, top, width, height }: Box, address: string) {
    const x = (value: number) => value * POINTS, y = (value: number) => page.getHeight() - value * POINTS;
    const annotation = this.doc.context.nextRef(), parent = this.outline?.link(page, annotation);
    this.doc.context.assign(annotation, this.doc.context.obj({
      ...(parent === undefined ? {} : { StructParent: parent, Contents: PDFHexString.fromText(address.replace(/^(?:mailto|tel):/, "")) }),
      Type: "Annot", Subtype: "Link", Border: [0, 0, 0], F: 4,
      Rect: [x(left), y(top + height), x(left + width), y(top)],
      A: { Type: "Action", S: "URI", URI: PDFString.of(address.replace(/[^\x21-\x7e]+/gu, encodeURIComponent).replace(/[()\\]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)) },
    }));
    page.node.addAnnot(annotation);
  }
  async finish() {
    if (this.hiddenRef) {
      const { context } = this.doc;
      const hex = (text: string) => [...text].flatMap((char) => Array.from({ length: char.length }, (_, i) =>
        char.charCodeAt(i).toString(16).padStart(4, "0"))).join("");
      const pairs = [...this.hidden.values()].map(({ text, code }) => `<${code.toString(16).padStart(4, "0")}> <${hex(text)}>`);
      const blocks: string[] = [];
      for (let i = 0; i < pairs.length; i += 100) {
        const block = pairs.slice(i, i + 100);
        blocks.push(`${block.length} beginbfchar\n${block.join("\n")}\nendbfchar`);
      }
      const map = context.register(context.flateStream(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def
1 begincodespacerange <0000> <ffff> endcodespacerange
${blocks.join("\n")}
endcmap CMapName currentdict /CMap defineresource pop end end`));
      const descriptor = context.register(context.obj({
        Type: "FontDescriptor", FontName: "FrameLabHidden", Flags: 4, FontBBox: [0, -200, 1000, 800],
        ItalicAngle: 0, Ascent: 800, Descent: -200, CapHeight: 700, StemV: 80,
      }));
      const child = context.register(context.obj({
        Type: "Font", Subtype: "CIDFontType2", BaseFont: "FrameLabHidden", DW: 1000, W: [1, [...this.hidden.values()].map(({ width }) => width)], FontDescriptor: descriptor,
        CIDSystemInfo: { Registry: PDFString.of("Adobe"), Ordering: PDFString.of("Identity"), Supplement: 0 },
      }));
      context.assign(this.hiddenRef, context.obj({
        Type: "Font", Subtype: "Type0", BaseFont: "FrameLabHidden", Encoding: "Identity-H", DescendantFonts: [child], ToUnicode: map,
      }));
    }
    if (this.info) this.outline?.finish(this.info.language);
    return this.doc.save();
  }
}

/** Draw only the chosen layers, cropped to the area they cover. */
function drawPicture(canvas: StaticCanvas, leaves: FabricObject[], chosen: Graphic[], box: Box, scale: number, background: boolean) {
  const shown = new Set(chosen.map(({ object }) => object));
  const visible = leaves.map((leaf) => leaf.visible), { backgroundColor } = canvas;
  leaves.forEach((leaf) => { leaf.visible = shown.has(leaf); });
  if (!background) canvas.backgroundColor = "";
  try {
    const picture = canvas.toCanvasElement(scale, box);
    if (!picture.width || !picture.height || !picture.getContext("2d")) throw new Error("The image is too large for this browser");
    return picture;
  } finally {
    leaves.forEach((leaf, index) => { leaf.visible = visible[index]; });
    canvas.backgroundColor = backgroundColor;
  }
}

/** A job and its dates share a line. Whichever starts the line comes first, so the two do not run together. */
function inLines(entries: Words[]) {
  const order = [...entries], name = ({ object }: Words) => (object as DesignObject).layerName ?? "";
  for (let at = 1; at < order.length; at++) {
    const [first, second] = [order[at - 1], order[at]];
    if (![["Dates", "Job title"], ["Job title", "Dates"]].some(([one, two]) => name(first) === one && name(second) === two)) continue;
    if (first.box.top >= second.box.top + second.box.height || second.box.top >= first.box.top + first.box.height) continue;
    const start = ({ object, box }: Words) => (object as FabricText).direction === "rtl" ? -box.left - box.width : box.left;
    if (start(first) > start(second)) { order[at - 1] = second; order[at] = first; at++; }
  }
  return order;
}
async function addPage(writer: Writer, canvas: StaticCanvas, { width, height, links: areas, spots }: PrintPage, scale: number) {
  const page = writer.doc.addPage([width * POINTS, height * POINTS]);
  // Work in artboard pixels from the top left, like the canvas.
  page.pushOperators(op(PDFOperatorNames.ConcatTransformationMatrix, POINTS, 0, 0, -POINTS, 0, height * POINTS));
  const whole = { left: 0, top: 0, width, height };
  const leaves: FabricObject[] = [], links: { object: FabricObject; address: string }[] = [];
  const collect = (objects: FabricObject[]) => {
    for (const object of objects) {
      if (!object.visible) continue;
      const address = linkAddress((object as DesignObject).link ?? "");
      if (address) links.push({ object, address });
      // Opening a group lets its words be real text. Effects on the whole group need it in one piece.
      if (object instanceof Group && plain(object) && object.opacity === 1) {
        object.objectCaching = false;
        collect(object.getObjects());
      } else leaves.push(object);
    }
  };
  collect(canvas.getObjects());
  const words = new Map<FabricObject, Words>();
  const textIn = (object: FabricObject): FabricText[] => object instanceof FabricText ? [object]
    : object instanceof Group ? object.getObjects().filter((child) => child.visible).flatMap(textIn) : [];
  const lastBlend = leaves.findLastIndex((leaf) => leaf.globalCompositeOperation !== "source-over");
  const background = solid(canvas.backgroundColor);
  // Blending mixes a layer with everything under it, so those layers stay together in one picture.
  const flat = lastBlend >= 0 || (!!canvas.backgroundColor && !background);
  const batches: Batch[] = [{ graphics: [], words: [] }];
  for (const [index, leaf] of leaves.entries()) {
    const read = textIn(leaf).map((text) => {
      const object = text as Laid, runs = layOut(object).filter((run) => run.glyphs.length);
      return { object, runs, box: wordsBox(object, runs), live: false };
    }).filter(({ runs }) => runs.some((run) => run.glyphs.some(({ text }) => text.trim())));
    const blended = index <= lastBlend;
    if (leaf instanceof FabricText && read.length && !blended && await writer.canWrite(read[0].object, read[0].runs)) read[0].live = true;
    read.forEach((entry) => words.set(entry.object, entry));
    let batch = batches.at(-1)!;
    if (!read[0]?.live) {
      const margin = 2 + (leaf.strokeWidth || 0) * Math.max(leaf.scaleX, leaf.scaleY);
      const bounds = leaf.getBoundingRect();
      // Slanted handwriting and shadows reach past the measured box.
      const spare = leaf.shadow ? Math.max(width, height) : leaf instanceof FabricText ? leaf.fontSize * leaf.scaleY * 0.5 + margin : margin;
      const left = Math.max(0, Math.floor(bounds.left - spare)), top = Math.max(0, Math.floor(bounds.top - spare));
      const box = { left, top, width: Math.min(width, Math.ceil(bounds.left + bounds.width + spare)) - left,
        height: Math.min(height, Math.ceil(bounds.top + bounds.height + spare)) - top };
      if (box.width > 0 && box.height > 0) {
        // Anything drawn over earlier words must also come after them in the file.
        if (batch.words.some((entry) => entry.live && overlaps(entry.box, bounds))) batches.push(batch = { graphics: [], words: [] });
        const simple = !blended && plain(leaf) && !leaf.strokeDashArray;
        const kind = simple && leaf instanceof Rect && !leaf.rx && !leaf.ry && !(leaf.stroke && leaf.strokeWidth) && solid(leaf.fill) ? "bar"
          : simple && leaf instanceof Line && solid(leaf.stroke) && leaf.strokeLineCap === "butt" && !leaf.strokeUniform ? "line" : "picture";
        batch.graphics.push({ object: leaf, kind, box });
      }
    }
    batch.words.push(...read);
  }
  if (!flat && background) writer.fill(page, background, width, height);
  let backdrop = flat;
  for (const { graphics, words: entries } of batches) {
    for (let i = 0; i < graphics.length || backdrop; ) {
      if (!backdrop && graphics[i].kind !== "picture") {
        writer.bar(page, graphics[i].object, graphics[i].kind as "bar" | "line");
        i++;
        continue;
      }
      let end = i;
      while (graphics[end]?.kind === "picture") end++;
      const chosen = graphics.slice(i, end);
      const box = backdrop ? whole : util.makeBoundingBoxFromPoints(chosen.flatMap(({ box: { left, top, width: w, height: h } }) =>
        [{ x: left, y: top }, { x: left + w, y: top + h }]));
      if (box.width * box.height * scale * scale > 268_000_000) throw new Error("The image is too large for this browser");
      await writer.picture(page, drawPicture(canvas, leaves, chosen, box, scale, backdrop), box,
        chosen.some(({ object }) => (object as DesignObject).layerName === "Photo"));
      backdrop = false;
      i = end;
    }
    // A CV already has its words in the order they are read. Working it out from the page would mix its columns.
    for (const entry of spots ? inLines(entries) : readingOrder(entries.map(({ box }) => box)).map((index) => entries[index])) await writer.write(page, entry);
  }
  for (const { object, address } of links)
    writer.link(page, words.get(object)?.box ?? object.getBoundingRect(), address);
  for (const { box, address } of areas ?? []) writer.link(page, box, address);
}

/** Write artboards as one PDF, in order. `scale` sets the detail of pictures; text is always sharp. */
export async function writePdf(pages: PrintPage[], scale: number, title: string, info?: PdfInfo): Promise<Blob> {
  const doc = await PDFDocument.create(), writer = new Writer(doc, info);
  if (info?.author) doc.setAuthor(info.author);
  if (info?.subject) doc.setSubject(info.subject);
  doc.setTitle(title, { showInWindowTitleBar: true });
  doc.setCreator("FrameLab");
  doc.setProducer("FrameLab");
  for (const page of pages)
    await withSurface(page, async (canvas) => {
      await renderFullPhotos(canvas);
      await addPage(writer, canvas, page, scale);
    });
  return new Blob([(await writer.finish()) as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
}

/** Fetch the font files ahead of time, so exporting also works offline. */
export const prepare = () => Promise.all(Object.entries(fontFiles).filter(([path]) => !arabicFonts.some((family) => path.includes(`/${family.toLowerCase()}/`) && !loadedFont(family))).map(([, file]) => fontFile(file)));
