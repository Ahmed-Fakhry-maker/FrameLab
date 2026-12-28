// Cover letters. Each one belongs to a CV and uses its name, contact details, and look, so changing the
// CV changes its letters too. No browser code.
import { t } from "./i18n.ts";
import { bodyText, entryTitle, lineText, shownSections } from "./cv.ts";
import type { Body, Cv, Letter } from "./cv.ts";
import type { Finding } from "./cvCheck.ts";
import { wordsOf } from "./cvLanguage.ts";
import { sampleLetter } from "./letterSamples.ts";

/** Today, in the way dates are saved. */
export const dateOf = (day: Date) => `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
export const newLetter = (today = new Date()): Letter => ({ id: crypto.randomUUID(), date: dateOf(today), text: { lines: [[]] } });
/** The same letter for another job. What names the old job is left out, so it cannot be sent by mistake. */
export const nextLetter = ({ text }: Letter, today = new Date()): Letter => ({ ...newLetter(today), ...(text ? { text: structuredClone(text) } : {}) });

/** What to call a letter in lists: "Regional manager, Ridge & Trail". */
export const letterName = ({ role, company, recipient }: Letter) => [role, company].filter(Boolean).join(", ") || recipient || t("New letter");
/** "14 January 2027", or "January 14, 2027" on US Letter paper. */
export function letterDate({ date }: Letter, cv: Pick<Cv, "language">, us: boolean) {
  if (!date) return "";
  const [year, month, day] = date.split("-").map(Number);
  if (cv.language) return `${day} ${wordsOf(cv).months[month - 1]} ${year}`;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(us ? "en-US" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
/** Whether the reader is a team or a job title instead of someone's name. */
const isGroup = (name: string) => /\b(?:teams?|committee|department|board|office|manager|director|partner|recruiters?|recruitment|resources|hr|school|chair)\b|فريق|قسم|إدارة|لجنة|مدير/i.test(name);
export const greetingOf = (letter: Letter, cv: Pick<Cv, "language">) => {
  const { dear, dearTeam } = wordsOf(cv).letter, name = letter.recipient?.trim();
  return letter.greeting || (name && !isGroup(name) ? dear(name) : dearTeam);
};
export const signOffOf = (letter: Letter, cv: Pick<Cv, "language">, us: boolean) => {
  const { named, unnamed, us: american } = wordsOf(cv).letter, name = letter.recipient?.trim();
  return letter.signOff || (us ? american : name && !isGroup(name) ? named : unnamed);
};
/** Who the letter is for, one line under another. */
export const addressLines = ({ recipient, company, address }: Letter) => [recipient, company, ...(address ?? "").split("\n")].map((line) => line?.trim() ?? "").filter(Boolean);

/** Sentences to start from, made only from what the person has said. */
export function firstSentence({ role, company }: Letter, language: Cv["language"]) {
  if (!role && !company) return "";
  if (language === "ar") return `أتقدم بطلبي ${role ? `لوظيفة ${role}` : "للعمل"}${company ? ` لدى ${company}` : ""}.`;
  return `I am applying ${role ? `for the ${role} role` : "to work"}${company ? ` at ${company}` : ""}.`;
}
export const lastSentence = (language: Cv["language"]) => language === "ar" ? "يسعدني أن نتحدث في الوقت الذي يناسبكم. شكرًا لوقتكم." : "I would be glad to talk whenever suits you. Thank you for your time.";
/** Points from the CV with a result in them, which make good evidence. */
export function evidence(cv: Cv, most = 5): { point: string; from: string }[] {
  return shownSections(cv).filter(({ kind }) => kind === "experience" || kind === "projects" || kind === "volunteering").flatMap(({ entries }) => entries ?? [])
    .flatMap((entry) => (entry.text?.lines ?? []).map((line) => ({ point: lineText(line).trim(), from: entry.place || entryTitle(entry, cv.language) }))).filter(({ point }) => /\d/.test(point)).slice(0, most);
}
const irregular = new Set("built led ran cut grew won made set wrote taught brought sold kept took gave spoke spent held found drew drove chose began lead run manage teach train present mentor advise supervise direct care write design build plan".split(" "));
/** "Cut late deliveries by 9%" becomes "At Fern & Field, I cut late deliveries by 9%." */
export function evidenceSentence({ point, from }: { point: string; from: string }, language: Cv["language"]) {
  const [first] = point.split(" "), ended = /[.!?]$/.test(point) ? point : `${point}.`;
  if (language || !from || !/^[A-Z][a-z]+$/.test(first) || !(/ed$/.test(first) || irregular.has(first.toLowerCase()))) return ended;
  return `At ${from}, I ${ended[0].toLowerCase()}${ended.slice(1)}`;
}
/** Add a paragraph to a letter, in place of an empty last one. */
export function withParagraph(text: Body | undefined, words: string): Body {
  const lines = [...text?.lines ?? []];
  while (lines.length && !lineText(lines.at(-1)!).trim()) lines.pop();
  return { ...text, lines: [...lines, [{ text: words }]] };
}

const LONG = 400;
/** What to look at before sending a letter. */
export function letterFindings(cv: Cv, letter: Letter): Finding[] {
  const found: Finding[] = [], sample = letter.sample ? sampleLetter(letter.sample) : undefined, text = bodyText(letter.text), field = "letter/text", says = (name: string | undefined) => !!name && name.length > 2 && text.toLowerCase().includes(name.toLowerCase());
  const count = text.split(/\s+/).filter(Boolean).length;
  if (!text.trim()) return [{ text: t("This letter has no words of its own yet."), field }];
  if (sample) {
    const known = new Set((sample.text?.lines ?? []).map(lineText)), left = (letter.text?.lines ?? []).filter((line) => lineText(line).trim() && known.has(lineText(line)));
    if (left.length) found.push({ text: left.length === 1 ? t("A paragraph of example text is still here.") : t("{0} paragraphs of example text are still here.", left.length), field });
    if (letter.company && letter.company === sample.company) found.push({ text: t("It is still addressed to the example company, {0}.", letter.company), field: "letter/company" });
  }
  const other = cv.letters?.find((item) => item.id !== letter.id && item.company !== letter.company && says(item.company));
  if (other) found.push({ text: t("It mentions “{0}”, which is in another of your letters.", other.company!), field });
  else if (letter.company && !says(letter.company)) found.push({ text: t("It does not mention {0}. A line about why you want to work there helps.", letter.company), field });
  if (count > LONG) found.push({ text: t("It is {0} words long. Under {1} is easier to read.", count, LONG), field });
  return found;
}
