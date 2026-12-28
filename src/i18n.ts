// The language of the CV editor's own words. The rest of FrameLab is in English, and the language a CV
// is written in is a separate choice (cvLanguage.ts).
import { arabic } from "./i18nArabic.ts";
import type { CvLanguage } from "./cvLanguage.ts";

export type UiLanguage = CvLanguage;
/** A translation, in every form that counting needs. The first value is the count. */
export type Words = string | ({ other: string } & Partial<Record<Intl.LDMLPluralRule, string>>);

const KEY = "framelab-cv-editor-language", plurals = new Intl.PluralRules("ar"), watchers = new Set<() => void>();
// Tests run these files without a browser.
const saved = () => { if (typeof document === "undefined") return null; try { return localStorage.getItem(KEY); } catch { return null; } };
let language: UiLanguage = saved() === "ar" ? "ar" : "en";
export const uiLanguage = () => language;
export function setUiLanguage(next: UiLanguage) {
  language = next;
  try { localStorage.setItem(KEY, next); } catch { /* It lasts until the page closes. */ }
  watchers.forEach((tell) => tell());
}
/** Words in this language on this page only, without changing the editor's saved choice. */
export function setPageLanguage(next: UiLanguage) { language = next; watchers.forEach((tell) => tell()); }
/** The language for someone who has not chosen one yet. */
export function suggestUiLanguage(next: UiLanguage) { if (!saved()) setUiLanguage(next); }
export const watchUiLanguage = (tell: () => void) => { watchers.add(tell); return () => { watchers.delete(tell); }; };

/** The words in the editor's language, with values in place of {0}, {1}, and so on. */
export function t(text: string, ...values: (string | number)[]) {
  const found: Words | undefined = language === "ar" ? arabic[text] : undefined;
  const words = !found ? text : typeof found === "string" ? found : found[plurals.select(Number(values[0]))] ?? found.other;
  // Names, phone numbers, and addresses keep their own direction inside an Arabic sentence.
  const own = (value: string | number) => found && typeof value === "string" ? `\u2068${value}\u2069` : String(value);
  return values.length ? words.replace(/\{(\d)\}/g, (all, at) => own(values[Number(at)] ?? all)) : words;
}
/** Marks words that `t` translates later, where they are shown. */
export const later = <Text extends string>(text: Text) => text;
