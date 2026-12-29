// The language of the CV editor's own words. The rest of FrameLab is in English, and the language a CV
// is written in is a separate choice (cvLanguage.ts).
import { arabic } from "./i18nArabic.ts";
import type { CvLanguage } from "./cvLanguage.ts";

export type UiLanguage = CvLanguage;
/** A translation, in every form that counting needs. The first value is the count. */
export type Words = string | ({ other: string } & Partial<Record<Intl.LDMLPluralRule, string>>);

// Only a language the person picked with the editor's language button is kept. The key before this one
// also kept Arabic whenever an Arabic CV was started, so every later CV opened its form in Arabic, even an
// English one, and it is not read.
const KEY = "framelab-cv-form-language", OLD_KEY = "framelab-cv-editor-language", plurals = new Intl.PluralRules("ar"), watchers = new Set<() => void>();
// Tests run these files without a browser.
const storage = () => { if (typeof document === "undefined") return null; try { return localStorage; } catch { return null; } };
const chosen = (): UiLanguage | null => { try { const value = storage()?.getItem(KEY); return value === "ar" || value === "en" ? value : null; } catch { return null; } };
try { storage()?.removeItem(OLD_KEY); } catch { /* Nothing to tidy. */ }
let language: UiLanguage = chosen() ?? "en";
export const uiLanguage = () => language;
/** The person's own choice, kept for every CV from now on. */
export function setUiLanguage(next: UiLanguage) {
  language = next;
  try { storage()?.setItem(KEY, next); } catch { /* It lasts until the page closes. */ }
  watchers.forEach((tell) => tell());
}
/** Words in this language on this page only, without changing the editor's saved choice. */
export function setPageLanguage(next: UiLanguage) { language = next; watchers.forEach((tell) => tell()); }
/** Until the person picks a language themselves, the form is in the language of the CV it edits. */
export function followCvLanguage(cv: UiLanguage) { if (!chosen() && language !== cv) setPageLanguage(cv); }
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
