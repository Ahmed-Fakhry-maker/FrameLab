// What a CV says, kept apart from how it looks. Templates draw this, so changing the template never
// touches the words. No browser code, so Node checks and the template builder use it directly.
import { joinSpans, parseSpans } from "./doc.ts";
import type { DocLook, Span } from "./doc.ts";
import { cvLanguageCodes, cvLanguages } from "./cvLanguage.ts";
import type { CvLanguage } from "./cvLanguage.ts";
import { linkAddress } from "./paper.ts";
import { fontRoles, paletteRoles } from "./schema.ts";
import type { FontRole, ListKind, PaletteRole } from "./schema.ts";

/** Standard sections. "custom" is for anything else, and needs its own title. */
export type SectionKind = "profile" | "experience" | "education" | "skills" | "languages" | "certificates" | "projects" | "publications" | "volunteering" | "awards" | "custom";
/** Their usual titles in English. */
export const sectionTitles = cvLanguages.en.titles;
export const sectionKinds = Object.keys(sectionTitles) as SectionKind[];

/** Paragraphs, or the items of a list. A line never contains a line break. */
export type Body = { list?: ListKind; lines: Span[][] };
/** A year, "2021", or a year and month, "2021-03". */
export type CvDate = string;
/** A job, a course, a project, a language: anything with a title of its own. */
export type Entry = {
  id: string;
  title: string;
  /** The employer, school, or client. */
  place?: string;
  from?: CvDate;
  /** Something that only has an end, such as a certificate, has no `from`. */
  to?: CvDate | "present";
  /** Dates in someone's own words, such as "Summer 2025", shown in place of the others. */
  when?: string;
  /** How well, such as "fluent" for a language. */
  level?: string;
  text?: Body;
  /** Where the work can be seen, such as its code or a demo. Only projects have them. */
  links?: CvLink[];
  /** Tools and technologies. Only projects have them. */
  tags?: string[];
  hidden?: true;
};
/** Sections are shown in the order they are kept in. */
export type Section = { id: string; kind: SectionKind; /** Replaces the usual title. */ title?: string; hidden?: true; text?: Body; entries?: Entry[] };
export type CvLink = { address: string; /** Shown in place of the address. */ label?: string };
export type Photo = { /** `asset:<id>`. */ src: string; width: number; height: number };
export type Person = { name: string; headline: string; email: string; phone: string; city: string; links: CvLink[]; photo?: Photo };
/** The paper size is the size of the page. */
export type CvLook = {
  template: string;
  /** Only what differs from the template's own colors and fonts. */
  colors?: Partial<Record<PaletteRole, string>>;
  fonts?: Partial<Record<FontRole, string>>;
  /** Text size and spacing as a share of the template's own. */
  size: number;
  spacing: number;
  margin: DocLook["margin"];
  /** Leaves out the name and page number at the foot of later pages. */
  unnumbered?: true;
};
/** A cover letter for one job. The name, contact details, and look are the CV's. */
export type Letter = {
  id: string; role?: string; company?: string;
  /** Who will read it: a name, or something like "Hiring team". */
  recipient?: string;
  /** Lines under the company. */
  address?: string;
  /** "2027-01-14". */
  date?: string;
  /** Only when they differ from what suits the reader. */
  greeting?: string; signOff?: string;
  text?: Body; /** The sample this started from. */ sample?: string;
};
export type Cv = {
  person: Person; sections: Section[]; look: CvLook;
  letters?: Letter[];
  /** The sample this started from. */
  sample?: string;
  /** The language it is written in, when that is not English. */
  language?: CvLanguage;
};

export const SECTION_LIMIT = 40, ENTRY_LIMIT = 200, LINE_LIMIT = 200, LETTER_LIMIT = 50;
/** For a project: how many tags, how long each one may be, and how many links. */
export const TAG_LIMIT = 15, TAG_LENGTH = 40, ENTRY_LINKS = 2;
export const sizeRange = { least: 0.8, most: 1.25 }, spacingRange = { least: 0.6, most: 1.5 };
export const newLook = (template = "cv-classic"): CvLook => ({ template, size: 1, spacing: 1, margin: "normal" });
const nobody = (): Person => ({ name: "", headline: "", email: "", phone: "", city: "", links: [] });
/** An empty CV, with the sections almost everyone needs. */
export const newCv = (template?: string): Cv => ({
  person: nobody(),
  sections: (["profile", "experience", "education", "skills"] as const).map((kind) => ({ id: crypto.randomUUID(), kind })),
  look: newLook(template),
});

// Reading a CV

export const lineText = (line: Span[]) => line.map(({ text }) => text).join("");
export const bodyText = (body: Body | undefined) => body?.lines.map(lineText).join("\n") ?? "";
export const sectionTitle = ({ kind, title }: Pick<Section, "kind" | "title">, language: CvLanguage = "en") => title || cvLanguages[language].titles[kind];
/** "Operations Manager, Fern & Field" */
export const entryTitle = ({ title, place }: Pick<Entry, "title" | "place">, language: CvLanguage = "en") => [title, place].filter(Boolean).join(cvLanguages[language].comma);

export function formatDate(date: CvDate | "present", language: CvLanguage = "en") {
  const { months, present } = cvLanguages[language];
  if (date === "present") return present;
  const [year, month] = date.split("-");
  return month ? `${months[Number(month) - 1]} ${year}` : year;
}
export function entryDates({ from, to, when }: Pick<Entry, "from" | "to" | "when">, language: CvLanguage = "en") {
  if (when) return when;
  return [...new Set([from, to])].flatMap((date) => date ? [formatDate(date, language)] : []).join(" – ");
}
/** Ways to reach someone, in the order CVs list them, with what each one opens. */
export function contacts({ email, phone, links, city }: Person): { text: string; link?: string }[] {
  return [
    { text: email, link: email }, { text: phone, link: phone.replace(/[^\d+]/g, "") },
    ...links.map(shownLink), { text: city },
  ].filter(({ text }) => text);
}
const shownLink = ({ address, label }: CvLink): { text: string; link: string } => ({ text: label || address, link: address });
/** A project's links, shown and opened as the person's own are. */
export const entryLinks = ({ links = [] }: Pick<Entry, "links">) => links.map(shownLink);
/** "TypeScript, React" */
export const tagLine = ({ tags = [] }: Pick<Entry, "tags">, language: CvLanguage = "en") => tags.join(cvLanguages[language].comma);
/** Tags as typed in one box: commas part them, in English or Arabic, and each is written once. */
export const splitTags = (text: string) => [...new Set(text.split(/[,،\n]/).map((tag) => tag.trim()).filter(Boolean))];
/** Whether an entry has tags or links, so it needs more than one line. */
export const hasExtras = ({ tags, links }: Entry) => !!(tags?.length || links?.length);

const hasText = (body: Body | undefined) => !!bodyText(body).trim();
const saysSomething = (entry: Entry) => !!(entry.title.trim() || entry.place || entryDates(entry) || hasText(entry.text) || hasExtras(entry));
/** The sections to draw: nothing hidden, and no titles with nothing under them. */
export const shownSections = ({ sections }: Cv): Section[] => sections.flatMap((section) => {
  if (section.hidden) return [];
  const { entries: all, text, ...rest } = section, entries = all?.filter((entry) => !entry.hidden && saysSomething(entry));
  if (!entries?.length && !hasText(text)) return [];
  return [{ ...rest, ...(hasText(text) ? { text } : {}), ...(entries?.length ? { entries } : {}) }];
});

/** Whether nobody has said anything in this CV yet. */
export const isUntouched = (cv: Cv) => !cv.letters?.length && !contacts(cv.person).length && !cv.person.name && !cv.person.headline && !cv.person.photo && !cv.sections.some(({ text, entries, title }) => title || hasText(text) || entries?.some(saysSomething));

/**
 * Sample words that are still in a CV, so nobody sends them by accident. Job titles, cities, skills,
 * and languages are left out: they can be true for the person using the sample too.
 */
export function sampleLeft(cv: Cv, sample: Cv): { /** The section, or nothing for the contact details. */ section?: string; text: string }[] {
  const left: { section?: string; text: string }[] = [], { person } = cv;
  for (const key of ["name", "email", "phone"] as const) if (person[key] && person[key] === sample.person[key]) left.push({ text: person[key] });
  const links = new Set(sample.person.links.map(({ address }) => address));
  for (const { address } of person.links) if (links.has(address)) left.push({ text: address });
  const told = ({ sections }: Cv) => sections.filter(({ kind }) => kind !== "skills" && kind !== "languages").flatMap((section) => [
    ...(section.text?.lines ?? []).map((line) => ({ section: section.id, text: lineText(line) })),
    ...(section.entries ?? []).flatMap((entry) => [
      ...(entry.place ? [{ section: section.id, text: entryTitle(entry) }] : []),
      ...(entry.links ?? []).map(({ address }) => ({ section: section.id, text: address })),
      ...(entry.text?.lines ?? []).map((line) => ({ section: section.id, text: lineText(line) })),
    ]),
  ]);
  const known = new Set(told(sample).map(({ text }) => text));
  return [...left, ...told({ ...cv, sections: shownSections(cv) }).filter(({ text }) => text.trim() && known.has(text))];
}

// Saved files

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const oneOf = <T extends string>(value: unknown, options: readonly T[]) => options.includes(value as T) ? value as T : undefined;
/** One line of plain text. */
const words = (value: unknown) => typeof value === "string" ? value.replace(/\s*[\r\n]+\s*/g, " ") : "";
const within = (value: unknown, { least, most }: { least: number; most: number }) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(least, Math.min(most, value)) : 1;
const date = (value: unknown) => typeof value === "string" && /^\d{4}(-(0[1-9]|1[0-2]))?$/.test(value) ? value : undefined;
const list = (value: unknown, limit: number): unknown[] => {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > limit) throw new Error("Invalid CV");
  return value;
};
/** Leave out what is empty, so the same CV is always written the same way. */
const compact = <T extends object>(value: T) => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined && item !== "")) as T;

function parseBody(value: unknown): Body | undefined {
  if (!isObject(value)) return undefined;
  const kind = oneOf(value.list, ["bullet", "number"] as const);
  const lines = list(value.lines, LINE_LIMIT).map((line) => joinSpans(parseSpans(line).map((span) => ({ ...span, text: span.text.replace(/\n+/g, " ") }))));
  return lines.length ? { ...(kind ? { list: kind } : {}), lines } : undefined;
}
/** Links that open something, and nothing else. */
const parseLinks = (value: unknown) => list(value, LINE_LIMIT).flatMap((link): CvLink[] => {
  const address = isObject(link) ? words(link.address).trim() : "";
  return address && address.length <= 2000 && linkAddress(address) ? [compact({ address, label: words((link as CvLink).label) })] : [];
});
function parseExtras(entry: Record<string, unknown>): Pick<Entry, "links" | "tags"> {
  const links = parseLinks(entry.links).slice(0, ENTRY_LINKS);
  const tags = [...new Set(list(entry.tags, LINE_LIMIT).flatMap((tag) => splitTags(words(tag))).map((tag) => [...tag].slice(0, TAG_LENGTH).join("").trim()))].slice(0, TAG_LIMIT);
  return { ...(links.length ? { links } : {}), ...(tags.length ? { tags } : {}) };
}
function parsePerson(value: unknown): Person {
  if (!isObject(value)) return nobody();
  const { photo } = value;
  const links = parseLinks(value.links);
  const size = (side: unknown): side is number => typeof side === "number" && side >= 1 && side <= 20_000;
  const pictured = isObject(photo) && typeof photo.src === "string" && /^asset:[a-f0-9]{64}$/.test(photo.src) && size(photo.width) && size(photo.height)
    ? { photo: { src: photo.src, width: photo.width, height: photo.height } } : {};
  return {
    name: words(value.name), headline: words(value.headline), email: words(value.email), phone: words(value.phone), city: words(value.city),
    links, ...pictured,
  };
}
function parseLook(value: unknown): CvLook {
  const plain = newLook();
  if (!isObject(value)) return plain;
  const { template, margin } = value, given = (part: unknown) => isObject(part) ? part : {};
  const colors = paletteRoles.flatMap((role) => { const color = given(value.colors)[role]; return typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? [[role, color.toLowerCase()]] : []; });
  const fonts = fontRoles.flatMap((role) => { const font = given(value.fonts)[role]; return typeof font === "string" && font.trim() && font.length <= 80 ? [[role, font]] : []; });
  return {
    template: typeof template === "string" && template && template.length <= 100 ? template : plain.template,
    ...(colors.length ? { colors: Object.fromEntries(colors) } : {}), ...(fonts.length ? { fonts: Object.fromEntries(fonts) } : {}),
    size: within(value.size, sizeRange), spacing: within(value.spacing, spacingRange),
    margin: oneOf(margin, ["narrow", "normal", "wide"] as const) ?? plain.margin,
    ...(value.unnumbered === true ? { unnumbered: true } : {}),
  };
}
/** Check a saved CV. Small mistakes are put right, and anything that is not a CV is refused. */
export function parseCv(value: unknown): Cv {
  if (!isObject(value) || !Array.isArray(value.sections)) throw new Error("Invalid CV");
  const ids = new Set<string>();
  const identity = (id: unknown) => {
    const kept = typeof id === "string" && id && id.length <= 100 && !ids.has(id) ? id : crypto.randomUUID();
    ids.add(kept);
    return kept;
  };
  const shy = (item: Record<string, unknown>) => item.hidden === true ? true as const : undefined;
  const sections = list(value.sections, SECTION_LIMIT).map((section): Section => {
    if (!isObject(section)) throw new Error("Invalid CV");
    const id = identity(section.id), kind = oneOf(section.kind, sectionKinds) ?? "custom", entries = list(section.entries, ENTRY_LIMIT).map((entry): Entry => {
      if (!isObject(entry)) throw new Error("Invalid CV");
      return {
        id: identity(entry.id), title: words(entry.title),
        ...compact({
          place: words(entry.place), from: date(entry.from), to: entry.to === "present" ? entry.to : date(entry.to),
          when: words(entry.when), level: words(entry.level), text: parseBody(entry.text), hidden: shy(entry),
        }),
        ...(kind === "projects" ? parseExtras(entry) : {}),
      };
    });
    return {
      id, kind,
      ...compact({ title: words(section.title), hidden: shy(section), text: parseBody(section.text), entries: entries.length ? entries : undefined }),
    };
  });
  const named = (sample: unknown) => typeof sample === "string" && sample.length <= 100 ? sample : undefined;
  const letters = list(value.letters, LETTER_LIMIT).map((letter): Letter => {
    if (!isObject(letter)) throw new Error("Invalid CV");
    const { address, date: day } = letter;
    return {
      id: identity(letter.id),
      ...compact({
        role: words(letter.role), company: words(letter.company), recipient: words(letter.recipient),
        address: typeof address === "string" ? address.replace(/\r\n?/g, "\n").split("\n").slice(0, 8).join("\n") : "",
        date: typeof day === "string" && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(day) ? day : "",
        greeting: words(letter.greeting), signOff: words(letter.signOff), text: parseBody(letter.text), sample: named(letter.sample),
      }),
    };
  });
  const sample = named(value.sample), language = oneOf(value.language, cvLanguageCodes);
  return {
    person: parsePerson(value.person), sections, look: parseLook(value.look),
    ...(letters.length ? { letters } : {}), ...(sample ? { sample } : {}),
    ...(language && language !== "en" ? { language } : {}),
  };
}
export const readCv = (json: string | null): Cv => json ? parseCv(JSON.parse(json)) : newCv();
/** Always written the same way, so undo and other tabs only notice real changes. */
export const writeCv = (cv: Cv) => JSON.stringify(parseCv(cv));
