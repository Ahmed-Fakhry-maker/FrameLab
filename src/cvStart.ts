// How someone starts a CV: which templates suit them, and the links that carry their choice to the editor.
// The website and the editor both use this, so it has no browser or editor code.
import type { Industry, Level } from "./cvInfo.ts";

/** Whether employers in a country expect a photo on a CV. Where habits vary, it is left to the person. */
type PhotoHabit = "avoid" | "usual";
export type Country = { code: string; name: string; /** US Letter paper instead of A4. */ letter?: true; photo?: PhotoHabit };
export const countries: Country[] = [
  { code: "AU", name: "Australia", photo: "avoid" }, { code: "AT", name: "Austria", photo: "usual" }, { code: "BE", name: "Belgium" },
  { code: "BR", name: "Brazil" }, { code: "CA", name: "Canada", letter: true, photo: "avoid" }, { code: "DK", name: "Denmark" },
  { code: "EG", name: "Egypt" }, { code: "FI", name: "Finland" }, { code: "FR", name: "France" }, { code: "DE", name: "Germany", photo: "usual" },
  { code: "IN", name: "India" }, { code: "ID", name: "Indonesia" }, { code: "IE", name: "Ireland", photo: "avoid" }, { code: "IT", name: "Italy" },
  { code: "JP", name: "Japan", photo: "usual" }, { code: "KE", name: "Kenya" }, { code: "MY", name: "Malaysia" }, { code: "MX", name: "Mexico", letter: true },
  { code: "NL", name: "Netherlands" }, { code: "NZ", name: "New Zealand", photo: "avoid" }, { code: "NG", name: "Nigeria" }, { code: "NO", name: "Norway" },
  { code: "PK", name: "Pakistan" }, { code: "PH", name: "Philippines" }, { code: "PL", name: "Poland" }, { code: "PT", name: "Portugal" },
  { code: "SA", name: "Saudi Arabia" }, { code: "SG", name: "Singapore" }, { code: "ZA", name: "South Africa" }, { code: "ES", name: "Spain" },
  { code: "SE", name: "Sweden" }, { code: "CH", name: "Switzerland", photo: "usual" }, { code: "TR", name: "Turkey" }, { code: "AE", name: "United Arab Emirates" },
  { code: "GB", name: "United Kingdom", photo: "avoid" }, { code: "US", name: "United States", letter: true, photo: "avoid" },
];
export const country = (code: string | null | undefined) => countries.find((item) => item.code === code);
/** The country in a browser's language, such as "en-GB". A guess that people can change. */
export const countryOf = (language: string | undefined) => country(/-([A-Z]{2})\b/.exec(language ?? "")?.[1])?.code;

/** What the suggestions need to know about a template. */
export type Choice = { id: string; industry: Industry; level: Level; ats: boolean; photo: boolean };
export type Answers = { industry?: string; level?: string; country?: string };
/** The templates that suit someone best, with the reasons. One of them can always be read by applicant tracking systems. */
export function suggest(choices: Choice[], { industry, level, country: code }: Answers, count = 3): { id: string; reasons: string[] }[] {
  const habit = country(code)?.photo;
  const ranked = choices.filter(({ photo }) => !(photo && habit === "avoid")).map((choice, index) => ({
    choice, index,
    score: (choice.industry === industry ? 6 : 0) + (choice.level === level ? 4 : 0) + (choice.ats ? 2 : 0) + (choice.photo && habit === "usual" ? 3 : 0),
  })).sort((a, b) => b.score - a.score || a.index - b.index).map(({ choice }) => choice);
  const best = ranked.slice(0, count);
  if (!best.some(({ ats }) => ats)) best.splice(-1, 1, ranked.find(({ ats }) => ats) ?? best.at(-1)!);
  return best.map((choice) => ({
    id: choice.id,
    reasons: [
      ...(choice.industry === industry ? [`Made for ${choice.industry.toLowerCase()}`] : []), ...(choice.level === level ? [`Suits this stage: ${choice.level.toLowerCase()}`] : []),
      ...(choice.ats ? ["ATS-friendly"] : []), ...(choice.photo ? [habit === "usual" ? `Has a photo, as is usual in ${country(code)!.name}` : "Has a photo"] : []),
    ],
  }));
}

/** Something new to open in the editor. */
export type Start =
  | { kind: "cv"; template: string; /** US Letter paper instead of A4. */ letterPaper?: boolean; /** Filled in with sample words. */ example?: boolean; /** With the matching cover letter. */ withLetter?: boolean; /** Written in Arabic, from right to left. */ arabic?: boolean }
  | { kind: "artboard" | "board" | "doc" | "sheet" | /** A CV from a file. */ "import" }
  /** A copy of a CV someone shared by link. The CV is in the link's #, which no server receives. */
  | { kind: "shared"; code: string };
export const EDITOR = "/editor/";
export function startLink(start: Start) {
  if (start.kind === "shared") return `${EDITOR}?new=shared#${start.code}`;
  if (start.kind !== "cv") return `${EDITOR}?new=${start.kind}`;
  const { template, letterPaper, example, withLetter, arabic } = start;
  return `${EDITOR}?new=cv&template=${encodeURIComponent(template)}${letterPaper ? "&paper=letter" : ""}${example ? "&words=example" : ""}${withLetter ? "&with=letter" : ""}${arabic ? "&language=ar" : ""}`;
}
/** Read a link made by `startLink`. Anything else opens the editor as usual. */
export function readStart(search: string, hash = ""): Start | null {
  const given = new URLSearchParams(search), kind = given.get("new");
  if (kind === "shared") return hash.length > 1 ? { kind, code: hash.slice(1) } : null;
  if (kind === "artboard" || kind === "board" || kind === "doc" || kind === "sheet" || kind === "import") return { kind };
  if (kind !== "cv") return null;
  return {
    kind, template: given.get("template")?.slice(0, 100) || "cv-classic", letterPaper: given.get("paper") === "letter",
    example: given.get("words") === "example", withLetter: given.get("with") === "letter", ...(given.get("language") === "ar" ? { arabic: true } : {}),
  };
}
