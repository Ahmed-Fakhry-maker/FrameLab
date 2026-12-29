// Lays out any CV in any template, on as many pages as it needs. Each column is written from top to
// bottom as a row of blocks, using the real height of every text, and goes on at the top of the next page.
import { Textbox } from "fabric";
import type { FabricObject } from "fabric";
import { arabicFont } from "./arabicFonts.ts";
import { wordsOf } from "./cvLanguage.ts";
import type { CvLanguage } from "./cvLanguage.ts";
import { contacts, entryDates, entryLinks, entryTitle, hasExtras, lineText, sectionTitle, shownSections, bodyText, tagLine } from "./cv.ts";
import type { Body, Cv, CvLook, Entry, Letter, Section } from "./cv.ts";
import { addressLines, greetingOf, letterDate, signOffOf } from "./cvLetter.ts";
import { cvDesign, tighter } from "./cvDesigns.ts";
import type { Across, ColumnLook, CvDesign } from "./cvDesigns.ts";
import { joinSpans } from "./doc.ts";
import type { Span } from "./doc.ts";
import { mixed } from "./cvEdit.ts";
import { drawBox, drawPhoto, drawRule, drawText, isRole } from "./draw.ts";
import type { LetterStyles, Paint, TextStyle, Theme } from "./draw.ts";
import { loadFonts } from "./fonts.ts";
import type { Bounds } from "./geometry.ts";
import { linkAddress } from "./paper.ts";
import { listIndent, textRows } from "./text.ts";

type Paper = { width: number; height: number };
/** The part of a CV that something on the page shows: "name", "headline", "contact", or an ID with "/title" or "/text". */
export type Spot = { box: Bounds; field: string };
export type CvPage = { objects: FabricObject[]; links: { box: Bounds; address: string }[]; spots: Spot[] };
type Options = {
  photo?: HTMLImageElement;
  /** Write this letter under the CV's header, instead of the CV itself. */
  letter?: Letter;
  /** Put links on the layers themselves, for artboards. Otherwise every address on a line opens on its own. */
  layerLinks?: boolean;
};

/** Something that stays in one piece, with its parts measured from its own top. */
type Block = {
  /** Space above, except at the top of a page. */
  gap: number;
  height: number;
  parts: { object: FabricObject; down: number }[];
  links: { box: Bounds; address: string }[];
  field?: string;
  /** Stays on the same page as the start of the next block. */
  keep?: boolean;
  /** Stands beside the next block instead of above it. */
  beside?: boolean;
  /** Take what fits in a height, and give the rest back. Null when it should move to the next page whole. */
  split?: (room: number, force: boolean) => { head: Block; rest: Block[] } | null;
};
type Column = { x: number; width: number };
type Placed = { page: number; top: number; block: Block };

/** Whole pixels keep small text and thin lines crisp. */
const whole = (value: number) => Math.ceil(value - 0.01);
/** Fabric makes a line of text this much taller than its letters. */
const LINE = 1.13;
const BOTTOM = 48, LATER = 56;
/** Text shorter than this moves to the next page rather than being split. */
const SHORT = 90;
const oneWeight = ["DM Serif Display", "Bebas Neue"];
const shifts = { narrow: -20, normal: 0, wide: 20 };

const across = ({ left, right, width }: Across, paper: Paper): Column => {
  const x = left ?? paper.width - right! - width!;
  return { x, width: width ?? paper.width - x - right! };
};
/** Move the outer edges of the page in or out. Edges next to another column follow that column. */
const shifted = <T extends Across>(place: T, by: number, panel?: boolean): T => ({
  ...place,
  ...(place.left !== undefined && place.left < 200 ? { left: place.left + by } : {}),
  ...(place.right !== undefined && !(panel && place.right > 200) ? { right: place.right + by } : {}),
});

/** Writes the blocks of a CV in one template's style. */
class Writer {
  private theme: Theme;
  private look: CvLook;
  private layerLinks: boolean;
  private language?: CvLanguage;
  private words: ReturnType<typeof wordsOf>;
  constructor(theme: Theme, { look, language }: Cv, layerLinks: boolean) { this.theme = theme; this.look = look; this.layerLinks = layerLinks; this.language = language; this.words = wordsOf({ language }); }

  space = (gap: number) => gap * this.look.spacing;
  private style(style: TextStyle): TextStyle {
    const { size, line = 1.16 } = style, { size: scale, spacing } = this.look;
    // Some heading fonts have no bold, and a browser's imitation of one is smudged.
    const plain = style.font === "heading" && oneWeight.includes(this.theme.heading);
    return { ...style, ...(plain ? { weight: "400" } : {}), size: Math.round(size * scale * this.grown(style) * 100) / 100, line: line > 1 ? 1 + (line - 1) * spacing : line };
  }
  /** Amiri's letters are small for their size. */
  private grown = ({ font }: TextStyle) => this.language === "ar" && this.theme[font === "heading" ? "heading" : "body"] === "Amiri" ? 1.14 : 1;
  private draw(lines: Span[][], { x, width }: Column, style: TextStyle, marked: boolean) {
    const styles: LetterStyles = {};
    let any = false;
    const text = lines.map((line, row) => {
      let column = 0;
      for (const { text: words, b, i, u, link } of line) {
        const look = { ...(b ? { fontWeight: "bold" } : {}), ...(i ? { fontStyle: "italic" } : {}), ...(u || (link && marked) ? { underline: true } : {}) };
        const letters = [...segments(words)].length;
        if (Object.keys(look).length) { any = true; for (let at = 0; at < letters; at++) (styles[row] ??= {})[column + at] = look; }
        column += letters;
      }
      return lineText(line);
    }).join("\n");
    return drawText(this.theme, text, { left: x, top: 0, width }, this.words.rtl ? { ...style, rtl: true } : style, any ? styles : undefined);
  }
  /**
   * A block of text. `lines` never lose anything: a word wider than the column is divided over several
   * lines, and big words, such as a long name, get a little smaller first.
   */
  text(value: string | Span[][], column: Column, given: TextStyle, gap = 0, scaled = true, marks = true): Block {
    let style = scaled ? this.style(given) : given;
    let lines = typeof value === "string" ? [[{ text: value }]] : value;
    // Links inside a sentence are underlined. Contact details, and text that is nothing but a link, are not.
    const only = lines.length === 1 && lines[0].length === 1 ? lines[0][0].link : undefined, marked = marks && !only && given.name !== "Contact";
    if (this.layerLinks && only) style = { ...style, link: only };
    let object = this.draw(lines, column, style, marked);
    if (object.width > column.width + 0.5 && style.size > 20) {
      style = { ...style, size: Math.max(18, style.size * 0.6, Math.floor((style.size * column.width / object.width) * 10) / 10) };
      object = this.draw(lines, column, style, marked);
    }
    if (object.width > column.width + 0.5) {
      const room = column.width - listIndent(object) - 1;
      const plain = { width: 1, fontSize: style.size, fontFamily: object.fontFamily, charSpacing: object.charSpacing };
      lines = lines.map((line) => divideWords(line, (word, bold) => new Textbox(word, { ...plain, fontWeight: bold ? "bold" : object.fontWeight }).width <= room));
      object = this.draw(lines, column, style, marked);
    }
    const links = this.layerLinks ? [] : linkBoxes(object, lines, column.x);
    return {
      gap: scaled ? this.space(gap) : gap, height: object.height, parts: [{ object, down: 0 }], links,
      split: (room, force) => this.split(object, lines, column, style, room, force),
    };
  }
  private split(object: Textbox, lines: Span[][], column: Column, style: TextStyle, room: number, force: boolean) {
    const rows = textRows(object), most = rows.filter(({ top, height }) => top + height <= room + 0.5).length;
    if (most >= rows.length) return null;
    const good = (at: number) => {
      const { line, offset } = rows[at];
      // One line never stands alone, and list items stay whole.
      if (at < 2 || rows.length - at < 2) return false;
      if (!offset) return true;
      return !style.list && rows.slice(0, at).filter((row) => row.line === line).length > 1 && rows.slice(at).filter((row) => row.line === line).length > 1;
    };
    let at = most;
    while (at && !good(at)) at--;
    if (!at) { if (!force) return null; at = Math.max(1, most); }
    const { line, offset } = rows[at], [before, after] = offset ? cutLine(lines[line], offset) : [undefined, lines[line]];
    const again = (part: Span[][], place: Column, more: Partial<TextStyle>, gap = 0) => this.text(part, place, { ...style, ...more }, gap, false);
    const head = again([...lines.slice(0, line), ...(before ? [before] : [])], column, {});
    const later = lines.slice(line + 1), number = (style.listStart ?? 1) + line;
    if (!offset || !style.list) return { head, rest: [again([after, ...later], column, style.list === "number" ? { listStart: number } : {})] };
    // The rest of a list item has no marker of its own, but keeps its place beside where one would be.
    const indent = listIndent(object), leading = style.size * LINE * ((style.line ?? 1.16) - 1);
    return {
      head, rest: [
        again([after], { x: column.x + indent, width: column.width - indent }, { list: undefined, listStart: undefined }),
        ...(later.length ? [again(later, column, style.list === "number" ? { listStart: number + 1 } : {}, leading)] : []),
      ],
    };
  }

  /** The sections of one column. */
  sections(sections: Section[], column: Column, look: ColumnLook, started = false): Block[] {
    return sections.flatMap((section, index) => this.section(section, column, look, !started && !index));
  }
  private title(value: string, column: Column, look: ColumnLook, first: boolean): Block {
    const { title, rule = "secondary", gap = 32, upper, aside } = look;
    const place = aside ? { ...column, width: aside - 20 } : column;
    const block = this.text(upper ? value.toUpperCase() : value, place, { size: 19, font: "heading", weight: "700", color: "primary", line: 1.2, ...title, name: "Section title" }, first ? 0 : gap);
    const line = rule && ((top: number) => ({ object: drawRule(this.theme, { left: column.x, top: 0, width: column.width }, rule), down: top }));
    if (aside) {
      // The line goes above, across both columns.
      const down = line ? 13 : 0;
      return { ...block, height: block.height + down, parts: [...(line ? [line(0)] : []), { object: block.parts[0].object, down }], keep: true, beside: true, split: undefined };
    }
    if (!line) return { ...block, keep: true, split: undefined };
    // Arabic letters reach further down.
    const under = whole(block.height) + (this.words.rtl ? 3 : 0);
    return { ...block, height: under + 6, parts: [...block.parts, line(under + 5)], keep: true, split: undefined };
  }
  private section(section: Section, whole: Column, look: ColumnLook, first: boolean): Block[] {
    const title = { ...this.title(sectionTitle(section, this.language), whole, look, first), field: `${section.id}/title` }, blocks: Block[] = [title];
    const { aside, gutter = 0 } = look, inset = aside ?? gutter;
    const column = { x: whole.x + inset, width: whole.width - inset };
    // Beside a title there is only the line above it to clear.
    const start = aside ? (look.rule === null ? 0 : 12) / this.look.spacing : undefined;
    const details = (body: Body, gap: number, field: string): Block =>
      ({ ...this.text(written(body), column, { size: 14, line: 1.5, ...look.details, ...(body.list ? { list: body.list } : {}), name: "Details" }, gap), field });
    if (section.text) blocks.push(details(section.text, start ?? 11, `${section.id}/text`));
    const entries = section.entries ?? [], opening = (gap: number) => (blocks.length > 1 ? gap : start ?? gap);
    // Something with only a name and a level takes one line.
    if (entries.length && (section.kind === "languages" || section.kind === "skills") && entries.every((entry) => !entry.place && !entry.text && !entryDates(entry, this.language) && !hasExtras(entry))) {
      const lines = entries.map(({ title: name, level }) => [name, level].filter(Boolean).join(": "));
      blocks.push(details({ lines: (look.inline ? [lines.join(this.words.comma)] : lines).map((text) => [{ text }]) }, opening(11), `${entries[0].id}/title`));
      return blocks;
    }
    entries.forEach((entry, index) => {
      blocks.push(...this.entry(entry, column, gutter, look, index ? 20 : opening(13)).map((block) => ({ ...block, field: `${entry.id}/title` })));
      blocks.push(...this.extras(entry, column, look, blocks.at(-1)!.height ? 3 : 0));
      if (entry.text) blocks.push(details(entry.text, blocks.at(-1)!.height ? 6 : 0, `${entry.id}/text`));
    });
    return blocks;
  }
  /** The title and dates of a job. */
  private entry(entry: Entry, column: Column, gutter: number, look: ColumnLook, gap: number): Block[] {
    const dates = entryDates(entry, this.language), title = [entryTitle(entry, this.language), entry.level].filter(Boolean).join(" · "), keep = !!entry.text || hasExtras(entry);
    const job: TextStyle = { size: 15, weight: "700", line: 1.3, ...look.job, name: "Job title" };
    const when: TextStyle = { size: 13.5, line: 1.45, ...look.dates, name: "Dates" };
    const alone = (value: string, place: Column, style: TextStyle, above: number): Block => ({ ...this.text(value, place, style, above), keep });
    if (!title && !dates) return [{ gap: this.space(gap), height: 0, parts: [], links: [], keep }];
    if (gutter && dates) {
      const side = this.text(dates, { x: column.x - gutter, width: gutter - 16 }, when), main = title ? this.text(title, column, job) : undefined;
      return [{ gap: this.space(gap), height: Math.max(main?.height ?? 0, side.height), parts: [...(main?.parts ?? []), ...side.parts], links: [], keep }];
    }
    if (!title) return [alone(dates, column, when, gap)];
    if (!dates) return [alone(title, column, job, gap)];
    if (column.width >= 360) {
      const wide = Math.ceil(this.text(dates, { x: 0, width: 1000 }, when).parts.map(({ object }) => (object as Textbox).calcTextWidth())[0]) + 2;
      const room = Math.max(130, Math.min(wide, column.width * 0.4));
      const side = this.text(dates, { x: column.x + column.width - room, width: room }, { align: "right", ...when }), main = this.text(title, { ...column, width: column.width - room - 12 }, job);
      if (main.height < 200) return [{ gap: this.space(gap), height: Math.max(main.height, side.height), parts: [...side.parts, ...main.parts], links: [], keep }];
    }
    return [{ ...this.text(title, column, job, gap), keep: true }, alone(dates, column, when, 4)];
  }
  /** A project's tools and links, between its title and what was done. They stay with both. */
  private extras(entry: Entry, column: Column, look: ColumnLook, gap: number): Block[] {
    const style: TextStyle = { size: 14, line: 1.45, ...look.details, name: "Details" }, tags = tagLine(entry, this.language), links = entryLinks(entry);
    const blocks: Block[] = [];
    if (tags) blocks.push({ ...this.text(tags, column, style, gap), field: `${entry.id}/tags` });
    // A layer has room for one link, so on an artboard the line opens the first.
    if (links.length) blocks.push({ ...this.ways(links, column, style, tags ? 1 : gap, { link: this.layerLinks ? links[0].link : undefined, marks: false }), field: `${entry.id}/links` });
    return blocks.map((block, index) => ({ ...block, keep: index < blocks.length - 1 || !!entry.text }));
  }
  /** A cover letter, from its date to its signature. */
  letter(letter: Letter, cv: Cv, column: Column, us: boolean, weight: TextStyle["weight"]): Block[] {
    const style: TextStyle = column.width < 560 ? { size: 14, line: 1.55, name: "Details" } : { size: 15, line: 1.6, name: "Details" }, { text } = letter;
    const part = (value: string | Span[][], gap: number, field: string, more: Partial<TextStyle> = {}): Block => ({ ...this.text(value, column, { ...style, ...more }, gap), field: `letter/${field}` });
    const date = letterDate(letter, cv, us), reader = addressLines(letter).join("\n"), lines = text ? written(text).filter((line) => lineText(line).trim()) : [];
    return [
      ...(date ? [part(date, 0, "date")] : []), ...(reader ? [part(reader, 18, "recipient")] : []), { ...part(greetingOf(letter, cv), 26, "greeting"), keep: true },
      // Each paragraph may go on over the page. A list is one text, so its numbers count on.
      ...(text?.list && lines.length ? [part(lines, 14, "text", { list: text.list })] : lines.map((line) => part([line], 14, "text"))),
      { ...part(signOffOf(letter, cv, us), 26, "signOff"), keep: true },
      ...(cv.person.name ? [{ ...this.text(cv.person.name, column, { size: 22, font: "heading", color: "primary", line: 1.2, ...(weight ? { weight } : {}), name: "Signature" }, 12), field: "name" }] : []),
    ];
  }
  /** Contact details one under another, for a side column. */
  contact(cv: Cv, column: Column, look: ColumnLook): Block[] {
    const ways = contacts(cv.person);
    if (!ways.length) return [];
    return [this.title(this.words.contact, column, look, true),
      ...ways.map((way, index) => this.text([[way]], column, { size: 14, line: 1.5, ...look.details, name: "Details" }, index ? 3 : 11))].map((block) => ({ ...block, field: "contact" }));
  }
  /** Contact details on one line, or on more when they need it, without splitting any of them. */
  contactLine(cv: Cv, column: Column, { mark, opens, ...style }: TextStyle & { mark?: string; opens?: "site" }, gap: number): Block {
    // A layer has room for one link, so on an artboard the whole line opens the most useful one.
    const link = this.layerLinks ? (opens && cv.person.links[0]?.address) || contacts(cv.person).find((way) => way.link)?.link : undefined;
    return this.ways(contacts(cv.person), column, style, gap, { mark, link });
  }
  /** Addresses side by side, on more lines when they need it, without splitting any of them. */
  private ways(ways: { text: string; link?: string }[], column: Column, style: TextStyle, gap: number, { mark = "·", link, marks }: { mark?: string; /** For the layer itself. */ link?: string; marks?: boolean }): Block {
    const between = `   ${mark}   `, { size } = this.style(style), rows: Span[][] = [];
    for (const way of ways) {
      const row = rows.at(-1), longer = row && [...row, { text: between }, way];
      if (longer && this.text([longer], { x: 0, width: 5000 }, { ...style, align: "left" }).parts.every(({ object }) => (object as Textbox).calcTextWidth() <= column.width - size * 0.1)) rows[rows.length - 1] = longer;
      else rows.push([way]);
    }
    return this.text(rows, column, { ...style, ...(link ? { link } : {}) }, gap, true, marks);
  }
}

/** Empty lines are only there while someone types. */
const written = ({ list, lines }: Body) => {
  const said = lines.map((line) => lineText(line).trim() !== "");
  return lines.filter((_, index) => said[index] || (!list && index > said.indexOf(true) && index < said.lastIndexOf(true)));
};
const segments = (text: string) => new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)[Symbol.iterator]();
const lettersOf = (line: Span[]) => line.flatMap(({ text, ...marks }) => [...segments(text)].map(({ segment }) => ({ text: segment, ...marks })));
/** Divide a line in two, without the space it broke at. */
function cutLine(line: Span[], at: number): [Span[], Span[]] {
  const letters = lettersOf(line), before = letters.slice(0, at), after = letters.slice(at);
  while (before.length && /\s/.test(before.at(-1)!.text)) before.pop();
  return [joinSpans(before), joinSpans(after)];
}
/** Break words that do not fit, after a sign where an address can break if there is one. */
function divideWords(line: Span[], fits: (word: string, bold: boolean) => boolean): Span[] {
  const letters = lettersOf(line), result: typeof letters = [];
  let word: typeof letters = [];
  const fit = (part: typeof letters) => fits(part.map(({ text }) => text).join(""), part.some(({ b }) => b));
  const flush = () => {
    while (word.length > 1 && !fit(word)) {
      let low = 1, high = word.length - 1;
      while (low < high) { const middle = (low + high + 1) >> 1; if (fit(word.slice(0, middle))) low = middle; else high = middle - 1; }
      for (let at = low; at > low * 0.7; at--) if (/[/@.\-_?&=]/.test(word[at - 1].text)) { low = at; break; }
      const part = word.splice(0, low);
      result.push(...part, { ...part.at(-1)!, text: " " });
    }
    result.push(...word);
    word = [];
  };
  for (const item of letters) if (/\s/.test(item.text)) { flush(); result.push(item); } else word.push(item);
  flush();
  return joinSpans(result);
}
/** Where the links of a text are, measured from its top. */
function linkBoxes(object: Textbox, lines: Span[][], x: number) {
  if (!lines.some((line) => line.some(({ link }) => link))) return [];
  const letters = lines.map(lettersOf), boxes: { box: Bounds; address: string }[] = [];
  const rtl = object.direction === "rtl";
  for (const { line, offset, top, height, letters: places } of textRows(object)) {
    let open: { box: Bounds; address: string } | undefined;
    places.forEach((place, index) => {
      // Columns are measured from where lines start. That is the right edge for Arabic.
      const left = rtl ? object.width - place.right : place.left, right = rtl ? object.width - place.left : place.right;
      const link = letters[line][offset + index]?.link, address = link && linkAddress(link);
      if (!address) { open = undefined; return; }
      if (open?.address !== address) boxes.push(open = { address, box: { left: x + left, top, width: 0, height } });
      const from = Math.min(open.box.left, x + left), to = Math.max(open.box.left + open.box.width, x + right);
      open.box.left = from;
      open.box.width = to - from;
    });
  }
  return boxes;
}

/** Write a column's blocks down the pages. */
function flow(blocks: Block[], first: number, later: number, bottom: number): Placed[] {
  const placed: Placed[] = [], queue = [...blocks];
  // `floor` is the bottom of a title standing beside its words.
  let page = 0, at = first, floor = 0, fresh = true;
  const turn = () => { page++; at = later; floor = 0; fresh = true; };
  /** Where each block would go. */
  const measure = (run: Block[]) => {
    let y = at, low = floor, top = fresh, joined = false;
    return run.map((block) => {
      const start = whole((joined || top ? y : Math.max(y, block.beside ? low : 0)) + (top ? 0 : block.gap));
      if (block.beside) { low = start + block.height; y = start; joined = true; } else { y = whole(start + block.height); joined = false; }
      top = false;
      return { block, top: start, end: start + block.height, y, low };
    });
  };
  const place = (spots: ReturnType<typeof measure>) => {
    for (const { block, top, y, low } of spots) { placed.push({ page, top, block }); at = y; floor = low; }
    fresh = false;
  };
  while (queue.length) {
    let count = 1;
    while (queue[count - 1].keep && count < queue.length) count++;
    const run = queue.slice(0, count), spots = measure(run), over = spots.findIndex(({ end }) => end > bottom + 0.5);
    if (over < 0) { place(spots); queue.splice(0, count); continue; }
    const { block, top } = spots[over];
    // Only the words at the end are divided. Titles move to the next page with them.
    if (block.split && (fresh || (over === count - 1 && block.height > SHORT))) {
      const parts = block.split(bottom - top, fresh);
      if (parts) {
        const { head, rest } = parts;
        const { field } = block;
        place(measure([...run.slice(0, over), { ...head, field, gap: block.gap }]));
        queue.splice(0, over + 1, ...rest.map((item, index) => ({ ...item, field, ...(index === rest.length - 1 && block.keep ? { keep: true } : {}) })));
        turn();
        continue;
      }
    }
    if (!fresh) { turn(); continue; }
    // Alone on a page and still too tall to divide: show it rather than lose it.
    place(spots.slice(0, over + 1));
    queue.splice(0, over + 1);
  }
  return placed;
}

/** A design's own tints follow its main color when that is changed, so words on them stay readable. */
function recolored(design: CvDesign, { colors }: CvLook): CvDesign {
  if (!colors?.primary) return design;
  const tint = mixed(colors.primary, "#ffffff", 0.92) as Paint, { header, side } = design, dark = header.panel?.color === "primary";
  const soft = <T extends { color: Paint }>(panel: T | undefined) => panel && (isRole(panel.color) ? panel : { ...panel, color: tint });
  const own = header.headline.color, panels = { header: soft(header.panel), side: soft(side?.panel) };
  return {
    ...design,
    header: { ...header, headline: { ...header.headline, ...(own && !isRole(own) ? { color: dark ? "background" as const : "accent" as const } : {}) }, ...(panels.header ? { panel: panels.header } : {}) },
    ...(side ? { side: { ...side, ...(panels.side ? { panel: panels.side } : {}) } } : {}),
  };
}
export function cvTheme(cv: Cv, design = cvDesign(cv.look.template)): Theme {
  const theme = { ...design.theme, ...cv.look.colors, ...cv.look.fonts };
  // The other fonts have no Arabic letters.
  return cv.language === "ar" ? { ...theme, heading: arabicFont(theme.heading), body: arabicFont(theme.body) } : theme;
}

/** Draw a CV in its template. There is always at least one page. */
export async function layoutCv(cv: Cv, paper: Paper, { photo, letter, layerLinks = false }: Options = {}): Promise<CvPage[]> {
  const design = recolored(cvDesign(cv.look.template), cv.look), { header } = design,
    // A letter keeps the side column only when it holds the contact details. Otherwise it has the whole width.
    side = letter && !design.side?.contact ? undefined : design.side,
    main = letter && design.side && !side ? { ...design.main, left: Math.min(design.main.left ?? 60, design.side.left ?? 60), right: Math.min(design.main.right ?? 60, design.side.right ?? 60) } : design.main, theme = cvTheme(cv, design), { person } = cv;
  await loadFonts([theme.heading, theme.body]);
  const words = wordsOf(cv), writer = new Writer(theme, cv, layerLinks), shift = shifts[cv.look.margin], down = shift / 2;
  const later = LATER + down, bottom = paper.height - BOTTOM - down;
  const placed: Placed[] = [], pictures: FabricObject[] = [];
  /** Write one header line, and give back where it ends. */
  const write = (block: Block, y: number, field: string) => { const top = whole(y + block.gap); placed.push({ page: 0, top, block: { ...block, field } }); return whole(top + block.height); };
  const picture = (spot: Across & { top: number; size: number; circle?: true; round?: number }) => {
    const { x } = across({ ...spot, width: spot.size }, paper);
    pictures.push(drawPhoto(photo!, { left: x, top: spot.top, width: spot.size, height: spot.size }, { name: "Photo", ...(spot.circle ? { circle: true } : { round: spot.round }) }));
  };

  // The header. Whatever is under it starts lower when a long name needs another line.
  const top = header.top + (header.panel ? 0 : down), spot = header.photo && photo ? shifted(header.photo, shift) : undefined;
  const beside = header.photo && !spot ? { ...header, ...(header.photo.left ? { left: header.photo.left } : { right: header.photo.right }) } : header;
  const align = header.align, move = (spot: Across) => across(shifted(spot, shift, !!side?.panel), paper), place = move(beside);
  let y = top, stackEnd = 0;
  const writeHeader = () => {
    if (person.name) y = write(writer.text(person.name, place, { ...header.name, align, name: "Name" }), y, "name");
    if (person.headline) y = write(writer.text(person.headline, place, { ...header.headline, align, name: "Headline" }, header.headline.gap), y, "headline");
    if (!header.contact || !contacts(person).length) return;
    const { gap = 0, ...style } = header.contact;
    if ("stack" in style) {
      const { stack, ...words } = style, column = move(stack);
      stackEnd = stack.top + top - header.top;
      contacts(person).forEach((way, index) => { stackEnd = write(writer.text([[way]], column, { ...words, align: "right", name: "Contact" }, index ? gap : 0), stackEnd, "contact"); });
    } else {
      const { right, ...words } = style;
      y = write(writer.contactLine(cv, right === undefined ? place : move({ left: header.left, right }), { ...words, align, name: "Contact" }, gap), y, "contact");
    }
  };

  // Which sections go in the side column: the kinds it is made for, and short notes with their own title.
  const shown = letter ? [] : shownSections(cv);
  const aside = side ? shown.filter(({ kind, entries, text }) => side.takes.includes(kind) || (kind === "custom" && !entries && bodyText(text).length < 240)) : [];
  const rest = shown.filter((section) => !aside.includes(section));
  const sideBlocks = (column: Column) => {
    const contact = side!.contact ? writer.contact(cv, column, side!.look) : [];
    return [...contact, ...writer.sections(aside, column, side!.look, contact.length > 0)];
  };
  const drawSide = (start: number) => {
    // A column on a panel stays in the middle of it.
    const column = side!.panel ? across(side!, paper) : move(side!);
    placed.push(...flow(sideBlocks(column), start, later, bottom));
  };
  const sideTop = () => {
    const own = side!.photo && photo;
    if (own) picture(side!.photo!);
    return own ? side!.photo!.top + side!.photo!.size + writer.space(side!.photo!.gap) : side!.top!;
  };
  // Layers are kept in reading order.
  if (side?.first && side.top !== undefined) drawSide(sideTop());
  writeHeader();
  if (spot) picture(spot);
  let under = Math.max(y, stackEnd);
  if (header.rule) {
    const { gap, thickness: height } = header.rule, edge = whole(Math.max(y + writer.space(gap), stackEnd));
    const line = drawRule(theme, { left: place.x, top: 0, width: paper.width - place.x * 2 }, "primary", height);
    placed.push({ page: 0, top: edge, block: { gap: 0, height, parts: [{ object: line, down: 0 }], links: [] } });
    under = edge + height;
  } else if (letter && !header.panel && !side && main.look.rule !== null) {
    const { x, width } = move(main), edge = whole(Math.max(y, stackEnd, spot ? spot.top + spot.size : 0) + 16);
    placed.push({ page: 0, top: edge, block: { gap: 0, height: 1, parts: [{ object: drawRule(theme, { left: x, top: 0, width }, "secondary"), down: 0 }], links: [] } });
    under = edge + 1;
  }
  if (header.panel) under = whole(Math.max(y + writer.space(header.panel.under), stackEnd + 12, spot ? spot.top * 2 + spot.size : 0));
  else if (spot) under = Math.max(under, spot.top + spot.size);
  const start = whole(under + writer.space(letter ? 30 : header.below));
  if (side?.first && side.top === undefined) drawSide(start);
  placed.push(...flow(letter ? writer.letter(letter, cv, move(main), paper.width === 816, header.name.weight) : writer.sections(rest, move(main), main.look), start, later, bottom));
  if (side && !side.first) drawSide(side.top === undefined ? start : sideTop());

  const count = Math.max(0, ...placed.map(({ page }) => page)) + 1;
  const pages: CvPage[] = [];
  for (let index = 0; index < count; index++) {
    const objects: FabricObject[] = [], links: CvPage["links"] = [], spots: Spot[] = [];
    if (design.bar) objects.push(drawBox(theme, { left: 0, top: 0, width: paper.width, height: design.bar }, "primary", { name: "Top bar" }));
    const banded = !index && header.panel ? under : 0;
    if (banded) objects.push(drawBox(theme, { left: 0, top: 0, width: paper.width, height: banded }, header.panel!.color, { name: "Header panel" }));
    if (side?.panel) objects.push(drawBox(theme, { left: side.left === undefined ? paper.width - side.panel.width : 0, top: banded, width: side.panel.width, height: paper.height - banded }, side.panel.color, { name: "Sidebar panel" }));
    if (!index) objects.push(...pictures);
    for (const { page, top: at, block } of placed) {
      if (page !== index) continue;
      for (const { object, down: lower } of block.parts) {
        object.set({ top: at + lower });
        object.setCoords();
        objects.push(object);
      }
      if (block.field && block.parts.length) {
        const words = block.parts.map(({ object }) => object).filter((object) => object instanceof Textbox), left = Math.min(...words.map((object) => object.left));
        spots.push({ field: block.field, box: { left, top: at, width: Math.max(...words.map((object) => object.left + object.width)) - left, height: block.height } });
      }
      links.push(...block.links.map(({ box, address }) => ({ address, box: { ...box, top: box.top + at } })));
    }
    if (index && !cv.look.unnumbered) {
      const line = move(main), foot = (value: string, side: "left" | "right") =>
        drawText(theme, value, { left: side === "left" ? line.x : line.x + line.width - 110, top: bottom + 14, width: side === "left" ? line.width - 120 : 110 }, { size: 11, align: side, name: "Page note", ...(words.rtl ? { rtl: true } : {}) });
      const note = foot(words.page(index + 1, count), "right");
      objects.push(...(person.name ? [foot(person.name.length > 60 ? `${person.name.slice(0, 59)}…` : person.name, "left")] : []), note);
    }
    // Arabic pages are the same design seen in a mirror, with text that starts at the right.
    if (words.rtl) {
      for (const object of objects) { object.set({ left: paper.width - object.left - object.getScaledWidth() }); object.setCoords(); }
      for (const { box } of [...links, ...spots]) box.left = paper.width - box.left - box.width;
    }
    pages.push({ objects, links, spots });
  }
  return pages;
}

/** The gentlest settings that put a CV on one page, or null when it says too much for that. */
export async function fitCv(cv: Cv, paper: Paper, photo?: HTMLImageElement): Promise<CvLook | null> {
  const steps = tighter(cv.look), fits = async (look: CvLook) => (await layoutCv({ ...cv, look }, paper, { photo })).length === 1;
  let low = 0, high = steps.length - 1;
  if (!await fits(steps[high])) return null;
  while (low < high) { const middle = (low + high) >> 1; if (await fits(steps[middle])) high = middle; else low = middle + 1; }
  return steps[low];
}
