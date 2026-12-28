// The order in which a line of Arabic is drawn when it also holds numbers or English words. No browser code.
import bidiFactory from "bidi-js";

type Bidi = { getEmbeddingLevels(text: string, direction: "ltr" | "rtl"): { levels: Uint8Array } };
// Not every tool here agrees on what the package's types mean.
const make = bidiFactory as unknown as () => Bidi;
let bidi: Bidi | undefined;
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
export const isRtl = (text: string) => RTL.test(text);
/** Phone numbers, addresses, and names such as "C++" keep their order. On their own, the rules for mixed text would turn them around. */
const WHOLE = /[+(]?\d[\d ().\-/]{5,}\d|[A-Za-z0-9]+[+#]+|(?:https?:\/\/|www\.)[!-~]+|[!-~]+@[!-~]+/g;
const YEARS = /^\d{4}\s*[-/]\s*\d{4}$/;

/** The same text with those as plain letters, which stay in order. */
export const steady = (text: string) => text.replace(WHOLE, (found) => YEARS.test(found) ? found : "A".repeat(found.length));

/** Letters that are drawn together, in one direction. */
export type BidiRun = { from: number; to: number; rtl: boolean };
/**
 * Cut a line of right-to-left text into runs, and give them in the order they are read. `at` is each one's
 * place from the left. `cut` says where a new look starts. A line in another language keeps that language's order.
 */
export function bidiRuns(letters: string[], cut: (index: number) => boolean = () => false, paragraph = letters.join("")): (BidiRun & { at: number })[] {
  if (!letters.length) return [];
  const text = steady(letters.join(""));
  const { levels } = (bidi ??= make()).getEmbeddingLevels(text, isRtl(paragraph) || !/\p{L}/u.test(paragraph) ? "rtl" : "ltr");
  const runs: (BidiRun & { level: number })[] = [];
  let offset = 0;
  letters.forEach((letter, index) => {
    const level = levels[offset], run = runs.at(-1);
    if (run && run.level === level && !cut(index)) run.to = index + 1; else runs.push({ from: index, to: index + 1, rtl: level % 2 === 1, level });
    offset += letter.length;
  });
  const order = runs.map((_, index) => index);
  for (let level = Math.max(...runs.map((run) => run.level)); level > 0; level--)
    for (let from = 0; from < order.length; from++) {
      let to = from;
      while (to < order.length && runs[order[to]].level >= level) to++;
      if (to > from) { order.splice(from, to - from, ...order.slice(from, to).reverse()); from = to; }
    }
  return runs.map(({ from, to, rtl }, index) => ({ from, to, rtl, at: order.indexOf(index) }));
}
