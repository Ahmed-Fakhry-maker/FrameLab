import { cache } from "fabric";
import { ARABIC_RANGE } from "./arabicFonts.ts";
import amiriRegular from "@fontsource/amiri/files/amiri-latin-400-normal.woff2?url";
import amiriBold from "@fontsource/amiri/files/amiri-latin-700-normal.woff2?url";
import amiriArabicRegular from "@fontsource/amiri/files/amiri-arabic-400-normal.woff2?url";
import amiriArabicBold from "@fontsource/amiri/files/amiri-arabic-700-normal.woff2?url";
import cairoRegular from "@fontsource/cairo/files/cairo-latin-400-normal.woff2?url";
import cairoBold from "@fontsource/cairo/files/cairo-latin-700-normal.woff2?url";
import cairoArabicRegular from "@fontsource/cairo/files/cairo-arabic-400-normal.woff2?url";
import cairoArabicBold from "@fontsource/cairo/files/cairo-arabic-700-normal.woff2?url";
import tajawalRegular from "@fontsource/tajawal/files/tajawal-latin-400-normal.woff2?url";
import tajawalBold from "@fontsource/tajawal/files/tajawal-latin-700-normal.woff2?url";
import tajawalArabicRegular from "@fontsource/tajawal/files/tajawal-arabic-400-normal.woff2?url";
import tajawalArabicBold from "@fontsource/tajawal/files/tajawal-arabic-700-normal.woff2?url";
import bebasRegular from "@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2?url";
import caveatRegular from "@fontsource/caveat/files/caveat-latin-400-normal.woff2?url";
import caveatBold from "@fontsource/caveat/files/caveat-latin-700-normal.woff2?url";
import dmSansRegular from "@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff2?url";
import dmSansBold from "@fontsource/dm-sans/files/dm-sans-latin-700-normal.woff2?url";
import dmSerifRegular from "@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff2?url";
import interRegular from "@fontsource/inter/files/inter-latin-400-normal.woff2?url";
import interBold from "@fontsource/inter/files/inter-latin-700-normal.woff2?url";
import loraRegular from "@fontsource/lora/files/lora-latin-400-normal.woff2?url";
import loraBold from "@fontsource/lora/files/lora-latin-700-normal.woff2?url";
import montserratRegular from "@fontsource/montserrat/files/montserrat-latin-400-normal.woff2?url";
import montserratBold from "@fontsource/montserrat/files/montserrat-latin-700-normal.woff2?url";
import oswaldRegular from "@fontsource/oswald/files/oswald-latin-400-normal.woff2?url";
import oswaldBold from "@fontsource/oswald/files/oswald-latin-700-normal.woff2?url";
import playfairRegular from "@fontsource/playfair-display/files/playfair-display-latin-400-normal.woff2?url";
import playfairBold from "@fontsource/playfair-display/files/playfair-display-latin-700-normal.woff2?url";
import spaceRegular from "@fontsource/space-grotesk/files/space-grotesk-latin-400-normal.woff2?url";
import spaceBold from "@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2?url";
import { readDoc } from "./doc.ts";
import { readCv } from "./cv.ts";
import { isFlat, walkLayers } from "./schema.ts";
import type { CanvasJson, Page } from "./schema.ts";

type FontFile = { weight: "400" | "700"; url: string; /** The letters it is for, when a family has more than one file. */ range?: string };
const files = (regular: string, bold?: string): FontFile[] =>
  [{ weight: "400", url: regular }, ...(bold ? [{ weight: "700" as const, url: bold }] : [])];
const arabic = (regular: string, bold: string): FontFile[] => files(regular, bold).map((file) => ({ ...file, range: ARABIC_RANGE }));
/** Every bundled family is published under the SIL Open Font License. */
const bundled: Record<string, FontFile[]> = {
  Amiri: [...files(amiriRegular, amiriBold), ...arabic(amiriArabicRegular, amiriArabicBold)],
  "Bebas Neue": files(bebasRegular),
  Cairo: [...files(cairoRegular, cairoBold), ...arabic(cairoArabicRegular, cairoArabicBold)],
  Caveat: files(caveatRegular, caveatBold),
  "DM Sans": files(dmSansRegular, dmSansBold),
  "DM Serif Display": files(dmSerifRegular),
  Inter: files(interRegular, interBold),
  Lora: files(loraRegular, loraBold),
  Montserrat: files(montserratRegular, montserratBold),
  Oswald: files(oswaldRegular, oswaldBold),
  "Playfair Display": files(playfairRegular, playfairBold),
  "Space Grotesk": files(spaceRegular, spaceBold),
  Tajawal: [...files(tajawalRegular, tajawalBold), ...arabic(tajawalArabicRegular, tajawalArabicBold)],
};
export const bundledFonts = Object.keys(bundled);
export const systemFonts = ["Arial", "Courier New", "Georgia", "Times New Roman", "Verdana"];
const generic = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui"]);

const loading = new Map<string, Promise<void>>();
/** Whether anything has used a bundled font yet. */
export const loadedFont = (family: string) => loading.has(family);
export function loadFont(family: string): Promise<void> {
  const sources = bundled[family];
  if (!sources) return Promise.resolve();
  let pending = loading.get(family);
  if (!pending) {
    pending = Promise.all(sources.map(async ({ weight, url, range }) => {
      const face = new FontFace(family, `url("${url}") format("woff2")`, { weight, ...(range ? { unicodeRange: range } : {}) });
      document.fonts.add(await face.load());
    })).then(() => cache.clearFontCache(family), () => { loading.delete(family); });
    loading.set(family, pending);
  }
  return pending;
}

export function fontsIn(canvas: CanvasJson) {
  const families = new Set<string>();
  walkLayers(canvas.objects, (layer) => {
    if (typeof layer.fontFamily === "string") families.add(layer.fontFamily);
    const runs = Array.isArray(layer.styles) ? (layer.styles as { style?: { fontFamily?: string } }[]) : [];
    for (const run of runs) if (run.style?.fontFamily) families.add(run.style.fontFamily);
  });
  return families;
}
export const loadFonts = (families: Iterable<string>) =>
  Promise.all([...families].map(loadFont)).then(() => undefined);

const sample = "mmmmmmmmmmlliWO0&@";
const checked = new Map<string, boolean>();
/** Whether text in this family will render with the real font on this device. */
export function fontAvailable(family: string) {
  if (bundled[family] || generic.has(family.toLowerCase())) return true;
  let available = checked.get(family);
  if (available === undefined) {
    const context = document.createElement("canvas").getContext("2d")!;
    const width = (font: string) => { context.font = `72px ${font}`; return context.measureText(sample).width; };
    const quoted = `"${family.replace(/["\\]/g, "")}"`;
    available = ["monospace", "serif", "sans-serif"].some((base) =>
      Math.abs(width(`${quoted}, ${base}`) - width(base)) > 0.01);
    checked.set(family, available);
  }
  return available;
}
export function missingFonts(pages: Page[]) {
  const families = new Set(pages.flatMap((page) =>
    page.type === "doc" ? [readDoc(page.json).look].flatMap(({ heading, body }) => [heading, body])
      : page.type === "cv" ? Object.values(readCv(page.json).look.fonts ?? {})
      : page.json && !isFlat(page) ? [...fontsIn(JSON.parse(page.json) as CanvasJson)] : []));
  return [...families].filter((family) => !fontAvailable(family)).sort();
}
/** A sensible starting choice when a font is unavailable. */
const chosen = new Map<string, string>();
/** Offer the same replacement the next time this font is missing. */
export const rememberFonts = (choices: Record<string, string>) =>
  Object.entries(choices).forEach(([family, choice]) => chosen.set(family, choice));

export function suggestFont(family: string) {
  const previous = chosen.get(family);
  if (previous !== undefined) return previous;
  if (/mono|code|courier/i.test(family)) return "Space Grotesk";
  if (/serif|roman|garamond|caslon|bodoni|times|georgia|didot/i.test(family) && !/sans/i.test(family))
    return "Lora";
  if (/script|hand|brush/i.test(family)) return "Caveat";
  if (/condensed|narrow|impact/i.test(family)) return "Oswald";
  return "DM Sans";
}

/** Font faces for an exported SVG, so artwork looks the same without FrameLab. */
export async function fontFaces(families: Iterable<string>) {
  const rules: string[] = [];
  for (const family of families) for (const { weight, url, range } of bundled[family] ?? []) {
    const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    rules.push(`@font-face{font-family:"${family}";font-weight:${weight};${range ? `unicode-range:${range};` : ""}src:url(data:font/woff2;base64,${btoa(binary)}) format("woff2")}`);
  }
  return rules.join("");
}
