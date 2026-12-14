// Printed page sizes. Artboards use 96 pixels per inch, the same as browsers.
export type Box = { left: number; top: number; width: number; height: number };

/** PDF files measure in points, 72 per inch. */
export const POINTS = 72 / 96;
export const paperSizes = [
  { id: "a4", name: "A4", width: 794, height: 1123, note: "210 × 297 mm" },
  { id: "letter", name: "Letter", width: 816, height: 1056, note: "8.5 × 11 in" },
];
export type Paper = (typeof paperSizes)[number];

/** The paper size an artboard matches, in either orientation. */
export const paperOf = ({ width, height }: { width: number; height: number }) =>
  paperSizes.find((paper) => (paper.width === width && paper.height === height) ||
    (paper.width === height && paper.height === width));

const right = (box: Box) => box.left + box.width;
const bottom = (box: Box) => box.top + box.height;
const shared = (a: Box, b: Box) =>
  Math.max(0, Math.min(right(a), right(b)) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(bottom(a), bottom(b)) - Math.max(a.top, b.top));
export const overlaps = (a: Box, b: Box) => shared(a, b) > 0;

/** Indexes of every box under box `from`, including boxes that are only under another one that moves. */
export function layersBelow(boxes: Box[], from: number) {
  const moved = new Set([from]);
  for (const index of moved)
    boxes.forEach((box, other) => {
      const above = boxes[index];
      // Line spacing lets neighboring text boxes touch or overlap slightly.
      if (box.top >= bottom(above) - 4 && box.left < right(above) && right(box) > above.left) moved.add(other);
    });
  moved.delete(from);
  return [...moved];
}

type Entry = { box: Box; index: number };
/** Split boxes into bands separated by an empty gap along one axis. */
function bands(entries: Entry[], start: (box: Box) => number, end: (box: Box) => number, gap: number) {
  const groups: Entry[][] = [];
  let reach = -Infinity;
  for (const entry of [...entries].sort((a, b) => start(a.box) - start(b.box))) {
    if (start(entry.box) >= reach + gap) groups.push([]);
    groups.at(-1)!.push(entry);
    reach = Math.max(reach, end(entry.box));
  }
  return groups;
}
/** Whether two side-by-side groups are columns, rather than one list such as jobs with dates beside them. */
function areColumns(a: Entry[], b: Entry[]) {
  const [few, many] = a.length < b.length ? [a, b] : [b, a];
  const paired = few.filter(({ box }) => many.some((other) =>
    Math.abs(other.box.top - box.top) <= Math.min(14, Math.min(other.box.height, box.height) * 0.6))).length;
  return paired <= few.length / 2;
}
function read(entries: Entry[]): Entry[] {
  if (entries.length < 2) return entries;
  const rows = bands(entries, (box) => box.top, bottom, -1);
  const columns = bands(entries, (box) => box.left, right, 4);
  if (columns.length > 1) {
    // Try each gap between columns, so a sidebar is read whole before the main text.
    for (let split = 1; split < columns.length; split++) {
      const before = columns.slice(0, split).flat(), after = columns.slice(split).flat();
      if (areColumns(before, after)) return [...read(before), ...read(after)];
    }
  }
  if (rows.length > 1) {
    // Take one row at a time: columns can start below a full-width name or heading.
    const [first, ...rest] = rows;
    return [...read(first), ...read(rest.flat())];
  }
  return [...entries].sort((a, b) =>
    (columns.length > 1 ? a.box.left - b.box.left : a.box.top - b.box.top) || a.index - b.index);
}
/**
 * The order a person would read these text boxes in, as indexes. Text that is
 * deliberately stacked keeps its layer order, because drawing order shows there.
 */
export function readingOrder(boxes: Box[]) {
  const stacked = boxes.some((a, i) => boxes.some((b, j) => j > i &&
    shared(a, b) > Math.min(a.width * a.height, b.width * b.height) * 0.4));
  const entries = boxes.map((box, index) => ({ box, index }));
  return (stacked ? entries : read(entries)).map(({ index }) => index);
}

/** Turn what someone typed into an address a PDF can open, or undefined when it is not one. */
export function linkAddress(typed: string): string | undefined {
  const value = typed.trim();
  if (/^(tel:)?\+?[\d\s().-]{5,}$/i.test(value)) return `tel:${value.replace(/^tel:/i, "").replace(/[^\d+]/g, "")}`;
  if (!value || value.length > 2000 || /\s/.test(value)) return undefined;
  if (/^[^@/:]+@[^@/:]+\.[^@/:]+$/.test(value)) return `mailto:${value}`;
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(value)) return value;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) && !/^[^/:]+:\d/.test(value) ? value : `https://${value}`);
    return /^https?:$/.test(url.protocol) && /\.[^.]|^localhost$/.test(url.hostname) ? url.href : undefined;
  } catch { return undefined; }
}
