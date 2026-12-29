// A CV or letter in other forms: names for its files, plain text for online forms, and JSON Resume, an
// open format other CV tools can read. No browser code.
import { bodyText, contacts, entryDates, entryTitle, hasExtras, lineText, sectionTitle, shownSections, tagLine } from "./cv.ts";
import type { Body, Cv, Entry, Letter, SectionKind } from "./cv.ts";
import { addressLines, greetingOf, letterDate, signOffOf } from "./cvLetter.ts";
import { linkAddress } from "./paper.ts";

const slug = (text: string) => text.normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60);
/** "Maya-Holloway-CV", or "Maya-Holloway-Letter-Ridge-Trail". Hiring teams keep many files, so each says whose it is. */
export function fileName({ person }: Pick<Cv, "person">, what: "cv" | "letter" | "both", letter?: Letter) {
  const job = letter && (letter.company || letter.role), kind = { cv: "CV", letter: "Letter", both: "CV-and-letter" }[what];
  return [slug(person.name), kind, what === "cv" || !job ? "" : slug(job)].filter(Boolean).join("-");
}
/** One name per page for pictures: Name-CV.png for one page, Name-CV-1.png and on for more. */
export const pictureNames = (base: string, pages: number, extension: string) =>
  Array.from({ length: pages }, (_, index) => `${base}${pages > 1 ? `-${index + 1}` : ""}.${extension}`);
/** What the file says about itself, for readers and search. */
export const fileInfo = ({ person, language }: Cv, what: "cv" | "letter" | "both") => {
  const kind = { cv: "CV", letter: "Cover letter", both: "CV and cover letter" }[what], name = person.name.trim();
  return { title: [name, kind].filter(Boolean).join(" – "), author: name, subject: [kind, person.headline.trim()].filter(Boolean).join(": "), language: language ?? "en" };
};

// Plain text

const said = (body: Body | undefined) => (body?.lines ?? []).filter((line) => lineText(line).trim()).map((line, index) => `${body!.list === "bullet" ? "- " : body!.list === "number" ? `${index + 1}. ` : ""}${lineText(line).trim()}`);
export function cvText(cv: Cv) {
  const { person, language } = cv, parts = [[person.name, person.headline, ...contacts(person).map(({ text }) => text)].filter((text) => text.trim()).join("\n")];
  for (const section of shownSections(cv)) {
    const title = sectionTitle(section, language), entries = section.entries ?? [], short = entries.every((entry) => !entry.text && !entry.place && !entryDates(entry) && !hasExtras(entry));
    const lines = entries.map((entry) => short ? [[entry.title, entry.level].filter(Boolean).join(": ")]
      // Plain text has no links of its own, so the address is written out, after its label when it has one.
      : [[entryTitle(entry, language), entry.level].filter(Boolean).join(", "), entryDates(entry, language), tagLine(entry, language),
        ...(entry.links ?? []).map(({ address, label }) => label ? `${label}: ${address}` : address), ...said(entry.text)].filter(Boolean));
    parts.push([title.toUpperCase(), ...said(section.text), ...(entries.length ? [lines.map((entry) => entry.join("\n")).join(short ? "\n" : "\n\n")] : [])].join("\n"));
  }
  return `${parts.filter(Boolean).join("\n\n")}\n`;
}
export function letterText(cv: Cv, letter: Letter, us: boolean) {
  const { person } = cv, body = letter.text?.list ? [said(letter.text).join("\n")] : said(letter.text);
  return `${[[person.name, ...contacts(person).map(({ text }) => text)].filter((text) => text.trim()).join("\n"), letterDate(letter, cv, us), addressLines(letter).join("\n"),
    greetingOf(letter, cv), ...body, [signOffOf(letter, cv, us), person.name].filter(Boolean).join("\n")].filter(Boolean).join("\n\n")}\n`;
}

// JSON Resume, https://jsonresume.org/schema

/** Leave out what is empty. */
const filled = <T extends object>(value: T) => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined && item !== "" && !(Array.isArray(item) && !item.length))) as Partial<T>;
/** Words of an entry: points in a list, and anything else as a summary. */
const wordsOf = (text: Body | undefined) => text?.list ? { highlights: text.lines.map(lineText).filter((line) => line.trim()) } : { summary: bodyText(text).trim() };
const both = ({ from, to, when }: Entry) => ({ startDate: from, endDate: to === "present" ? undefined : to, "x-present": to === "present" && !from ? true : undefined, "x-dates": when });
const dayOf = ({ from, to }: Entry) => to && to !== "present" ? to : from;
const lines = (text: Body | undefined) => (text?.lines ?? []).map(lineText).filter((line) => line.trim());
/** A web address as it opens. */
const address = (link: string) => linkAddress(link) ?? link;
/** A project's links and tags. `url` has room for one bare address, so a second one, or a label, is kept beside it. */
const shownAt = ({ links = [], tags }: Entry) => ({ url: links[0] && address(links[0].address), keywords: tags, "x-links": links.length > 1 || links[0]?.label ? links : undefined });
/** One entry of each kind, under the names the format uses. */
const entryAs: Partial<Record<SectionKind, { key: string; entry: (entry: Entry) => object; /** A line that has no details of its own. */ line: (text: string) => object }>> = {
  experience: { key: "work", entry: (entry) => ({ name: entry.place, position: entry.title, ...both(entry), ...wordsOf(entry.text), "x-level": entry.level }), line: (summary) => ({ summary }) },
  volunteering: { key: "volunteer", entry: (entry) => ({ organization: entry.place, position: entry.title, ...both(entry), ...wordsOf(entry.text), "x-level": entry.level }), line: (summary) => ({ summary }) },
  education: { key: "education", entry: (entry) => ({ institution: entry.place, area: entry.title, ...both(entry), score: entry.level, ...(entry.text?.list ? { courses: lines(entry.text) } : { "x-summary": bodyText(entry.text).trim() }) }), line: (area) => ({ area }) },
  awards: { key: "awards", entry: (entry) => ({ title: entry.title, awarder: entry.place, date: dayOf(entry), "x-dates": entry.when, "x-level": entry.level, summary: lines(entry.text).join("\n") }), line: (title) => ({ title }) },
  certificates: { key: "certificates", entry: (entry) => ({ name: entry.title, issuer: entry.place, date: dayOf(entry), "x-dates": entry.when, "x-level": entry.level, "x-summary": lines(entry.text).join("\n") }), line: (name) => ({ name }) },
  publications: { key: "publications", entry: (entry) => ({ name: entry.title, publisher: entry.place, releaseDate: dayOf(entry), "x-dates": entry.when, "x-level": entry.level, summary: lines(entry.text).join("\n") }), line: (name) => ({ name }) },
  projects: { key: "projects", entry: (entry) => ({ name: entry.title, entity: entry.place, ...shownAt(entry), ...both(entry), ...(entry.text?.list ? { highlights: lines(entry.text) } : { description: bodyText(entry.text).trim() }), "x-level": entry.level }), line: (name) => ({ name }) },
  skills: { key: "skills", entry: (entry) => ({ name: [entry.title, entry.place].filter(Boolean).join(", "), level: entry.level, keywords: lines(entry.text) }), line: (name) => ({ name }) },
  languages: { key: "languages", entry: (entry) => ({ language: entry.title, fluency: entry.level }), line: (language) => ({ language }) },
};
export type JsonResume = Record<string, unknown> & { basics?: Record<string, unknown> };
/**
 * The parts of a CV that are shown. The format has no place for some things, such as sections with a
 * title of someone's own, so those are kept under names that start with "x-", which other tools skip.
 */
export function jsonResume(cv: Cv): JsonResume {
  const { person, language } = cv, shown = shownSections(cv), [first, ...rest] = shown.filter(({ kind }) => kind === "profile"), resume: Record<string, unknown[]> = {};
  for (const { kind, text, entries } of shown) {
    const as = entryAs[kind];
    if (as) (resume[as.key] ??= []).push(...lines(text).map((line) => as.line(line)), ...(entries ?? []).map((entry) => filled(as.entry(entry))));
  }
  const own = [...rest, ...shown.filter(({ kind }) => kind === "custom")];
  return {
    $schema: "https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json",
    basics: filled({
      name: person.name, label: person.headline, email: person.email, phone: person.phone, url: person.links[0] && address(person.links[0].address),
      summary: bodyText(first?.text).trim(), location: person.city ? { address: person.city } : undefined,
      profiles: person.links.slice(1).map(({ address: link, label }) => ({ network: label ?? new URL(address(link)).hostname.replace(/^www\./, ""), url: address(link) })),
    }),
    ...resume,
    ...(own.length ? { "x-sections": own.map(({ text, entries, ...section }) => ({
      title: sectionTitle(section, language), ...filled({ list: text?.list, lines: lines(text) }),
      ...(entries ? { entries: entries.map((entry) => filled({ title: entry.title, place: entry.place, ...both(entry), level: entry.level, ...wordsOf(entry.text) })) } : {}),
    })) } : {}),
    "x-order": shown.map((section) => filled({ kind: section.kind, title: section.title })),
    ...(language ? { "x-language": language } : {}),
  };
}
