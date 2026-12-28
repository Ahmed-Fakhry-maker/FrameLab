// Works out which parts of a PDF page can become editable text and pictures. A PDF only says where
// to draw each piece of text, so lines and paragraphs are put together again here. No browser
// code, so Node checks use it directly.
import type { Box } from "./paper.ts";

type Matrix = number[];
export type Operations = { fnArray: number[]; argsArray: unknown[][] };
/** What pdf.js knows about a font. */
export type PdfFont = { name?: string; bold?: boolean; black?: boolean; italic?: boolean; fallbackName?: string; missingFile?: boolean; isType3Font?: boolean; vertical?: boolean; fontMatrix?: number[] };
type Glyph = { unicode: string; width: number; isSpace?: boolean };
/** Text with one look, in pixels on the page. */
export type Piece = {
  op: number; text: string; font: string; size: number; color: string; alpha: number; bold: boolean; italic: boolean;
  /** Where the baseline starts, after turning the page so this text runs left to right. */
  x: number; y: number; width: number; angle: number;
};
/** A picture's corners: `matrix` takes the unit square, with y pointing down, to the page. */
export type Picture = { op: number; image: string; matrix: Matrix; alpha: number; /** The part that shows, when the rest is cut off. */ clip?: Box };
export type PageParts = {
  pieces: Piece[]; pictures: Picture[];
  /** All the words on the page, with those that have to stay part of its picture. For reading only. */ words: Piece[];
  /** Pieces of text that stay part of the background. */
  fixedText: number;
  /** Text nobody can see, such as the words under a scan. */
  hiddenText: number;
  /** How much of the page its pictures cover, from 0 to 1. */
  covered: number;
  /** Whether anything other than text and pictures is drawn. */
  drawings: boolean;
};

const multiply = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const point = (m: Matrix, x: number, y: number) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
function boxOf(m: Matrix, x0: number, y0: number, x1: number, y1: number): Box {
  const corners = [point(m, x0, y0), point(m, x1, y0), point(m, x0, y1), point(m, x1, y1)], xs = corners.map(([x]) => x), ys = corners.map(([, y]) => y);
  const left = Math.min(...xs), top = Math.min(...ys);
  return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}
function meet(a: Box, b: Box): Box {
  const left = Math.max(a.left, b.left), top = Math.max(a.top, b.top);
  return { left, top, width: Math.max(0, Math.min(a.left + a.width, b.left + b.width) - left), height: Math.max(0, Math.min(a.top + a.height, b.top + b.height) - top) };
}
const near = (a: number, b: number, by = 0.01) => Math.abs(a - b) <= by;
/** Whether a path is only a rectangle: every point is a corner of its bounds, and nothing is curved. */
function isBox(data: ArrayLike<number> | undefined, [x0, y0, x1, y1]: ArrayLike<number> & Iterable<number>) {
  if (!data) return false;
  for (let at = 0; at < data.length; ) {
    const kind = data[at++];
    if (kind === 4) continue;
    if (kind !== 0 && kind !== 1) return false;
    const x = data[at++], y = data[at++];
    if (!(near(x, x0) || near(x, x1)) || !(near(y, y0) || near(y, y1))) return false;
  }
  return true;
}
/** Letters this cannot place safely: without a meaning, or written from right to left. */
const unsafe = /[\p{Cc}\p{Co}\p{Cn}\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}�]/u;

type State = {
  matrix: Matrix; clip: Box; clipped: boolean; alpha: number; plain: boolean; fill: string | null;
  font: string; size: number; text: Matrix; x: number; y: number; lineX: number; lineY: number; leading: number; gap: number; wordGap: number; stretch: number; rise: number; mode: number;
};
type Item = { op: number; box: Box; movable: boolean; pieces?: Piece[]; picture?: Picture; };

/** Follow a page's drawing steps. `ops` holds the numbers pdf.js gives them, and `view` the size to draw at. */
export function readParts({ fnArray, argsArray }: Operations, ops: Record<string, number>, view: Matrix, size: { width: number; height: number },
  fontOf: (id: string) => PdfFont | undefined, isVisible: (group: unknown) => boolean = () => true): PageParts {
  const page: Box = { left: 0, top: 0, ...size }, names = new Map(Object.entries(ops).map(([name, code]) => [code, name]));
  let state: State = {
    matrix: view, clip: page, clipped: false, alpha: 1, plain: true, fill: "#000000",
    font: "", size: 0, text: [1, 0, 0, 1, 0, 0], x: 0, y: 0, lineX: 0, lineY: 0, leading: 0, gap: 0, wordGap: 0, stretch: 1, rise: 0, mode: 0,
  };
  const stack: State[] = [], items: Item[] = [], groups: boolean[] = [], seen: boolean[] = [];
  /** More than zero inside something that must stay one picture, such as a see-through group. */
  let together = 0, masks = 0, hiddenText = 0, drawings = false, clipping = false;
  const save = () => { stack.push({ ...state }); };
  const restore = () => { state = stack.pop() ?? state; };
  const move = (x: number, y: number) => { state.x = state.lineX += x; state.y = state.lineY += y; };
  const fixed = (op: number, box: Box) => { items.push({ op, box: meet(box, state.clip), movable: false }); };
  const show = (op: number, glyphs: (Glyph | number | null)[]) => {
    const font = fontOf(state.font), upright = font?.fontMatrix?.[0] ?? 0.001, matrix = multiply(state.matrix, state.text);
    const pieces: Piece[] = [], size = Math.abs(state.size) * Math.hypot(matrix[2], matrix[3]), across = Math.hypot(matrix[0], matrix[1]);
    const angle = Math.atan2(matrix[1], matrix[0]), cos = Math.cos(angle), sin = Math.sin(angle);
    const start = (x: number) => { const [px, py] = point(matrix, state.x + x, state.y + state.rise); return [px * cos + py * sin, py * cos - px * sin]; };
    const usable = !!font && !font.isType3Font && !font.vertical && state.size > 0 && size > 1 && state.fill !== null && (state.mode === 0 || state.mode === 2)
      // Leaning, mirrored, or strongly stretched letters have no counterpart in the editor.
      && near(matrix[0] * matrix[2] + matrix[1] * matrix[3], 0, across * Math.hypot(matrix[2], matrix[3]) * 0.02) && matrix[0] * matrix[3] - matrix[1] * matrix[2] < 0
      && near(across * state.stretch / (Math.hypot(matrix[2], matrix[3]) || 1), 1, 0.25);
    let x = 0, text = "", from = 0, to = 0, wrong = false;
    const name = font?.name ?? "", bold = !!(font?.bold || font?.black || state.mode === 2 || /bold|black|heavy/i.test(name)), italic = !!font?.italic || /italic|oblique/i.test(name);
    const end = () => {
      if (text.trim()) {
        const [px, py] = start(from);
        pieces.push({ op, text, font: state.font, size, color: state.fill ?? "#000000", alpha: state.alpha, bold, italic, x: px, y: py, width: (to - from) * across, angle: angle * 180 / Math.PI });
      }
      text = "";
    };
    for (const glyph of glyphs) {
      if (glyph === null) continue;
      if (typeof glyph === "number") {
        const gap = -glyph * state.size / 1000 * state.stretch;
        x += gap;
        if (gap > state.size * state.stretch) end();
        else if (gap > state.size * state.stretch * 0.2 && text && !text.endsWith(" ")) text += " ";
        continue;
      }
      const letters = glyph.unicode.replace(/[  -  ]/g, " ").replace(/[ﬀ-ﬆ]/g, (letter) => letter.normalize("NFKC")).replace(/­/g, "-");
      if (!letters || unsafe.test(letters)) wrong = true;
      if (!text) { if (letters !== " ") from = x; }
      if (text || letters !== " ") text += letters;
      x += (glyph.width * state.size * upright + state.gap + (glyph.isSpace ? state.wordGap : 0)) * state.stretch;
      if (letters !== " ") to = x;
    }
    end();
    if (pieces.length && !wrong && state.mode === 3) hiddenText += pieces.length;
    const height = Math.abs(state.size), box = boxOf(matrix, state.x, state.y + state.rise - height * 0.2, state.x + x, state.y + state.rise + height * 0.75);
    state.x += x;
    if (state.mode === 3 || !pieces.length && !wrong) return;
    const middle = { left: box.left + box.width / 2, top: box.top + box.height / 2 }, inside = middle.left >= state.clip.left && middle.left <= state.clip.left + state.clip.width && middle.top >= state.clip.top && middle.top <= state.clip.top + state.clip.height;
    items.push({ op, box, pieces, movable: usable && !wrong && inside && !state.clipped && state.plain && !together });
  };
  for (let op = 0; op < fnArray.length; op++) {
    const name = names.get(fnArray[op]), args = (argsArray[op] ?? []) as unknown[], numbers = args as number[];
    if (name === "beginMarkedContentProps") { seen.push(args[0] !== "OC" || isVisible(args[1])); continue; }
    if (name === "beginMarkedContent") { seen.push(true); continue; }
    if (name === "endMarkedContent") { seen.pop(); continue; }
    const shown = !masks && seen.every(Boolean);
    switch (name) {
      case "save": save(); break;
      case "restore": restore(); break;
      case "transform": state.matrix = multiply(state.matrix, numbers); break;
      case "setGState":
        for (const [key, value] of args[0] as [string, unknown][]) {
          if (key === "ca") state.alpha = value as number;
          else if (key === "BM") state.plain = value === "source-over";
          else if (key === "SMask") state.plain = !value;
          else if (key === "Font") [state.font, state.size] = value as [string, number];
        }
        break;
      case "setFillRGBColor": state.fill = typeof args[0] === "string" ? args[0] : null; break;
      case "setFillColorN": case "setFillTransparent": state.fill = null; break;
      case "beginText": state.text = [1, 0, 0, 1, 0, 0]; state.x = state.y = state.lineX = state.lineY = 0; break;
      case "setFont": state.font = args[0] as string; state.size = numbers[1]; break;
      case "setTextMatrix": state.text = [...(args[0] as Matrix)]; state.x = state.y = state.lineX = state.lineY = 0; break;
      case "moveText": move(numbers[0], numbers[1]); break;
      case "setLeadingMoveText": state.leading = numbers[1]; move(numbers[0], numbers[1]); break;
      case "setLeading": state.leading = -numbers[0]; break;
      case "nextLine": move(0, state.leading); break;
      case "setCharSpacing": state.gap = numbers[0]; break;
      case "setWordSpacing": state.wordGap = numbers[0]; break;
      case "setHScale": state.stretch = numbers[0] / 100; break;
      case "setTextRise": state.rise = numbers[0]; break;
      case "setTextRenderingMode": state.mode = numbers[0]; break;
      case "showText": if (shown) show(op, args[0] as Glyph[]); break;
      case "clip": case "eoClip": clipping = true; break;
      case "constructPath": {
        const bounds = args[2] as ArrayLike<number> & Iterable<number> | null, [data] = (args[1] ?? []) as (ArrayLike<number> | undefined)[];
        const paint = names.get(numbers[0]) ?? "", box = bounds ? boxOf(state.matrix, bounds[0], bounds[1], bounds[2], bounds[3]) : page;
        if (shown && paint !== "endPath") {
          drawings = true;
          // Lines drawn around or under text do not hide it. Filled areas can.
          if (/fill/i.test(paint)) fixed(op, box);
          else items.push({ op, box: { ...box, height: 0 }, movable: false });
        }
        if (clipping) {
          const straight = near(state.matrix[1], 0) && near(state.matrix[2], 0) || near(state.matrix[0], 0) && near(state.matrix[3], 0);
          if (bounds && (!straight || !isBox(data, bounds))) state.clipped = true;
          state.clip = meet(state.clip, box);
          clipping = false;
        }
        break;
      }
      case "paintFormXObjectBegin": {
        save();
        if (args[0]) state.matrix = multiply(state.matrix, args[0] as Matrix);
        const edges = args[1] as number[] | null;
        if (edges) state.clip = meet(state.clip, boxOf(state.matrix, edges[0], edges[1], edges[2], edges[3]));
        break;
      }
      case "paintFormXObjectEnd": restore(); break;
      case "beginGroup": {
        const group = args[0] as { smask?: unknown }, apart = !!group.smask || state.alpha < 1 || !state.plain;
        save();
        groups.push(apart);
        if (group.smask) masks++;
        if (apart) together++;
        break;
      }
      case "endGroup":
        if ((args[0] as { smask?: unknown }).smask) masks--;
        if (groups.pop()) together--;
        restore();
        break;
      case "beginAnnotation": {
        save();
        together++;
        const edges = args[1] as number[];
        state = { ...state, matrix: multiply(multiply(view, args[2] as Matrix), args[3] as Matrix), clip: page, clipped: false };
        if (edges) { drawings = true; fixed(op, boxOf(view, edges[0], edges[1], edges[2], edges[3])); }
        break;
      }
      case "endAnnotation": together--; restore(); break;
      case "shadingFill": case "rawFillPath": if (shown) { drawings = true; fixed(op, state.clip); } break;
      case "paintImageMaskXObject": case "paintSolidColorImageMask": case "paintInlineImageXObject": if (shown) { drawings = true; fixed(op, boxOf(state.matrix, 0, 0, 1, 1)); } break;
      case "paintImageMaskXObjectGroup": case "paintImageMaskXObjectRepeat": case "paintInlineImageXObjectGroup": case "paintImageXObjectRepeat": if (shown) { drawings = true; fixed(op, state.clip); } break;
      case "paintImageXObject": {
        if (!shown) break;
        // PDF pictures stand on the bottom of their square, so turn it over.
        const matrix = multiply(state.matrix, [1, 0, 0, -1, 0, 1]), box = boxOf(matrix, 0, 0, 1, 1), visible = meet(box, state.clip);
        const whole = near(visible.width, box.width, 1) && near(visible.height, box.height, 1), upright = matrix[0] > 0 && matrix[3] > 0 && near(matrix[1], 0) && near(matrix[2], 0);
        const square = near(matrix[0] * matrix[2] + matrix[1] * matrix[3], 0, Math.hypot(matrix[0], matrix[1]) * Math.hypot(matrix[2], matrix[3]) * 0.02);
        const movable = square && box.width > 3 && box.height > 3 && visible.width > 1 && visible.height > 1 && (whole || upright) && !state.clipped && state.plain && !together;
        items.push({ op, box: visible, movable, picture: { op, image: args[0] as string, matrix, alpha: state.alpha, ...(whole ? {} : { clip: visible }) } });
        break;
      }
    }
  }
  // Going back from the last step: whatever something fixed is drawn over has to stay fixed below it.
  // This also keeps text that someone covered up from coming back.
  const above: Box[] = [];
  for (const item of items.toReversed()) {
    if (item.movable) for (const box of above) {
      const over = meet(item.box, box);
      if (over.width <= 1 || over.height <= (item.pieces ? item.box.height * 0.5 : 1)) continue;
      item.movable = false;
      break;
    }
    if (!item.movable && item.box.height) above.push(item.box);
  }
  const free = items.filter(({ movable }) => movable), pictures = items.filter(({ picture }) => picture);
  return {
    words: items.flatMap(({ pieces = [] }) => pieces),
    pieces: free.flatMap(({ pieces }) => pieces ?? []), pictures: free.flatMap(({ picture }) => picture ?? []),
    fixedText: items.filter(({ movable, pieces }) => pieces && !movable).length, hiddenText,
    covered: Math.min(1, pictures.reduce((sum, { box }) => sum + box.width * box.height, 0) / (size.width * size.height)), drawings,
  };
}

/** A line of text, which can hold several looks. */
export type Line = { pieces: Piece[]; x: number; y: number; width: number; size: number };
export type Paragraph = { lines: Line[]; angle: number; align: "left" | "center" | "right"; /** Distance between baselines. */ leading: number; ops: number[]; order: number };

const endOf = (line: { x: number; width: number }) => line.x + line.width;
function linesIn(pieces: Piece[]): Line[] {
  const rows: Piece[][] = [];
  for (const piece of [...pieces].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.findLast((items) => Math.abs(items[0].y - piece.y) < piece.size * 0.15 && near(items[0].size, piece.size, piece.size * 0.06));
    if (row) row.push(piece);
    else rows.push([piece]);
  }
  return rows.flatMap((row) => {
    const lines: Line[] = [];
    for (const piece of row.sort((a, b) => a.x - b.x)) {
      const line = lines.at(-1), last = line?.pieces.at(-1), gap = line ? piece.x - endOf(line) : 0;
      if (!line || !last || gap > piece.size * 0.9 || gap < -piece.size * 0.5) {
        lines.push({ pieces: [piece], x: piece.x, y: piece.y, width: piece.width, size: piece.size });
        continue;
      }
      const spaced = gap > piece.size * 0.16 && !last.text.endsWith(" ") && !piece.text.startsWith(" ");
      line.pieces.push(spaced ? { ...piece, text: ` ${piece.text}` } : piece);
      line.width = Math.max(line.width, endOf(piece) - line.x);
    }
    return lines;
  });
}
/** The look most of a line has. */
export function mainPiece(lines: Line[]) {
  const counts = new Map<string, { piece: Piece; letters: number }>();
  for (const { pieces } of lines) for (const piece of pieces) {
    const key = [piece.font, piece.color, piece.bold, piece.italic].join("|"), found = counts.get(key);
    if (found) found.letters += piece.text.length;
    else counts.set(key, { piece, letters: piece.text.length });
  }
  return [...counts.values()].reduce((best, item) => item.letters > best.letters ? item : best).piece;
}
/** Put lines that belong together into one paragraph, so they can be edited as one. */
export function paragraphs(pieces: Piece[]): Paragraph[] {
  const turned = new Map<number, Piece[]>();
  for (const piece of pieces) {
    const angle = Math.round(piece.angle);
    turned.set(angle, [...(turned.get(angle) ?? []), piece]);
  }
  const found: Paragraph[] = [];
  for (const items of turned.values()) {
    const open: Paragraph[] = [];
    for (const line of linesIn(items)) {
      const { size } = line, look = mainPiece([line]);
      const above = open.findLast((paragraph) => {
        const last = paragraph.lines.at(-1)!, gap = line.y - last.y, main = mainPiece([last]);
        if (gap < size * 0.9 || gap > size * 1.9 || !near(last.size, size, size * 0.06)) return false;
        if (paragraph.lines.length > 1 && !near(gap, paragraph.leading, size * 0.12)) return false;
        if (main.font !== look.font || main.color !== look.color || main.alpha !== look.alpha) return false;
        // A list item or a number starts its own paragraph.
        if (/^\s*(?:[•◦▪‣·–-]|\d{1,3}[.)])\s/.test(line.pieces.map(({ text }) => text).join(""))) return false;
        const left = near(last.x, line.x, size * 0.2), center = near(last.x + last.width / 2, line.x + line.width / 2, size * 0.25), right = near(endOf(last), endOf(line), size * 0.2);
        if (paragraph.lines.length === 1) {
          if (!left && !center && !right) return false;
          paragraph.align = left ? "left" : center ? "center" : "right";
          paragraph.leading = gap;
          return true;
        }
        return paragraph.align === "left" ? left : paragraph.align === "center" ? center : right;
      });
      const ops = line.pieces.map(({ op }) => op);
      if (above) { above.lines.push(line); above.ops.push(...ops); above.order = Math.min(above.order, ...ops); }
      else open.push({ lines: [line], angle: line.pieces[0].angle, align: "left", leading: size * 1.2, ops, order: Math.min(...ops) });
    }
    found.push(...open);
  }
  return found.sort((a, b) => a.order - b.order);
}
/** Split a paragraph's lines into text that wraps by itself and text that starts a new line on purpose. */
export function breaksIn({ lines }: Paragraph): ("\n" | " ")[] {
  const widest = Math.max(...lines.map(({ width }) => width));
  return lines.slice(1).map((next, index) => {
    const before = lines[index], words = next.pieces.map(({ text }) => text).join("").trim(), [first] = words.split(" ");
    // The next word would have fit, so someone ended the line here.
    return before.width + (first.length + 1) / Math.max(1, words.length) * next.width < widest * 0.98 ? "\n" : " ";
  });
}

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
/** The family a PDF font belongs to, such as "Lora" for "ABCDEF+Lora-BoldItalic". */
export function familyOf(name: string, known: string[]) {
  const own = name.replace(/^[A-Z]{6}\+/, ""), whole = plain(own);
  const same = known.filter((font) => whole.startsWith(plain(font))).sort((a, b) => b.length - a.length)[0];
  if (same) return same;
  if (/^times/.test(whole)) return known.includes("Times New Roman") ? "Times New Roman" : "Times";
  const bare = own.replace(/[-,_ ]?(?:regular|roman|book|medium|semi-?bold|demi-?bold|extra-?bold|bold|black|heavy|light|thin|italic|oblique|mt|ps|psmt|std|pro|\d+pt)+$/gi, "").replace(/[-,_]+$/, "") || own;
  return bare.replace(/([a-z])([A-Z])/g, "$1 $2");
}

/** Read a choice of pages such as "1-3, 7". Returns page numbers in order, or undefined when it makes no sense. */
export function pageRange(text: string, count: number): number[] | undefined {
  const pages = new Set<number>();
  for (const part of text.split(",")) {
    const match = /^\s*(\d+)\s*(?:[-–]\s*(\d*)\s*)?$/.exec(part);
    if (!match) return undefined;
    const from = Number(match[1]), to = match[2] === undefined ? from : match[2] ? Number(match[2]) : count;
    if (from < 1 || to < from || from > count) return undefined;
    for (let page = from; page <= Math.min(to, count); page++) pages.add(page);
  }
  return [...pages].sort((a, b) => a - b);
}
