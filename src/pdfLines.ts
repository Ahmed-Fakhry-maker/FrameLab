// Puts the text of a PDF page back into lines that mean something: a wrapped sentence is one line, a
// bullet belongs to its words, and a job keeps the dates on its right. No browser code.
import { isSectionTitle } from "./cvImport.ts";
import type { Line } from "./cvImport.ts";
import type { Span } from "./doc.ts";
import type { Box } from "./paper.ts";
import { mainPiece, paragraphs } from "./pdfRead.ts";
import type { Paragraph, Piece } from "./pdfRead.ts";

import { bidiRuns, isRtl, steady } from "./bidi.ts";

type PageLink = { address: string; box: Box };
/** A bullet, or a number, at the start of a line. Some fonts keep their bullets where other letters are kept. */
const MARK = /^\s*(?:([•◦▪‣·●○■□➢➤✓*\uf0b7\uf0a7\uf0d8–—-])|(\d{1,3})[.)])(?:\s+|$)/u;
type Row = Line & { x: number; y: number; end: number; /** Where its last line of text is. */ last: number; height: number; /** One line on the page. */ one: boolean };

/** Many programs draw a bullet by itself. Put it back in front of its words. */
function withBullets(pieces: Piece[]): Piece[] {
  const alone = new Set<Piece>(), first = new Map<Piece, Piece>();
  for (const mark of pieces) {
    if (!MARK.test(mark.text) || !/^\s*\S{1,4}\s*$/.test(mark.text)) continue;
    const level = pieces.filter((piece) => piece !== mark && piece.text.trim() && Math.abs(piece.y - mark.y) < piece.size * 0.3);
    // A dash between two words is not a bullet, even when a file draws every letter by itself.
    if (level.some((piece) => piece.x < mark.x && mark.x - piece.x - piece.width < mark.size * 1.5)) continue;
    const next = level.filter((piece) => piece.x > mark.x && piece.x - mark.x - mark.width < piece.size * 3.5).sort((a, b) => a.x - b.x)[0];
    if (next && !first.has(next)) { first.set(next, mark); alone.add(mark); }
  }
  return pieces.flatMap((piece) => {
    const mark = first.get(piece);
    return alone.has(piece) ? [] : mark ? [{ ...piece, text: `${mark.text.trim()} ${piece.text.trimStart()}`, x: mark.x, width: piece.x + piece.width - mark.x }] : [piece];
  });
}
/** A line that is nothing but an email address, a website, or a phone number. */
const CONTACT = /^(?:\S+@\S+|\S+\.\p{L}{2,}(?:\/\S*)?|[+(\d][\d\s().+/-]{6,})$/u;
/** Which lines go on in the next one: those where its first word would not have fit any more. */
function breaksOf({ lines }: Paragraph, all: Paragraph[]): boolean[] {
  // Contact details one under another never go on in the next line, however narrow their column is.
  if (lines.filter(({ pieces }) => CONTACT.test(pieces.map(({ text }) => text).join("").trim())).length > 1) return lines.slice(1).map(() => true);
  return lines.slice(1).map((next, index) => {
    const before = lines[index], text = next.pieces.map((piece) => piece.text).join("").trim(), [word] = text.split(" ");
    // Lines that start in the same place show how wide this part of the page is.
    const right = Math.max(...all.flatMap((other) => other.lines).filter(({ x }) => Math.abs(x - before.x) < before.size * 3).map(({ x, width }) => x + width));
    return before.x + before.width + (word.length + 1) / Math.max(1, text.length) * next.width < right - before.size * 0.4;
  });
}

function rowsOf(paragraph: Paragraph, links: PageLink[], all: Paragraph[]): Row[] {
  const { lines } = paragraph, breaks = breaksOf(paragraph, all), rows: Row[] = [];
  const spansOf = (pieces: Piece[]): Span[] => pieces.map(({ text, bold, italic, x, y, width, size }) => {
    const link = links.find(({ box }) => x + width / 2 >= box.left && x + width / 2 <= box.left + box.width && y - size * 0.3 >= box.top && y - size * 0.3 <= box.top + box.height);
    return { text, ...(bold ? { b: true as const } : {}), ...(italic ? { i: true as const } : {}), ...(link ? { link: link.address } : {}) };
  });
  lines.forEach((part, index) => {
    const spans = spansOf(part.pieces), row = rows.at(-1);
    if (row && !breaks[index - 1]) {
      // Words cut in two at the end of a line are joined again.
      const before = row.spans.at(-1)!;
      if (/\p{Ll}\u00ad$/u.test(before.text)) before.text = before.text.slice(0, -1); else if (!/[\s-]$/.test(before.text) || /\s-$/.test(before.text)) before.text += " ";
      row.spans.push(...spans);
      Object.assign(row, { last: part.y, one: false, end: Math.max(row.end, part.x + part.width) });
    } else rows.push({ spans, size: Math.round(part.size * 10) / 10, ...(mainPiece([part]).bold ? { bold: true } : {}), x: part.x, y: part.y, last: part.y, end: part.x + part.width, height: part.size, one: true });
  });
  return rows;
}
/**
 * Arabic pages. A PDF has its letters from left to right as they are drawn, so put them back in the order
 * they are read. The page is then turned over, so that lines start at the left like any others.
 */
function turned(pieces: Piece[]): Piece[] {
  const rows: Piece[][] = [];
  for (const piece of [...pieces].sort((a, b) => a.y - b.y)) {
    const row = rows.findLast((items) => Math.abs(items[0].y - piece.y) < piece.size * 0.2);
    if (row) row.push(piece); else rows.push([piece]);
  }
  return rows.flatMap((row) => {
    const parts: Piece[][] = [];
    for (const piece of row.sort((a, b) => a.x - b.x)) {
      const last = parts.at(-1)?.at(-1);
      // Bullets and columns stay apart.
      if (last && piece.x - last.x - last.width < piece.size * 0.8 && !BULLET.test(piece.text) && !BULLET.test(last.text)) parts.at(-1)!.push(piece); else parts.push([piece]);
    }
    return parts.flatMap((part) => {
      const letters = part.flatMap((piece, index) => {
        const before = part[index - 1], gap = before && piece.x - before.x - before.width > piece.size * 0.16 && !/\s$/.test(before.text) && !/^\s/.test(piece.text);
        return [...(gap ? [{ text: " ", piece }] : []), ...[...piece.text].map((text) => ({ text: /[\ufb50-\ufdff\ufe70-\ufefc]/.test(text) ? text.normalize("NFKC") : text, piece }))];
      });
      // Turning everything around puts Arabic right. Numbers and other languages are then the wrong way around, and are turned back.
      const kept = steady(letters.map(({ text }) => text[0] ?? " ").join("")), marked = letters.map((letter, index) => ({ ...letter, sign: kept[index] === "A" ? "A" : letter.text }));
      const flipped = marked.reverse(), said = bidiRuns(flipped.map(({ sign }) => sign), undefined, flipped.map(({ text }) => text).join("")).flatMap(({ from, to, rtl }) => rtl ? flipped.slice(from, to) : flipped.slice(from, to).reverse());
      const left = part[0].x, right = Math.max(...part.map(({ x, width }) => x + width)), step = (right - left) / Math.max(1, said.length), found: Piece[] = [];
      said.forEach(({ text, piece }, index) => {
        const last = found.at(-1);
        if (last && last.op === piece.op) { last.text += text; last.width += step; } else found.push({ ...piece, text, x: -right + index * step, width: step });
      });
      return found;
    });
  });
}
const BULLET = /^\s*[•◦▪‣·●○■□➢➤✓*\uf0b7\uf0a7\uf0d8]\s*$/u;
const textOf = (row: Row) => row.spans.map(({ text }) => text).join("");
const without = (spans: Span[], letters: number): Span[] => { let left = letters; return spans.flatMap((span) => { const cut = Math.min(left, span.text.length); left -= cut; return cut < span.text.length ? [{ ...span, text: span.text.slice(cut) }] : []; }); };

/** The lines of one page, in the order the file writes them. */
export function pdfLines(pieces: Piece[], links: PageLink[] = []): Line[] {
  const rows: (Row & { /** Where a list item's words may go on. */ hang?: number })[] = [];
  let level = pieces.filter(({ angle }) => Math.abs(angle) < 1);
  const said = level.map(({ text }) => text).join("");
  if (isRtl(said) && (said.match(/\p{Script=Arabic}/gu)?.length ?? 0) > (said.match(/\p{Script=Latin}/gu)?.length ?? 0)) {
    level = turned(level);
    links = links.map(({ address, box }) => ({ address, box: { ...box, left: -box.left - box.width } }));
  }
  const all = paragraphs(withBullets(level));
  const written = all.flatMap((paragraph) => rowsOf(paragraph, links, all)), known = written.filter((row) => isSectionTitle(textOf(row)));
  // A title that is not a usual one looks the same as two others that are, and starts in the same place.
  const isTitle = (row: Row) => known.includes(row) || known.filter((other) => other.size === row.size && !!other.bold === !!row.bold && Math.abs(other.x - row.x) < 2).length > 1;
  for (const row of written) {
    const before = rows.at(-1), mark = MARK.exec(textOf(row)), level = before && Math.abs(before.y - row.y) < row.height * 0.35;
    if (before && level && before.one && row.x > before.x) {
      if (before.list && !textOf(before).trim()) { Object.assign(before, { ...row, list: before.list, hang: row.x }); continue; }
      // Some CVs have their titles beside the words, and some have two columns that start level.
      if (row.x > before.end && !isTitle(before) && !isTitle(row)) { before.spans.push({ text: "\t" }, ...row.spans); before.end = row.end; continue; }
    }
    // A long title in a narrow column.
    if (before && !level && row.y > before.last && row.y - before.last < row.height * 1.6 && isTitle(before) && isTitle(row) && !(known.includes(before) && known.includes(row))) {
      before.spans.push({ text: " " }, ...row.spans);
      before.last = row.last;
      continue;
    }
    // The rest of a list item is moved in, under its words and not under its bullet.
    if (before?.list && !mark && row.x > before.x - 1 && row.x < before.x + row.height * 3.5 && row.x > (before.hang === undefined ? before.x + 1 : before.hang - row.height * 0.5)
      && row.y - before.last > 0 && row.y - before.last < row.height * 1.75 && Math.abs(before.height - row.height) < 1 && !!before.bold === !!row.bold) {
      before.spans.push({ text: " " }, ...row.spans);
      before.last = row.last;
      continue;
    }
    if (mark) rows.push({ ...row, spans: without(row.spans, mark[0].length), list: mark[1] ? "bullet" : "number" }); else rows.push(row);
  }
  return rows.filter((row) => textOf(row).trim()).map(({ spans, size, bold, list }) => ({ spans, size, ...(bold ? { bold } : {}), ...(list ? { list } : {}) }));
}
