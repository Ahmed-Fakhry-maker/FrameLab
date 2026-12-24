// Reads the words of a Word file, in order, with the looks that say what each line is. A .docx is a zip
// of XML files. No browser code: Node and browsers both unpack it themselves.
import type { Line } from "./cvImport.ts";
import type { Span } from "./doc.ts";
import type { ListKind } from "./schema.ts";

/** `old`: the older .doc format, or a file with a password. `damaged`: anything else that cannot be read. */
export class DocxError extends Error { readonly kind: "old" | "damaged"; constructor(kind: "old" | "damaged") { super(kind); this.kind = kind; } }
const MOST = 60_000_000;

/** The files in a zip that are wanted, as text. */
async function unzip(bytes: Uint8Array<ArrayBuffer>, wanted: RegExp): Promise<Map<string, string>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), files = new Map<string, string>();
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new DocxError("damaged");
  let total = 0;
  for (let index = view.getUint16(end + 10, true), at = view.getUint32(end + 16, true); index > 0; index--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new DocxError("damaged");
    const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), name = view.getUint16(at + 28, true), start = view.getUint32(at + 42, true);
    const title = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name));
    at += 46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (!wanted.test(title)) continue;
    const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true), packed = bytes.subarray(from, from + size);
    if (method !== 0 && method !== 8) throw new DocxError("damaged");
    // Count as it unpacks, so a small file cannot fill the memory.
    const parts: Uint8Array<ArrayBuffer>[] = [], reader = (method ? new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw")) : new Blob([packed]).stream()).getReader();
    for (let step = await reader.read(); !step.done; step = await reader.read()) {
      total += step.value.length;
      if (total > MOST) { void reader.cancel(); throw new DocxError("damaged"); }
      parts.push(step.value as Uint8Array<ArrayBuffer>);
    }
    files.set(title, await new Blob(parts).text());
  }
  return files;
}

type Node = { name: string; at: Record<string, string>; kids: (Node | string)[] };
const plain: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescaped = (text: string) => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, number, hex, name) => {
  const code = number ? Number(number) : hex ? parseInt(hex, 16) : undefined;
  return code === undefined ? plain[name] ?? all : code <= 0x10ffff ? String.fromCodePoint(code) : "";
});
/** Just enough XML for the files Word writes. */
function parseXml(xml: string): Node {
  const root: Node = { name: "", at: {}, kids: [] }, open = [root], pattern = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!(?:[^>]*)>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (const [, data, end, name, attributes, self, text] of xml.matchAll(pattern)) {
    const top = open.at(-1)!;
    if (end) { if (open.length > 1) open.pop(); }
    else if (name) {
      const node: Node = { name, at: {}, kids: [] };
      for (const [, key, one, two] of (attributes ?? "").matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.at[key] = unescaped(one ?? two ?? "");
      top.kids.push(node);
      if (!self) open.push(node);
    } else if (data !== undefined || text) top.kids.push(data ?? unescaped(text));
  }
  return root;
}
const nodes = (node: Node | undefined) => (node?.kids ?? []).filter((kid): kid is Node => typeof kid !== "string");
const child = (node: Node | undefined, name: string) => nodes(node).find((kid) => kid.name === name);
const value = (node: Node | undefined, name: string) => child(node, name)?.at["w:val"];
/** A setting such as bold, which can also be turned off again. */
const on = (node: Node | undefined, name: string) => { const found = child(node, name); return found && !/^(?:0|false|none|off)$/.test(found.at["w:val"] ?? "1"); };

type Look = { size?: number; bold?: boolean; italic?: boolean; level?: number; list?: string; depth?: string; title?: boolean };
const lookIn = (paragraph: Node | undefined, run: Node | undefined): Look => {
  const size = value(run, "w:sz"), numbers = child(paragraph, "w:numPr"), level = value(paragraph, "w:outlineLvl");
  return {
    ...(size ? { size: Number(size) } : {}), ...(child(run, "w:b") ? { bold: !!on(run, "w:b") } : {}), ...(child(run, "w:i") ? { italic: !!on(run, "w:i") } : {}),
    ...(level && Number(level) < 9 ? { level: Number(level) + 1 } : {}), ...(numbers ? { list: value(numbers, "w:numId"), depth: value(numbers, "w:ilvl") } : {}),
  };
};

/** Every line of a Word file, headers and text boxes included. */
export async function readDocx(file: Blob): Promise<Line[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new DocxError("old");
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new DocxError("damaged");
  let files: Map<string, string>;
  try { files = await unzip(bytes, /^word\/(?:document|styles|numbering|header\d*|footer\d*|footnotes)\.xml$|^word\/_rels\/(?:document|header\d*|footer\d*)\.xml\.rels$/); }
  catch (error) { throw error instanceof DocxError ? error : new DocxError("damaged"); }
  const main = files.get("word/document.xml");
  if (!main) throw new DocxError("damaged");
  const part = (name: string, inside: string) => child(parseXml(files.get(`word/${name}.xml`) ?? ""), inside);

  const styles = new Map(nodes(part("styles", "w:styles")).filter(({ name }) => name === "w:style").map((style) => [style.at["w:styleId"], style]));
  const defaults = child(child(part("styles", "w:styles"), "w:docDefaults"), "w:rPrDefault"), base: Look = { size: 20, ...lookIn(undefined, child(defaults, "w:rPr")) };
  const normal = [...styles.values()].find((style) => style.at["w:default"] === "1" && style.at["w:type"] === "paragraph")?.at["w:styleId"];
  const known = new Map<string, Look>();
  const styleLook = (id: string | undefined, depth = 0): Look => {
    const style = id === undefined ? undefined : styles.get(id);
    if (!style || depth > 20) return {};
    let look = known.get(id!);
    if (!look) {
      const name = value(style, "w:name") ?? "", heading = /^heading (\d)$/i.exec(name)?.[1];
      look = { ...styleLook(value(style, "w:basedOn"), depth + 1), ...lookIn(child(style, "w:pPr"), child(style, "w:rPr")), ...(heading ? { level: Number(heading) } : {}), ...(/^title$/i.test(name) ? { title: true } : {}) };
      known.set(id!, look);
    }
    return look;
  };
  const numbering = nodes(part("numbering", "w:numbering")), shapes = new Map(numbering.filter(({ name }) => name === "w:abstractNum").map((item) => [item.at["w:abstractNumId"], item]));
  const lists = new Map(numbering.filter(({ name }) => name === "w:num").map((item) => [item.at["w:numId"], shapes.get(value(item, "w:abstractNumId") ?? "")]));
  const listOf = ({ list, depth = "0" }: Look): ListKind | undefined => {
    if (!list || list === "0") return undefined;
    const format = value(nodes(lists.get(list)).find((level) => level.name === "w:lvl" && level.at["w:ilvl"] === depth), "w:numFmt");
    return format === "none" ? undefined : !format || format === "bullet" ? "bullet" : "number";
  };

  const read = (name: string, inside: string): Line[] => {
    const links = new Map(nodes(child(parseXml(files.get(`word/_rels/${name}.xml.rels`) ?? ""), "Relationships")).map(({ at }) => [at.Id, at.TargetMode === "External" ? at.Target : undefined])), lines: Line[] = [];
    const paragraph = (node: Node) => {
      const settings = child(node, "w:pPr"), look = { ...base, ...styleLook(value(settings, "w:pStyle") ?? normal), ...lookIn(settings, undefined) }, list = listOf(look), boxes: Node[] = [];
      type Piece = { span: Span; size: number; bold: boolean };
      const rows: Piece[][] = [[]];
      /** The field being read shows its result, not its code. */
      let code = false;
      const runs = (parent: Node, link?: string) => {
        for (const kid of nodes(parent)) {
          if (kid.name === "w:r") {
            const own = child(kid, "w:rPr"), run = { ...look, ...styleLook(value(own, "w:rStyle")), ...lookIn(undefined, own) };
            if (on(own, "w:vanish")) continue;
            const add = (text: string) => { if (text) rows.at(-1)!.push({ span: { text, ...(run.bold ? { b: true as const } : {}), ...(run.italic ? { i: true as const } : {}), ...(link ? { link } : {}) }, size: run.size!, bold: !!run.bold }); };
            for (const item of nodes(kid)) {
              if (item.name === "w:fldChar") { const kind = item.at["w:fldCharType"]; code = kind === "begin" || (code && kind !== "separate" && kind !== "end"); }
              else if (code) continue;
              else if (item.name === "w:t") add(item.kids.filter((text) => typeof text === "string").join(""));
              else if (item.name === "w:tab" || item.name === "w:ptab") add("\t");
              else if (item.name === "w:br" || item.name === "w:cr") rows.push([]);
              else if (item.name === "w:noBreakHyphen") add("-");
              else findBoxes(item);
            }
          } else if (kid.name === "w:hyperlink") runs(kid, links.get(kid.at["r:id"]) ?? link);
          else if (/^w:(?:ins|smartTag|sdt|sdtContent|fldSimple|dir|bdo|moveTo|customXml)$/.test(kid.name)) runs(kid, link);
        }
      };
      const findBoxes = (item: Node) => { for (const kid of item.name === "mc:AlternateContent" ? nodes(child(item, "mc:Choice")) : nodes(item)) if (kid.name === "w:txbxContent") boxes.push(kid); else findBoxes(kid); };
      runs(node);
      for (const row of rows) {
        const text = row.map(({ span }) => span.text).join("");
        if (!text.trim()) continue;
        const letters = row.filter(({ span }) => span.text.trim()), size = Math.max(...letters.map((piece) => piece.size)), before = lines.length;
        // The dates on the right are often not bold. The words before them say what the line is.
        const marker = /^\s*([•◦▪‣·–-])\s+/.exec(text), spans = row.map(({ span }) => span);
        if (marker) for (let left = marker[0].length, at = 0; left > 0; at++) { const cut = Math.min(left, spans[at].text.length); spans[at] = { ...spans[at], text: spans[at].text.slice(cut) }; left -= cut; }
        lines.push({
          spans: spans.filter((span) => span.text), size, ...(letters[0].bold ? { bold: true } : {}), ...(list || marker ? { list: list ?? "bullet" } : {}),
          ...(look.level && !list ? { level: look.level } : {}), ...(look.title && before === lines.length ? { role: "name" as const } : {}),
        });
      }
      for (const box of boxes) blocks(box);
    };
    const blocks = (parent: Node) => {
      for (const kid of nodes(parent)) {
        if (kid.name === "w:p") paragraph(kid);
        else if (kid.name === "w:tbl") for (const row of nodes(kid).filter(({ name: tag }) => tag === "w:tr")) {
          const from = lines.length, cells = nodes(row).filter(({ name: tag }) => tag === "w:tc").map((cell) => { const start = lines.length; blocks(cell); return lines.length - start; });
          // A row with one line in each cell is one line, such as a job and its dates.
          if (cells.length > 1 && cells.every((count) => count <= 1) && lines.length - from > 1) {
            const [first, ...rest] = lines.splice(from);
            lines.push({ ...first, spans: [...first.spans, ...rest.flatMap(({ spans }) => [{ text: "\t" }, ...spans])] });
          }
        } else if (kid.name === "w:sdt" || kid.name === "w:sdtContent" || kid.name === "w:customXml" || kid.name === "w:ins") blocks(kid);
        else if (kid.name === "mc:AlternateContent") blocks(child(kid, "mc:Choice") ?? kid);
      }
    };
    const top = part(name, inside);
    if (top) blocks(top);
    return lines;
  };
  const others = (kind: string, tag: string) => {
    // First, even, and odd pages can each have the same words.
    const seen = new Set<string>();
    return [...files.keys()].flatMap((file) => new RegExp(`^word/(${kind}\\d*)\\.xml$`).exec(file)?.[1] ?? []).sort().flatMap((name) => read(name, tag)).filter(({ spans }) => { const text = spans.map((span) => span.text).join(""); return !seen.has(text) && !!seen.add(text); });
  };
  const body = nodes(child(parseXml(main), "w:document")).some(({ name }) => name === "w:body");
  if (!body) throw new DocxError("damaged");
  files.set("word/body.xml", main.replace(/<w:document\b[^>]*>/, "").replace(/<\/w:document>/, ""));
  files.set("word/_rels/body.xml.rels", files.get("word/_rels/document.xml.rels") ?? "");
  return [...others("header", "w:hdr"), ...read("body", "w:body"), ...others("footer", "w:ftr")];
}
