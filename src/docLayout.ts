// Where a document's lines and pages break. The browser lays the text out around invisible gaps
// between pages. The editor shows that layout, and exports read the same lines back from it, so
// both always agree.
import { hydrate } from "./assets.ts";
import { chartSvg } from "./chart.ts";
import { BASELINE, chartGroup } from "./chartLayers.ts";
import { isText, listNumbers, margins, readDoc } from "./doc.ts";
import type { Block, Doc, DocLook, Marks, TextBlock } from "./doc.ts";
import { loadFonts } from "./fonts.ts";
import { linkAddress } from "./paper.ts";
import type { Box } from "./paper.ts";
import type { Layer, Page } from "./schema.ts";

/** Space between pages on screen. */
export const PAGE_GAP = 28;
export type PrintPage = Page & { links?: { box: Box; address: string }[]; /** What each part of a CV shows, by field. */ spots?: { box: Box; field: string }[] };

export function measures({ width, height }: Pick<Page, "width" | "height">, look: DocLook) {
  const margin = Math.min(margins[look.margin], width / 4, height / 4);
  return { margin, inner: width - margin * 2, tall: height - margin * 2, stride: height + PAGE_GAP };
}
type Measures = ReturnType<typeof measures>;

const drawn = new WeakMap<Element, string>();
const HEADINGS = new Set(["title", "h1", "h2"]);
const pictures = new Map<string, string>();
const pictureUrl = (src: string) => {
  let url = pictures.get(src);
  if (!url) pictures.set(src, url = String(hydrate(JSON.stringify({ objects: [{ type: "Image", src }] })).objects[0].src));
  return url;
};
function fill(element: HTMLElement, block: Block, { inner, tall }: Measures) {
  element.replaceChildren();
  element.className = `doc-block doc-${block.kind}`;
  element.dataset.block = block.id;
  element.style.textAlign = "";
  if (isText(block)) {
    element.style.textAlign = block.align ?? "";
    for (const { text, b, i, u, link } of block.spans) {
      const span = document.createElement("span");
      span.textContent = text;
      if (b) span.style.fontWeight = "700";
      if (i) span.style.fontStyle = "italic";
      if (u || link) span.style.textDecoration = "underline";
      if (link) { span.className = "doc-link"; span.title = link; }
      element.append(span);
    }
    // An empty line needs something in it to have a height and hold the cursor.
    if (!block.spans.length || block.spans.at(-1)!.text.endsWith("\n")) element.append(document.createElement("br"));
    element.toggleAttribute("data-empty", !block.spans.length);
    return;
  }
  element.contentEditable = "false";
  if (block.kind === "break") return;
  const scale = block.kind === "image"
    ? Math.min(inner * block.size / 100 / block.width, tall / block.height) : Math.min(1, inner / block.width, tall / block.height);
  const size = { width: block.width * scale, height: block.height * scale };
  if (block.kind === "image") {
    const image = document.createElement("img");
    image.src = pictureUrl(block.src);
    image.alt = block.alt ?? "";
    image.draggable = false;
    element.append(image);
  } else element.innerHTML = chartSvg(block.shapes, "Chart");
  const shown = element.firstElementChild as HTMLElement;
  Object.assign(shown.style, { width: `${size.width}px`, height: `${size.height}px` });
}
/** Make the page match the blocks, touching only the ones that changed. */
export function renderBlocks(root: HTMLElement, doc: Doc, size: Measures) {
  const numbers = listNumbers(doc.blocks), known = new Map<string, HTMLElement>();
  for (const child of [...root.children] as HTMLElement[]) {
    const id = child.dataset.block;
    if (id && !known.has(id)) known.set(id, child);
    else child.remove();
  }
  for (const node of [...root.childNodes]) if (node.nodeType !== Node.ELEMENT_NODE) node.remove();
  doc.blocks.forEach((block, index) => {
    let element = known.get(block.id);
    known.delete(block.id);
    if (element && element.isContentEditable !== isText(block) && root.isContentEditable) { element.remove(); element = undefined; }
    element ??= document.createElement("div");
    const key = JSON.stringify(isText(block) ? block : [block, size.inner, size.tall]);
    if (drawn.get(element) !== key) { fill(element, block, size); drawn.set(element, key); }
    const marker = block.kind === "bullet" ? "•" : numbers.has(block.id) ? `${numbers.get(block.id)}.` : "";
    if ((element.dataset.marker ?? "") !== marker) { if (marker) element.dataset.marker = marker; else delete element.dataset.marker; }
    if (root.children[index] !== element) root.insertBefore(element, root.children[index] ?? null);
  });
  for (const element of known.values()) element.remove();
}
/** Forget what a block looked like, after the browser changed it by itself. */
export const touched = (element: Element) => drawn.delete(element);

export function styleFlow(flow: HTMLElement, { look }: Doc, { inner }: Measures) {
  flow.style.width = `${inner}px`;
  flow.style.setProperty("--doc-size", `${look.size}px`);
  flow.style.setProperty("--doc-body", `"${look.body.replace(/["\\]/g, "")}"`);
  flow.style.setProperty("--doc-heading", `"${look.heading.replace(/["\\]/g, "")}"`);
  flow.style.color = look.ink;
}

/** The first line of a block, which can be lower than the block when a page ends in between. */
function firstLine(element: Element) {
  const child = element.querySelector("span, br, img, svg");
  if (!child) return element.getBoundingClientRect();
  return child.getClientRects()[0] ?? element.getBoundingClientRect();
}
/** Break the text into pages. `gaps` holds the spacers and comes before `root`. Returns the number of pages. */
export function paginate(gaps: HTMLElement, root: HTMLElement, { tall, stride }: Measures, scale = 1): number {
  const blocks = [...root.children] as HTMLElement[];
  for (const block of blocks) { block.style.paddingTop = ""; block.style.height = ""; }
  const need = (count: number) => {
    while (gaps.children.length < count * 2) {
      const page = document.createElement("div"), gap = document.createElement("div");
      page.className = "doc-fill";
      gap.className = "doc-gap";
      gaps.append(page, gap);
    }
    [...gaps.children].forEach((child, index) => { (child as HTMLElement).style.height = `${index % 2 ? stride - tall : tall}px`; });
  };
  const origin = () => gaps.getBoundingClientRect().top;
  const pageOf = (top: number) => Math.floor(((top - origin()) / scale + 0.5) / stride);
  const lastPage = () => Math.max(0, pageOf(root.getBoundingClientRect().bottom - 1 * scale));
  const settle = () => { for (let tries = 0; tries < 50; tries++) { const pages = lastPage() + 2; if (gaps.children.length >= pages * 2) return; need(pages); } };
  need(Math.max(2, gaps.children.length / 2));
  settle();
  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index], kind = block.className.slice(14);
    if (kind === "break") {
      const top = block.getBoundingClientRect().top, page = pageOf(top);
      block.style.height = `${Math.max(1, (page + 1) * stride - (top - origin()) / scale)}px`;
      settle();
    } else if (HEADINGS.has(kind)) {
      // A heading at the foot of a page moves on with the text it introduces.
      let next = index + 1;
      while (next < blocks.length && HEADINGS.has(blocks[next].className.slice(14))) next++;
      const start = firstLine(block).top, page = pageOf(start);
      const follows = blocks[next] && blocks[next].className.slice(14) !== "break";
      if (follows && pageOf(firstLine(blocks[next]).top) > page && (start - origin()) / scale - page * stride > 1) {
        const box = block.getBoundingClientRect();
        block.style.paddingTop = `${(page + 1) * stride - (box.top - origin()) / scale}px`;
        settle();
      }
      index = next - 1;
    }
  }
  settle();
  return lastPage() + 1;
}

type Char = { text: string; marks: Marks };
type Line = { page: number; top: number; left: number; right: number; chars: Char[] };
/** Read back the lines the browser made of a text block. */
function linesOf(element: HTMLElement, block: TextBlock, stride: number): Line[] {
  const lines: Line[] = [], range = document.createRange(), height = parseFloat(getComputedStyle(element).lineHeight);
  let line: Line | undefined, forced = false;
  const place = (rect: DOMRect, text: string, marks: Marks) => {
    if (!line || forced || Math.abs(rect.top - line.top) > height / 2) {
      lines.push(line = { page: Math.floor((rect.top + 0.5) / stride), top: rect.top, left: rect.left, right: rect.right, chars: [] });
      forced = false;
    }
    for (const char of text) line.chars.push({ text: char, marks });
    if (text.trim()) line.right = rect.right;
  };
  [...element.querySelectorAll("span")].forEach((span, index) => {
    const node = span.firstChild as Text | null, { text: _, ...marks } = block.spans[index] ?? { text: "" };
    if (!node) return;
    for (const match of node.data.matchAll(/\n|[^\S\n]+|\S+/g)) {
      const [word] = match, start = match.index;
      if (word === "\n") { if (forced && line) lines.push(line = { ...line, top: line.top + height, chars: [] }); forced = true; continue; }
      range.setStart(node, start);
      range.setEnd(node, start + word.length);
      const rects = range.getClientRects();
      if (rects.length === 1) { place(rects[0], word, marks); continue; }
      // A long word, or one after a hyphen, can continue on the next line.
      let at = start;
      for (const char of word) {
        range.setStart(node, at);
        range.setEnd(node, at += char.length);
        const rect = range.getBoundingClientRect();
        // Spaces at the end of a line hang past it and need no place of their own.
        if (rect.width || !/\s/.test(char)) place(rect, char, marks);
      }
    }
  });
  return lines;
}

const styleFrom = ({ b, i, u, link }: Marks) => ({ ...(b ? { fontWeight: "bold" } : {}), ...(i ? { fontStyle: "italic" } : {}), ...(u || link ? { underline: true } : {}) });
/** Fabric measures letters a little differently, so boxes get spare width and lines never wrap again. */
const SPARE = 80;
function textLayer(lines: Line[], text: { id: string; left: number; width: number; size: number; font: string; weight: string; slant: string; ink: string; height: number; ascent: number; align?: string }): Layer {
  const styles: Record<number, Record<number, object>> = {};
  const words = lines.map(({ chars }, row) => {
    while (chars.length && /\s/.test(chars.at(-1)!.text)) chars.pop();
    chars.forEach(({ marks }, column) => {
      const style = styleFrom(marks);
      if (Object.keys(style).length) (styles[row] ??= {})[column] = style;
    });
    return chars.map((char) => char.text).join("");
  });
  const align = text.align ?? "left", shift = align === "left" ? 0 : align === "center" ? SPARE / 2 : SPARE;
  return {
    type: "Textbox", id: text.id, text: words.join("\n"), originX: "left", originY: "top", left: text.left - shift, top: lines[0].top + text.ascent - text.size * BASELINE,
    width: text.width + SPARE, fontSize: text.size, fontFamily: text.font, fontWeight: text.weight, fontStyle: text.slant, fill: text.ink, textAlign: align,
    lineHeight: text.height / (text.size * 1.13), styles,
  };
}

/** Wait for the pictures inside an element, so their sizes and pixels are final. */
const ready = (element: HTMLElement) => Promise.all([...element.querySelectorAll("img")].map((image) => image.decode().catch(() => {})));

/** Lay a document out on its pages, as artboards that every export already understands. */
export async function layoutDoc(page: Page): Promise<PrintPage[]> {
  const doc = readDoc(page.json), size = measures(page, doc.look), { margin, stride } = size;
  await loadFonts([doc.look.heading, doc.look.body, "DM Sans"]);
  const host = document.createElement("div"), flow = document.createElement("div"), gaps = document.createElement("div"), root = document.createElement("div");
  host.className = "doc-host";
  host.setAttribute("aria-hidden", "true");
  flow.className = "doc-flow";
  root.className = "doc-text";
  flow.append(gaps, root);
  host.append(flow);
  document.body.append(host);
  try {
    styleFlow(flow, doc, size);
    renderBlocks(root, doc, size);
    await ready(root);
    const count = paginate(gaps, root, size), bounds = flow.getBoundingClientRect();
    const layers: Layer[][] = Array.from({ length: count }, () => []), links: { box: Box; address: string }[][] = layers.map(() => []);
    const ascents = new Map<string, number>();
    /** How far the baseline is under the top of the letters' box. */
    const ascentOf = (element: HTMLElement) => {
      let ascent = ascents.get(element.className);
      if (ascent === undefined) {
        const probe = element.cloneNode() as HTMLElement, letter = document.createElement("span"), foot = document.createElement("span");
        letter.textContent = "x";
        foot.style.cssText = "display:inline-block;width:0;height:0";
        probe.append(letter, foot);
        root.append(probe);
        ascent = foot.getBoundingClientRect().bottom - letter.getClientRects()[0].top;
        probe.remove();
        ascents.set(element.className, ascent);
      }
      return ascent;
    };
    const elements = [...root.children] as HTMLElement[];
    doc.blocks.forEach((block, index) => {
      const element = elements[index];
      if (block.kind === "break") return;
      if (!isText(block)) {
        const box = element.firstElementChild!.getBoundingClientRect(), at = Math.min(count - 1, Math.floor((box.top - bounds.top + 0.5) / stride));
        const left = box.left - bounds.left + margin, top = box.top - bounds.top - at * stride + margin, scale = box.width / block.width;
        if (block.kind === "image") layers[at].push({ type: "Image", id: block.id, src: block.src, originX: "left", originY: "top", left, top, width: block.width, height: block.height, scaleX: scale, scaleY: scale });
        else {
          const group = chartGroup(block.shapes, "Chart");
          group.set({ left, top, scaleX: scale, scaleY: scale });
          layers[at].push(group.toObject() as unknown as Layer);
        }
        return;
      }
      const found = linesOf(element, block, stride).map((line) => ({ ...line, top: line.top - bounds.top, page: Math.min(count - 1, Math.max(0, Math.floor((line.top - bounds.top + 0.5) / stride))) }));
      if (!found.length) return;
      const style = getComputedStyle(element), box = element.getBoundingClientRect(), indent = parseFloat(style.paddingLeft);
      const look = {
        size: parseFloat(style.fontSize), height: parseFloat(style.lineHeight), font: style.fontFamily.split(",")[0].replace(/["']/g, "").trim(),
        weight: Number(style.fontWeight) >= 600 ? "bold" : "normal", slant: style.fontStyle === "italic" ? "italic" : "normal", ink: doc.look.ink, ascent: ascentOf(element),
      };
      const left = box.left - bounds.left + margin + indent, width = box.width - indent;
      const marker = element.dataset.marker;
      for (let at = 0; at < count; at++) {
        const lines = found.filter((line) => line.page === at).map((line) => ({ ...line, top: line.top - at * stride + margin }));
        if (!lines.length) continue;
        if (marker && at === found[0].page) layers[at].push(textLayer([{ ...lines[0], chars: [...marker].map((text) => ({ text, marks: {} })) }],
          { ...look, id: `${block.id}-mark`, left: left - indent, width: indent - look.size * 0.5, align: "right" }));
        layers[at].push(textLayer(lines, { ...look, id: `${block.id}-${at}`, left, width, align: block.align }));
      }
      element.querySelectorAll<HTMLElement>(".doc-link").forEach((link) => {
        const address = linkAddress(link.title);
        if (address) for (const rect of link.getClientRects()) {
          const top = rect.top - bounds.top, at = Math.min(count - 1, Math.floor((top + 0.5) / stride));
          links[at].push({ address, box: { left: rect.left - bounds.left + margin, top: top - at * stride + margin, width: rect.width, height: rect.height } });
        }
      });
    });
    return layers.map((objects, index) => {
      if (doc.look.numbers) objects.push({
        type: "Textbox", id: `number-${index}`, text: String(index + 1), originX: "left", originY: "top", left: 0, top: page.height - margin / 2 - 7, width: page.width,
        fontSize: 12, fontFamily: doc.look.body, fill: doc.look.ink, textAlign: "center",
      });
      return {
        id: index ? `${page.id}-${index + 1}` : page.id, type: "artboard" as const, name: count > 1 ? `${page.name} ${index + 1}` : page.name,
        width: page.width, height: page.height, json: JSON.stringify({ objects, background: "#ffffff" }), links: links[index],
      };
    });
  } finally { host.remove(); }
}
