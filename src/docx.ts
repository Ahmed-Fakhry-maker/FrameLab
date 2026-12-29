// Writes a CV or a letter as a Word file that people can go on editing: real headings, lists, and links,
// in one clean layout. A .docx is a zip of small XML files. No browser code, so Node checks read it back.
import { contacts, entryDates, entryLinks, entryTitle, hasExtras, lineText, sectionTitle, shownSections, tagLine } from "./cv.ts";
import type { Body, Cv, Letter } from "./cv.ts";
import { wordsOf } from "./cvLanguage.ts";
import { addressLines, greetingOf, letterDate, signOffOf } from "./cvLetter.ts";
import type { Span } from "./doc.ts";
import { fileInfo } from "./cvExport.ts";
import { linkAddress } from "./paper.ts";
import { zip } from "./zip.ts";

/** Letters XML does not allow are left out, and the rest are written safely. */
const esc = (text: string) => text.replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "").replace(/[&<>"]/g, (letter) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[letter]!);
const HEAD = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`, W = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"`, R = `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"`;
/** Word measures in twentieths of a point. */
const EDGE = 1134;

class Writer {
  readonly links: string[] = [];
  /** Numbered lists so far. Each needs its own, to start at 1. */
  numbered = 0;
  private rtl: boolean;
  constructor(rtl: boolean) { this.rtl = rtl; }
  run(text: string, { b, i, u, link }: Omit<Span, "text"> = {}) {
    // Arabic text needs its own marks for bold and italic. Words in Latin letters in an Arabic CV stay left to right.
    const own = this.rtl && (/\p{Script=Arabic}/u.test(text) || !/\p{L}|\d/u.test(text));
    const look = [link ? `<w:rStyle w:val="Hyperlink"/>` : "", b ? "<w:b/><w:bCs/>" : "", i ? "<w:i/><w:iCs/>" : "", u ? `<w:u w:val="single"/>` : "", own ? "<w:rtl/>" : ""].join("");
    return `<w:r>${look ? `<w:rPr>${look}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
  }
  spans(line: Span[]) {
    return line.map(({ text, link, ...marks }) => {
      const address = link && linkAddress(link);
      return address ? this.link(this.run(text, { ...marks, link }), address) : this.run(text, marks);
    }).join("");
  }
  link(inside: string, address: string) {
    let at = this.links.indexOf(address);
    if (at < 0) at = this.links.push(address) - 1;
    return `<w:hyperlink r:id="link${at + 1}" w:history="1">${inside}</w:hyperlink>`;
  }
  paragraph(inside: string, style?: string, more = "") {
    return `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${more}${this.rtl ? "<w:bidi/>" : ""}</w:pPr>${inside}</w:p>`;
  }
  body(text: Body | undefined, style?: string) {
    const lines = (text?.lines ?? []).filter((line) => lineText(line).trim());
    if (!text?.list) return lines.map((line) => this.paragraph(this.spans(line), style)).join("");
    const list = text.list === "bullet" ? 1 : 1 + ++this.numbered;
    return lines.map((line) => this.paragraph(this.spans(line), "ListParagraph", `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${list}"/></w:numPr>`)).join("");
  }
  /** Addresses on one line, as links where they open something. */
  ways(list: { text: string; link?: string }[]) {
    return list.map(({ text, link }) => { const address = link && linkAddress(link); return address ? this.link(this.run(text, { link }), address) : this.run(text); }).join(this.run("  ·  "));
  }
  header({ person }: Cv) {
    const ways = contacts(person);
    return [person.name.trim() && this.paragraph(this.run(person.name), "Title"), person.headline.trim() && this.paragraph(this.run(person.headline), "Subtitle"),
      ways.length && this.paragraph(this.ways(ways), "Contact")].filter(Boolean).join("");
  }
  cv(cv: Cv, width: number) {
    const { language } = cv;
    return this.header(cv) + shownSections(cv).map((section) => {
      const entries = section.entries ?? [], short = entries.every((entry) => !entry.text && !entry.place && !entryDates(entry) && !hasExtras(entry));
      return this.paragraph(this.run(sectionTitle(section, language)), "Heading1") + this.body(section.text) + entries.map((entry) => {
        if (short) return this.paragraph(this.run([entry.title, entry.level].filter(Boolean).join(": ")));
        const title = [entryTitle(entry, language), entry.level].filter(Boolean).join(" · "), dates = entryDates(entry, language);
        const line = [title && this.run(title), dates && `${title ? "<w:r><w:tab/></w:r>" : ""}<w:r><w:rPr><w:rStyle w:val="Dates"/>${this.rtl ? "<w:rtl/>" : ""}</w:rPr><w:t xml:space="preserve">${esc(dates)}</w:t></w:r>`].filter(Boolean).join("");
        const tags = tagLine(entry, language), links = entryLinks(entry), keep = entry.text ? "<w:keepNext/>" : "";
        return (line ? this.paragraph(line, "Heading2", `<w:tabs><w:tab w:val="right" w:pos="${width}"/></w:tabs>`) : "")
          + (tags ? this.paragraph(this.run(tags), undefined, links.length ? "<w:keepNext/>" : keep) : "") + (links.length ? this.paragraph(this.ways(links), undefined, keep) : "") + this.body(entry.text);
      }).join("");
    }).join("");
  }
  letter(cv: Cv, letter: Letter, us: boolean) {
    const reader = addressLines(letter), plain = (text: string, style = "Letter") => (text ? this.paragraph(this.run(text), style) : "");
    return this.header(cv) + plain(letterDate(letter, cv, us), "LetterDate") + reader.map((line, index) => plain(line, index === reader.length - 1 ? "Letter" : "Address")).join("")
      + plain(greetingOf(letter, cv)) + this.body(letter.text, "Letter") + plain(signOffOf(letter, cv, us), "Closing") + plain(cv.person.name, "Signature");
  }
}

const style = (id: string, name: string, paragraph: string, run: string, more = "") =>
  `<w:style w:type="paragraph" w:styleId="${id}"${/^(?:Contact|Letter|Address|LetterDate)$/.test(id) ? ` w:customStyle="1"` : ""}><w:name w:val="${name}"/>${id === "Normal" ? "" : `<w:basedOn w:val="Normal"/>`}${more}<w:qFormat/><w:pPr>${paragraph}</w:pPr><w:rPr>${run}</w:rPr></w:style>`;
const size = (points: number) => `<w:sz w:val="${points * 2}"/><w:szCs w:val="${points * 2}"/>`, color = (value: string) => `<w:color w:val="${value.replace("#", "").toUpperCase()}"/>`;
const space = (before: number, after: number, line = 264) => `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>`;
function styles({ primary, accent, text, line }: Colors, language: string) {
  return `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Arial"/>${color(text)}${size(11)}<w:lang w:val="${language === "ar" ? "en-US" : "en-GB"}" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults>
${style("Normal", "Normal", space(0, 60), "").replace("<w:style ", `<w:style w:default="1" `)}
${style("Title", "Title", `<w:keepNext/>${space(0, 20, 240)}`, `<w:b/><w:bCs/>${color(primary)}${size(24)}`, `<w:next w:val="Normal"/>`)}
${style("Subtitle", "Subtitle", space(0, 60, 240), `${color(accent)}${size(13)}`, `<w:next w:val="Normal"/>`)}
${style("Contact", "Contact", space(0, 120, 240), size(10.5))}
${style("Heading1", "heading 1", `<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="2" w:color="${line.replace("#", "").toUpperCase()}"/></w:pBdr>${space(260, 100, 240)}<w:outlineLvl w:val="0"/>`, `<w:b/><w:bCs/>${color(primary)}${size(14)}`, `<w:next w:val="Normal"/>`)}
${style("Heading2", "heading 2", `<w:keepNext/>${space(140, 40, 240)}<w:outlineLvl w:val="1"/>`, `<w:b/><w:bCs/>${size(11.5)}`, `<w:next w:val="Normal"/>`)}
${style("ListParagraph", "List Paragraph", `${space(0, 40)}<w:ind w:left="357" w:hanging="357"/>`, "")}
${style("Letter", "Letter", space(0, 160, 280), "")}${style("Address", "Address", space(0, 0, 280), "")}${style("LetterDate", "Letter date", space(240, 240, 280), "")}
${style("Closing", "Closing", `<w:keepNext/>${space(240, 0)}`, "")}
${style("Signature", "Signature", space(60, 0), `<w:b/><w:bCs/>${color(primary)}${size(14)}`)}
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr>${color(primary)}<w:u w:val="single"/></w:rPr></w:style>
<w:style w:type="character" w:customStyle="1" w:styleId="Dates"><w:name w:val="Dates"/><w:rPr><w:b w:val="0"/><w:bCs w:val="0"/>${size(10.5)}</w:rPr></w:style></w:styles>`;
}
function numbering(lists: number) {
  const level = (id: number, format: string, text: string) => `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="357" w:hanging="357"/></w:pPr></w:lvl></w:abstractNum>`;
  return `${HEAD}<w:numbering ${W}>${level(0, "bullet", "•")}${level(1, "decimal", "%1.")}<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${
    Array.from({ length: lists }, (_, index) => `<w:num w:numId="${index + 2}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join("")}</w:numbering>`;
}

type Colors = { primary: string; accent: string; text: string; /** Under section titles. */ line: string };
/** What goes in the file. With both, the letter comes first, on a page of its own. */
export type DocxParts = { cv?: boolean; letter?: Letter };
export function writeDocx(cv: Cv, { width, height }: { width: number; height: number }, colors: Colors, parts: DocxParts, now = new Date()): Blob {
  const rtl = !!wordsOf(cv).rtl, writer = new Writer(rtl), paper = { width: Math.round(width * 15), height: Math.round(height * 15) }, us = width === 816, room = paper.width - EDGE * 2;
  const written = [...(parts.letter ? [writer.letter(cv, parts.letter, us)] : []), ...(parts.cv ? [writer.cv(cv, room)] : [])];
  const { title, author, subject, language } = fileInfo(cv, parts.cv && parts.letter ? "both" : parts.letter ? "letter" : "cv");
  const time = now.toISOString().replace(/\.\d+Z$/, "Z"), office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", pack = "http://schemas.openxmlformats.org/package/2006";
  const type = (name: string, kind: string) => `<Override PartName="/${name}" ContentType="application/vnd.openxmlformats-${kind}+xml"/>`, relation = (id: string, kind: string, target: string, more = "") => `<Relationship Id="${id}" Type="${kind}" Target="${esc(target)}"${more}/>`;
  const files: Record<string, string> = {
    "[Content_Types].xml": `${HEAD}<Types xmlns="${pack}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${type("word/document.xml", "officedocument.wordprocessingml.document.main")}${type("word/styles.xml", "officedocument.wordprocessingml.styles")}${type("word/numbering.xml", "officedocument.wordprocessingml.numbering")}${type("word/settings.xml", "officedocument.wordprocessingml.settings")}${type("docProps/core.xml", "package.core-properties")}</Types>`,
    "_rels/.rels": `${HEAD}<Relationships xmlns="${pack}/relationships">${relation("doc", `${office}/officeDocument`, "word/document.xml")}${relation("core", `${pack}/relationships/metadata/core-properties`, "docProps/core.xml")}</Relationships>`,
    "docProps/core.xml": `${HEAD}<cp:coreProperties xmlns:cp="${pack}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:subject>${esc(subject)}</dc:subject><dc:creator>${esc(author)}</dc:creator><dc:language>${language}</dc:language><dcterms:created xsi:type="dcterms:W3CDTF">${time}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${time}</dcterms:modified></cp:coreProperties>`,
    "word/document.xml": `${HEAD}<w:document ${W} ${R}><w:body>${written.join(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`)}<w:sectPr><w:pgSz w:w="${paper.width}" w:h="${paper.height}"/><w:pgMar w:top="${EDGE}" w:right="${EDGE}" w:bottom="${EDGE}" w:left="${EDGE}" w:header="708" w:footer="708" w:gutter="0"/>${rtl ? "<w:bidi/>" : ""}</w:sectPr></w:body></w:document>`,
    "word/styles.xml": styles(colors, language), "word/numbering.xml": numbering(writer.numbered),
    "word/settings.xml": `${HEAD}<w:settings ${W}><w:zoom w:percent="100"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    "word/_rels/document.xml.rels": `${HEAD}<Relationships xmlns="${pack}/relationships">${relation("styles", `${office}/styles`, "styles.xml")}${relation("numbering", `${office}/numbering`, "numbering.xml")}${relation("settings", `${office}/settings`, "settings.xml")}${writer.links.map((address, index) => relation(`link${index + 1}`, `${office}/hyperlink`, address, ` TargetMode="External"`)).join("")}</Relationships>`,
  };
  return new Blob([zip(Object.entries(files).map(([name, text]) => ({ name, data: new TextEncoder().encode(text) })))], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
