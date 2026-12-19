// Copying document text to other programs, and reading text copied from them.
import { hasAsset } from "./assets.ts";
import { isText, listNumbers, lengthOf, newLook, ordered, parseDoc, sliceSpans, textBlock, textOf } from "./doc.ts";
import type { Block, Marks, Range, Span, TextBlock, TextKind } from "./doc.ts";
import { linkAddress } from "./paper.ts";

const OWN = "application/x-framelab-document";
const escape = (text: string) => text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`).replaceAll("\n", "<br>");
const tags: Record<TextKind, string> = { title: "h1", h1: "h2", h2: "h3", text: "p", quote: "blockquote", bullet: "li", number: "li" };

/** The blocks inside a range, with the first and last cut to it. */
export function selected(blocks: Block[], range: Range): Block[] {
  const { from, to } = ordered(range);
  return blocks.slice(from.block, to.block + 1).map((block, index) => isText(block) ? {
    ...block, spans: sliceSpans(block.spans, index ? 0 : from.offset, from.block + index === to.block ? to.offset : lengthOf(block)),
  } : block);
}
export function copyBlocks(data: DataTransfer, blocks: Block[]) {
  const numbers = listNumbers(blocks);
  data.setData("text/plain", blocks.filter(isText).map((block) =>
    `${block.kind === "bullet" ? "• " : numbers.has(block.id) ? `${numbers.get(block.id)}. ` : ""}${textOf(block)}`).join("\n"));
  const words = ({ text, b, i, u, link }: Span) => {
    let html = escape(text);
    if (b) html = `<b>${html}</b>`;
    if (i) html = `<i>${html}</i>`;
    if (u) html = `<u>${html}</u>`;
    return link ? `<a href="${escape(linkAddress(link) ?? "")}">${html}</a>` : html;
  };
  let html = "", open = "";
  for (const block of blocks) {
    if (!isText(block)) continue;
    const list = block.kind === "bullet" ? "ul" : block.kind === "number" ? "ol" : "";
    if (list !== open) html += `${open && `</${open}>`}${list && `<${list}>`}`;
    open = list;
    html += `<${tags[block.kind]}>${block.spans.map(words).join("")}</${tags[block.kind]}>`;
  }
  data.setData("text/html", html + (open && `</${open}>`));
  data.setData(OWN, JSON.stringify(blocks));
}

const kinds: Record<string, TextKind> = { H1: "h1", H2: "h2", H3: "h2", H4: "h2", H5: "h2", H6: "h2", BLOCKQUOTE: "quote" };
const parts = new Set(["P", "DIV", "LI", "UL", "OL", "TABLE", "TR", "SECTION", "ARTICLE", "HEADER", "FOOTER", "MAIN", "PRE", "DL", "DT", "DD", "FIGURE", "FIGCAPTION", ...Object.keys(kinds)]);
/** Read a web page or a word processor's text, keeping only what a document here can show. */
function readHtml(html: string): TextBlock[] {
  const blocks: TextBlock[] = [], page = new DOMParser().parseFromString(html, "text/html");
  let block: TextBlock | undefined;
  const add = (text: string, marks: Marks, kind: TextKind) => {
    if (!block) blocks.push(block = textBlock(kind));
    block.spans.push({ text, ...marks });
  };
  const visit = (node: Node, marks: Marks, kind: TextKind, exact: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) {
      let text = node.nodeValue ?? "";
      if (!exact) {
        text = text.replace(/[ \t\r\n]+/g, " ");
        if (!block || /\s$/.test(block.spans.at(-1)?.text ?? " ")) text = text.trimStart();
      }
      if (text) add(text, marks, kind);
      return;
    }
    if (!(node instanceof Element) || ["SCRIPT", "STYLE", "TITLE", "META", "TEMPLATE"].includes(node.tagName)) return;
    const { tagName: tag } = node, style = (node as HTMLElement).style;
    if (tag === "BR") { if (block) add("\n", marks, kind); return; }
    const weight = style?.fontWeight, next = { ...marks };
    if (["B", "STRONG"].includes(tag) ? weight !== "normal" : weight === "bold" || Number(weight) >= 600) next.b = true;
    if (["I", "EM"].includes(tag) || style?.fontStyle === "italic") next.i = true;
    if (tag === "U" || style?.textDecorationLine?.includes("underline") || style?.textDecoration?.includes("underline")) next.u = true;
    const link = tag === "A" && linkAddress(node.getAttribute("href") ?? "");
    if (link) { next.link = link; delete next.u; }
    const own = tag === "LI" ? node.parentElement?.tagName === "OL" ? "number" : "bullet" : kinds[tag] ?? (tag === "P" && kind !== "quote" ? kind === "bullet" || kind === "number" ? kind : "text" : kind);
    if (parts.has(tag)) block = undefined;
    // Bold headings are already bold here.
    if (own === "h1" || own === "h2") delete next.b;
    for (const child of node.childNodes) visit(child, next, own, exact || tag === "PRE" || /pre/.test(style?.whiteSpace ?? ""));
    if (parts.has(tag)) block = undefined;
    if ((tag === "TD" || tag === "TH") && node.nextElementSibling) add("\t", {}, kind);
  };
  visit(page.body, {}, "text", false);
  for (const item of blocks) {
    const last = item.spans.at(-1);
    if (last) last.text = last.text.trimEnd();
  }
  return blocks;
}
/** What was pasted, as blocks. Empty when there is nothing a document can use. */
export function pastedBlocks(data: DataTransfer, plain = false): Block[] {
  try {
    const own = !plain && data.getData(OWN);
    if (own) {
      const pasted = JSON.parse(own) as unknown[], { blocks } = parseDoc({ look: newLook(), blocks: pasted });
      // Reading adds an empty line after a picture at the end. The document adds its own when it needs one.
      return blocks.slice(0, pasted.length).filter((block) => block.kind !== "image" || hasAsset(block.src));
    }
    const html = !plain && data.getData("text/html");
    const found = html ? readHtml(html) : [];
    const blocks = found.length ? found : data.getData("text/plain").replace(/\r\n?/g, "\n").replace(/\n+$/, "").split(/\n/).map((line) => textBlock("text", line));
    return parseDoc({ look: newLook(), blocks: blocks.filter(lengthOf) }).blocks.filter(lengthOf);
  } catch { return []; }
}
