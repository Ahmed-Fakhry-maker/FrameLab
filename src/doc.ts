// Flowing documents: their blocks, and every change typing can make to them. Where pages break is
// worked out from the result in docLayout.ts. No browser code, so Node checks use it directly.
import { parseShapes } from "./chart.ts";
import type { Shape } from "./chart.ts";
import { linkAddress } from "./paper.ts";

export type TextKind = "title" | "h1" | "h2" | "text" | "quote" | "bullet" | "number";
export const textKinds: TextKind[] = ["title", "h1", "h2", "text", "quote", "bullet", "number"];
export const kindNames: Record<TextKind, string> = {
  title: "Title", h1: "Heading", h2: "Subheading", text: "Paragraph", quote: "Quote", bullet: "Bulleted list", number: "Numbered list",
};
export type Marks = { b?: true; i?: true; u?: true; link?: string };
export type Span = Marks & { text: string };
export type TextBlock = { id: string; kind: TextKind; spans: Span[]; align?: "center" | "right" };
export type ImageBlock = { id: string; kind: "image"; /** `asset:<id>`. */ src: string; width: number; height: number; /** Percent of the text width. */ size: number; alt?: string };
export type BreakBlock = { id: string; kind: "break" };
/** A chart from a spreadsheet in this project. It keeps its last look when the spreadsheet is gone. */
export type ChartBlock = { id: string; kind: "chart"; sheet: string; chart: string; width: number; height: number; shapes: Shape[] };
export type Block = TextBlock | ImageBlock | BreakBlock | ChartBlock;
export type DocLook = {
  heading: string; body: string; ink: string;
  /** Height of body text in pixels. Everything else follows it. */
  size: number;
  margin: "narrow" | "normal" | "wide";
  numbers?: true;
};
export type Doc = { look: DocLook; blocks: Block[] };
/** A place in the text: which block, and how many characters into it. */
export type Point = { block: number; offset: number };
export type Range = { from: Point; to: Point };
export type Change = { blocks: Block[]; at: Point };

export const margins = { narrow: 56, normal: 88, wide: 128 } as const;
export const BLOCK_LIMIT = 5000;
export const newLook = (): DocLook => ({ heading: "Lora", body: "DM Sans", ink: "#26302b", size: 15, margin: "normal" });
export const isText = (block: Block | undefined): block is TextBlock => !!block && textKinds.includes(block.kind as TextKind);
export const textOf = (block: Block | undefined) => isText(block) ? block.spans.map(({ text }) => text).join("") : "";
export const lengthOf = (block: Block | undefined) => textOf(block).length;
const fresh = () => crypto.randomUUID();
export const textBlock = (kind: TextKind, text = "", id: string = fresh()): TextBlock => ({ id, kind, spans: text ? [{ text }] : [] });
export const newDoc = (): Doc => ({ look: newLook(), blocks: [textBlock("title"), textBlock("text")] });

const marksOf = ({ b, i, u, link }: Marks): Marks => ({ ...(b ? { b } : {}), ...(i ? { i } : {}), ...(u ? { u } : {}), ...(link ? { link } : {}) });
const same = (a: Marks, b: Marks) => !a.b === !b.b && !a.i === !b.i && !a.u === !b.u && a.link === b.link;
/** Drop empty pieces and join neighbors that look the same. */
export function joinSpans(spans: Span[]): Span[] {
  const joined: Span[] = [];
  for (const span of spans) {
    if (!span.text) continue;
    const last = joined.at(-1);
    if (last && same(last, span)) joined[joined.length - 1] = { ...last, text: last.text + span.text };
    else joined.push({ text: span.text, ...marksOf(span) });
  }
  return joined;
}
export function sliceSpans(spans: Span[], from: number, to = Infinity): Span[] {
  let at = 0;
  return spans.flatMap((span) => {
    const start = at;
    at += span.text.length;
    const text = span.text.slice(Math.max(0, from - start), Math.max(0, to - start));
    return text ? [{ ...span, text }] : [];
  });
}
/** The look new text takes at a place: that of the character before it. A link does not grow at its end. */
export function marksAt(block: Block | undefined, offset: number): Marks {
  if (!isText(block)) return {};
  const [before] = sliceSpans(block.spans, Math.max(0, offset - 1), Math.max(1, offset)), [after] = sliceSpans(block.spans, offset, offset + 1);
  const { link, ...marks } = marksOf(before ?? {});
  return offset > 0 && link && after?.link === link ? { ...marks, link } : marks;
}
export const ordered = ({ from, to }: Range): Range =>
  from.block < to.block || (from.block === to.block && from.offset <= to.offset) ? { from, to } : { from: to, to: from };
export const isCollapsed = ({ from, to }: Range) => from.block === to.block && from.offset === to.offset;

const put = (blocks: Block[], at: number, remove: number, ...added: Block[]) => [...blocks.slice(0, at), ...added, ...blocks.slice(at + remove)];
/** Someone can always type after the last block. */
const settle = (blocks: Block[]) => isText(blocks.at(-1)) ? blocks : [...blocks, textBlock("text")];

export function removeRange(blocks: Block[], range: Range): Change {
  const { from, to } = ordered(range), first = blocks[from.block], last = blocks[to.block];
  if (isCollapsed(range)) return { blocks, at: from };
  const head = isText(first) ? sliceSpans(first.spans, 0, from.offset) : [], tail = isText(last) ? sliceSpans(last.spans, to.offset) : [];
  const base = isText(first) ? first : isText(last) ? last : textBlock("text");
  // When everything before the cut is gone, what follows keeps its own kind.
  const keep = !head.length && from.block !== to.block && isText(last) && tail.length ? last : base;
  return { blocks: settle(put(blocks, from.block, to.block - from.block + 1, { ...keep, spans: joinSpans([...head, ...tail]) })), at: { block: from.block, offset: from.offset } };
}
/** Put words with one look at a place. Line breaks stay inside the block. */
export function insertText(blocks: Block[], range: Range, text: string, marks?: Marks): Change {
  const { from } = ordered(range), look = marks ?? (isCollapsed(range) ? marksAt(blocks[from.block], from.offset) : marksAt(blocks[from.block], from.offset + 1));
  const { blocks: cleared, at } = removeRange(blocks, range), block = cleared[at.block];
  if (!isText(block)) {
    const added = { ...textBlock("text"), spans: [{ text, ...look }] };
    return { blocks: put(cleared, at.block + 1, 0, added), at: { block: at.block + 1, offset: text.length } };
  }
  const spans = joinSpans([...sliceSpans(block.spans, 0, at.offset), { text, ...look }, ...sliceSpans(block.spans, at.offset)]);
  return { blocks: put(cleared, at.block, 1, { ...block, spans }), at: { block: at.block, offset: at.offset + text.length } };
}
/** What the Enter key does. */
export function splitBlock(blocks: Block[], range: Range): Change {
  const { blocks: cleared, at } = removeRange(blocks, range), block = cleared[at.block];
  if (!isText(block)) return { blocks: put(cleared, at.block + 1, 0, textBlock("text")), at: { block: at.block + 1, offset: 0 } };
  const isList = block.kind === "bullet" || block.kind === "number";
  // Enter on an empty list item ends the list.
  if (isList && !lengthOf(block)) return { blocks: put(cleared, at.block, 1, { ...block, kind: "text" }), at };
  const tail = sliceSpans(block.spans, at.offset), atStart = !at.offset && tail.length > 0, below = cleared[at.block + 1];
  // A new document has an empty paragraph waiting under its title.
  if (block.kind === "title" && !tail.length && isText(below) && below.kind === "text" && !lengthOf(below)) return { blocks: cleared, at: { block: at.block + 1, offset: 0 } };
  const next: TextBlock = { ...block, id: fresh(), spans: tail, kind: isList || block.kind === "quote" || tail.length ? block.kind : "text" };
  const head: TextBlock = { ...block, spans: sliceSpans(block.spans, 0, at.offset), ...(atStart && !isList ? { kind: "text" as const } : {}) };
  return { blocks: put(cleared, at.block, 1, head, next), at: { block: at.block + 1, offset: 0 } };
}
/** Backspace at the very start of a block. */
export function joinBackward(blocks: Block[], at: Point): Change {
  const block = blocks[at.block], before = blocks[at.block - 1];
  if (isText(block) && block.kind !== "text") return { blocks: put(blocks, at.block, 1, { ...block, kind: "text" }), at };
  if (!before) return { blocks, at };
  if (!isText(before)) return { blocks: put(blocks, at.block - 1, 1), at: { block: at.block - 1, offset: 0 } };
  if (!isText(block)) return { blocks, at };
  return removeRange(blocks, { from: { block: at.block - 1, offset: lengthOf(before) }, to: at });
}
/** Delete at the very end of a block. */
export function joinForward(blocks: Block[], at: Point): Change {
  const next = blocks[at.block + 1];
  if (!next) return { blocks, at };
  if (!isText(next)) return { blocks: settle(put(blocks, at.block + 1, 1)), at };
  return { ...removeRange(blocks, { from: at, to: { block: at.block + 1, offset: 0 } }), at };
}
export function removeBlock(blocks: Block[], index: number): Change {
  const next = settle(put(blocks, index, 1));
  return { blocks: next, at: { block: Math.min(index, next.length - 1), offset: 0 } };
}

/** The text blocks a range touches, with the part of each that is inside it. */
function* parts(blocks: Block[], range: Range) {
  const { from, to } = ordered(range);
  for (let index = from.block; index <= to.block; index++) {
    const block = blocks[index];
    if (isText(block)) yield { index, block, start: index === from.block ? from.offset : 0, end: index === to.block ? to.offset : lengthOf(block) };
  }
}
/** Whether every character in a range has a look. */
export function hasMark(blocks: Block[], range: Range, key: "b" | "i" | "u") {
  const spans = [...parts(blocks, range)].flatMap(({ block, start, end }) => sliceSpans(block.spans, start, end));
  return spans.length > 0 && spans.every((span) => span[key]);
}
export function setMarks(blocks: Block[], range: Range, marks: { [K in keyof Marks]: Marks[K] | undefined }): Block[] {
  const next = [...blocks];
  for (const { index, block, start, end } of parts(blocks, range)) next[index] = { ...block, spans: joinSpans([
    ...sliceSpans(block.spans, 0, start),
    ...sliceSpans(block.spans, start, end).map((span) => ({ text: span.text, ...marksOf({ ...span, ...marks } as Marks) })),
    ...sliceSpans(block.spans, end),
  ]) };
  return next;
}
export function changeBlocks(blocks: Block[], range: Range, change: Partial<Pick<TextBlock, "kind" | "align">>): Block[] {
  const next = [...blocks];
  for (const { index, block } of parts(blocks, range)) {
    const { align, ...rest } = { ...block, ...change };
    next[index] = { ...rest, ...(align ? { align } : {}) };
  }
  return next;
}
/** The link around a place, as a range that covers all of it. */
export function linkAt(blocks: Block[], { block: index, offset }: Point): { link: string; range: Range } | undefined {
  const block = blocks[index];
  if (!isText(block)) return undefined;
  let start = 0;
  for (const { text, link } of block.spans) {
    const end = start + text.length;
    if (link && offset >= start && offset <= end) return { link, range: { from: { block: index, offset: start }, to: { block: index, offset: end } } };
    start = end;
  }
  return undefined;
}

/** Put whole blocks at a place, such as a picture or something pasted. */
export function insertBlocks(blocks: Block[], range: Range, added: Block[]): Change {
  if (!added.length) return { blocks, at: ordered(range).from };
  const { blocks: cleared, at } = removeRange(blocks, range), block = cleared[at.block];
  const [only] = added;
  // A single pasted paragraph joins the sentence it lands in.
  if (added.length === 1 && isText(only) && isText(block) && (lengthOf(block) > 0 || only.kind === "text")) {
    const spans = joinSpans([...sliceSpans(block.spans, 0, at.offset), ...only.spans, ...sliceSpans(block.spans, at.offset)]);
    return { blocks: put(cleared, at.block, 1, { ...block, spans }), at: { block: at.block, offset: at.offset + lengthOf(only) } };
  }
  const items = added.map((item) => ({ ...item, id: fresh() }));
  if (!isText(block)) return { blocks: settle(put(cleared, at.block + 1, 0, ...items)), at: { block: at.block + items.length, offset: lengthOf(items.at(-1)) } };
  const head = { ...block, spans: sliceSpans(block.spans, 0, at.offset) }, tail: TextBlock = { ...block, id: fresh(), spans: sliceSpans(block.spans, at.offset) };
  const before = head.spans.length ? [head] : [], last = items.at(-1)!;
  // After a picture or a page break, carry on typing below it.
  const after = tail.spans.length ? [tail] : isText(last) ? [] : [textBlock("text", "", head.spans.length ? fresh() : block.id)];
  const next = settle(put(cleared, at.block, 1, ...before, ...items, ...after)), end = at.block + before.length + items.length - 1;
  return { blocks: next, at: isText(last) ? { block: end, offset: lengthOf(last) } : { block: Math.min(end + 1, next.length - 1), offset: 0 } };
}

/** The number in front of each numbered item. Counting starts again after anything else. */
export function listNumbers(blocks: Block[]): Map<string, number> {
  const numbers = new Map<string, number>();
  let count = 0;
  for (const block of blocks) {
    count = block.kind === "number" ? count + 1 : 0;
    if (count) numbers.set(block.id, count);
  }
  return numbers;
}
/** Headings in order, for moving around a long document. */
export const outline = (blocks: Block[]) => blocks.flatMap((block, index) =>
  isText(block) && ["title", "h1", "h2"].includes(block.kind) && textOf(block).trim() ? [{ index, kind: block.kind, text: textOf(block).trim() }] : []);

// Saved files

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const oneOf = <T extends string>(value: unknown, options: readonly T[]) => options.includes(value as T) ? value as T : undefined;
const asset = /^asset:[a-f0-9]{64}$/;
const size = (value: unknown) => typeof value === "number" && value >= 1 && value <= 20_000 ? value : undefined;
export function parseSpans(value: unknown): Span[] {
  if (!Array.isArray(value)) return [];
  return joinSpans(value.flatMap((span): Span[] => {
    if (!isObject(span) || typeof span.text !== "string") return [];
    const link = typeof span.link === "string" && span.link.length <= 2000 && linkAddress(span.link) ? span.link : undefined;
    return [{ text: span.text.replace(/\r\n?/g, "\n"), ...marksOf({ b: span.b === true || undefined, i: span.i === true || undefined, u: span.u === true || undefined, link }) }];
  }));
}
export function parseDoc(value: unknown): Doc {
  if (!isObject(value) || !Array.isArray(value.blocks) || value.blocks.length > BLOCK_LIMIT) throw new Error("Invalid document");
  const ids = new Set<string>(), look = isObject(value.look) ? value.look : {}, plain = newLook();
  const font = (name: unknown, other: string) => typeof name === "string" && name.trim() && name.length <= 80 ? name : other;
  const blocks = value.blocks.map((block: unknown): Block => {
    if (!isObject(block)) throw new Error("Invalid document");
    const id = typeof block.id === "string" && block.id && block.id.length <= 100 && !ids.has(block.id) ? block.id : fresh();
    ids.add(id);
    const kind = oneOf(block.kind, textKinds);
    if (kind) {
      const align = oneOf(block.align, ["center", "right"] as const);
      return { id, kind, spans: parseSpans(block.spans), ...(align ? { align } : {}) };
    }
    if (block.kind === "break") return { id, kind: "break" };
    const width = size(block.width), height = size(block.height);
    if (block.kind === "image" && typeof block.src === "string" && asset.test(block.src) && width && height)
      return { id, kind: "image", src: block.src, width, height, size: Math.max(10, Math.min(100, Number(block.size) || 100)), ...(typeof block.alt === "string" && block.alt ? { alt: block.alt.slice(0, 500) } : {}) };
    if (block.kind === "chart" && typeof block.sheet === "string" && typeof block.chart === "string" && width && height)
      return { id, kind: "chart", sheet: block.sheet.slice(0, 100), chart: block.chart.slice(0, 100), width, height, shapes: parseShapes(block.shapes) };
    throw new Error("Unsupported block");
  });
  return {
    look: {
      heading: font(look.heading, plain.heading), body: font(look.body, plain.body),
      ink: typeof look.ink === "string" && /^#[0-9a-f]{6}$/i.test(look.ink) ? look.ink : plain.ink,
      size: typeof look.size === "number" ? Math.max(9, Math.min(28, look.size)) : plain.size,
      margin: oneOf(look.margin, ["narrow", "normal", "wide"] as const) ?? plain.margin, ...(look.numbers === true ? { numbers: true } : {}),
    },
    blocks: settle(blocks),
  };
}
export const readDoc = (json: string | null) => json ? parseDoc(JSON.parse(json)) : newDoc();
export const writeDoc = (doc: Doc) => JSON.stringify(doc);
