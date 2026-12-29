// Turns the lines of someone's CV, from any kind of file, into a CV that can be edited. Files say how
// text looks, not what it means, so this works from section titles, dates, and bold lines. What it is
// not sure about is marked, and words that fit nowhere go to a section of their own, so none are lost.
// No browser code.
import { t } from "./i18n.ts";
import { contacts, ENTRY_LINKS, hasExtras, LINE_LIMIT, lineText, newCv, parseCv, sectionKinds, sectionTitle, TAG_LENGTH } from "./cv.ts";
import type { Body, Cv, CvDate, CvLink, Entry, Section, SectionKind } from "./cv.ts";
import type { JsonResume } from "./cvExport.ts";
import { cvLanguages } from "./cvLanguage.ts";
import type { CvLanguage } from "./cvLanguage.ts";
import type { Span } from "./doc.ts";
import { linkAddress } from "./paper.ts";
import type { CanvasJson, Layer, ListKind, Page } from "./schema.ts";

export type Line = {
  /** Things set apart on one line, such as a job and its dates, have a tab between them. */
  spans: Span[];
  /** Height of the letters, compared with other lines of the same file. */ size?: number;
  bold?: boolean; list?: ListKind;
  /** Heading level in a Word file. */ level?: number;
  /** What the line is, when the file says so. */ role?: "name" | "headline" | "contact" | "section" | "title" | "dates" | "text";
};
export type Imported = {
  cv: Cv;
  /** Sections and entries to look at, by their id, with the reason. */ unsure: Record<string, string>;
  /** Which line each section's title came from, so its kind can be changed. */ titles: Record<string, number>;
};
export const UNSORTED = "Unsorted";
/** Whether this is the title of a section that most CVs have. */
export const isSectionTitle = (text: string) => kindOf.has(plain(text));
export const line = (text: string, more: Omit<Line, "spans"> = {}): Line => ({ spans: [{ text }], ...more });
const textOf = ({ spans }: Pick<Line, "spans">) => lineText(spans).replace(/[^\S\t]+/g, " ").trim();

// Dates

const longMonths = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const monthOf = (word: string) => {
  const name = word.toLowerCase().replace(/\.$/, ""), at = longMonths.findIndex((month) => name.length >= 3 && month.startsWith(name === "sept" ? "sep" : name));
  return at >= 0 ? at : cvLanguages.ar.months.indexOf(word);
};
const MONTH = `(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?|${cvLanguages.ar.months.join("|")}`;
const YEAR = "(?:19[4-9]|20[0-4])\\d", ONE = `(?:(?:${MONTH}),?\\s+${YEAR}|(?:0?[1-9]|1[0-2])[/.]${YEAR}|${YEAR}-(?:0[1-9]|1[0-2])(?!\\d)|${YEAR})`;
const NOW = "present|now|current(?:ly)?|today|ongoing|to date|حتى الآن|الآن|حاليا|حاليًا|حالياً", JOIN = "\\s*(?:[-–—]|\\bto\\b|\\buntil\\b|إلى|حتى)\\s*";
const DATES = `(?:since\\s+|from\\s+|منذ\\s+)?${ONE}(?:${JOIN}(?:${ONE}|${NOW}))?`;
const startsWith = new RegExp(`^\\(?(${DATES})\\)?(?=$|[\\s,|·:–—-])[\\s,|·:–—-]*`, "i"), endsWith = new RegExp(`(^|[\\s,|·:–—(-])\\(?(${DATES})\\)?$`, "i"), whole = new RegExp(`^\\(?(${DATES})\\)?$`, "i");
const OWN = new RegExp(`^(?:(?:spring|summer|autumn|fall|winter)\\s+${YEAR}(?:${JOIN}.{0,20})?|${YEAR}\\s*[-–/]\\s*\\d{2}|\\d{1,2}\\s+(?:${MONTH})\\s+${YEAR}(?:${JOIN}.{0,24})?)$`, "i");
function dateOf(text: string): CvDate | undefined {
  const year = new RegExp(YEAR).exec(text)?.[0], word = /[^\d\s,./-]+\.?/.exec(text)?.[0], number = /^(\d{1,2})[/.]/.exec(text)?.[1] ?? /-(\d{2})$/.exec(text)?.[1];
  if (!year) return undefined;
  const month = number ? Number(number) - 1 : word ? monthOf(word) : -1;
  return month >= 0 ? `${year}-${String(month + 1).padStart(2, "0")}` : year;
}
/** "Mar 2021 – Present" as dates, "Summer 2025" as it is, and anything else as nothing. */
export function readDates(text: string): Pick<Entry, "from" | "to" | "when"> | undefined {
  const words = text.trim();
  if (OWN.test(words)) return { when: words };
  if (!whole.test(words)) return undefined;
  const bare = words.replace(/^\(|\)$/g, ""), found = bare.match(new RegExp(ONE, "gi")) ?? [], now = new RegExp(`(?:${NOW})$`, "i").test(bare), since = /^(?:since|منذ)/i.test(bare);
  const [from, to] = found.map(dateOf);
  return now || since ? { from, to: "present" } : to ? { from, to } : { to: from };
}
/** Take dates off the start or end of a line. */
export function splitDates(text: string): { rest: string; dates?: Pick<Entry, "from" | "to" | "when"> } {
  const pieces = text.split("\t").map((piece) => piece.trim()).filter(Boolean), at = pieces.findIndex((piece) => readDates(piece));
  if (at >= 0) return { rest: pieces.filter((_, index) => index !== at).join("\t"), dates: readDates(pieces[at]) };
  const clean = pieces.join("\t"), after = endsWith.exec(clean);
  if (after) return { rest: clean.slice(0, after.index).replace(/[\s,|·:–—(-]+$/, ""), dates: readDates(after[2]) };
  const before = startsWith.exec(clean);
  return before ? { rest: clean.slice(before[0].length), dates: readDates(before[1]) } : { rest: clean };
}

// Section titles

const aliases: Partial<Record<SectionKind | "contact", string>> = {
  profile: "profile|summary|professional summary|personal statement|personal profile|about|about me|career summary|career objective|objective|executive summary|professional profile|introduction|statement|نبذة|الملخص|ملخص|الهدف الوظيفي|نبذة عني|الملف الشخصي",
  experience: "experience|work experience|professional experience|employment|employment history|work history|career history|relevant experience|positions|positions held|clinical experience|teaching experience|legal experience|board roles|الخبرة|الخبرات|الخبرات العملية|الخبرة المهنية|الخبرات المهنية",
  education: "education|education and training|academic background|qualifications|education and qualifications|academic qualifications|studies|المؤهلات|المؤهلات العلمية|الدراسة|المؤهل العلمي|المؤهل الدراسي",
  skills: "skills|key skills|technical skills|core skills|skills and tools|core competencies|competencies|areas of expertise|expertise|technologies|tools|professional skills|strengths|مهارات|المهارات التقنية|المهارات الشخصية",
  languages: "languages|language skills|لغات",
  certificates: "certificates|certifications|licences and certifications|licenses and certifications|certifications and licenses|licences|licenses|courses|courses and certificates|training|training and certifications|professional development|registrations|الدورات|الدورات التدريبية|شهادات",
  projects: "projects|selected projects|personal projects|key projects|selected work|portfolio|open source|open source projects|مشاريع|المشروعات",
  publications: "publications|selected publications|papers|المنشورات العلمية|الأبحاث",
  volunteering: "volunteering|volunteer experience|volunteer work|voluntary work|community involvement|العمل التطوعى|التطوع",
  awards: "awards|honors|honours|honors and awards|honours and awards|awards and honors|achievements|key achievements|prizes|scholarships|الإنجازات|الجوائز والتكريم",
  custom: "interests|hobbies|hobbies and interests|references|memberships|professional memberships|other|additional information|research interests|activities|extracurricular activities|الاهتمامات|الهوايات|المراجع",
  contact: "contact|contact details|contact information|personal details|personal information|get in touch|معلومات الاتصال|بيانات الاتصال|التواصل|البيانات الشخصية",
};
const plain = (title: string) => title.toLowerCase().replace(/&/g, "and").replace(/[:：\s]+$/, "").replace(/\s+/g, " ").trim();
const kindOf = new Map<string, SectionKind | "contact">([
  ...Object.entries(aliases).flatMap(([kind, names]) => names.split("|").map((name) => [name, kind as SectionKind | "contact"] as const)),
  ...Object.values(cvLanguages).flatMap(({ titles, contact }) => [...sectionKinds.filter((kind) => kind !== "custom").map((kind) => [plain(titles[kind]), kind] as const), [plain(contact), "contact"] as const]),
]);
const isUpper = (text: string) => text.length > 3 && text === text.toUpperCase() && text !== text.toLowerCase();
/** "WORK EXPERIENCE" as "Work experience". Capitals are a look, which belongs to the template. */
const calm = (title: string) => { const clean = title.replace(/[:：\s]+$/, ""); return isUpper(clean) ? clean[0] + clean.slice(1).toLowerCase() : clean; };
const lookOf = ({ size = 0, bold, level }: Line, text: string) => [level ?? "", Math.round(size * 2), bold ? "b" : "", isUpper(text) ? "up" : ""].join("|");

// Contact details

const EMAIL = /[^\s@:<>|,;]+@[^\s@:<>|,;]+\.[^\s@:<>|,;.]+/, PHONE = /^\+?\(?\d[\d\s().-]{6,}\d$/, LABEL = /^(?:e-?mail|phone|tel(?:ephone)?|mobile|cell|website|web|portfolio|linkedin|github|address|location|city|البريد الإلكتروني|البريد|الهاتف|هاتف|الجوال|جوال|العنوان|المدينة)\s*[:：]\s*/i;
const isLink = (text: string) => /^(?:https?:\/\/)?(?:[\p{L}\d-]+\.)+[\p{L}]{2,}(?:[/?#]\S*)?$/iu.test(text) && !!linkAddress(text);
const contactPieces = (text: string) => text.split(/\t|\s+[·|•∙⋅‧◦]\s+|\s[-–—]\s(?=\S*[@\d])|\s{3,}|;\s+/).map((piece) => piece.replace(/^[·|•∙⋅‧◦\s]+|[·|•∙⋅‧◦\s]+$/g, "")).filter(Boolean);
/** Take what is a way to reach someone, and give back the rest. */
function takeContacts({ spans }: Line, person: Cv["person"], cities: boolean): string[] {
  const left: string[] = [], linked = spans.filter(({ link }) => link && !/^(?:mailto|tel):/.test(linkAddress(link) ?? ""));
  let some = false;
  for (const piece of contactPieces(textOf({ spans }))) {
    const label = LABEL.exec(piece)?.[0], value = label ? piece.slice(label.length) : piece, email = EMAIL.exec(value)?.[0], hidden = linked.find(({ text }) => text.trim() === piece);
    if (email && !person.email) { person.email = email; const rest = value.replace(email, "").trim(); if (/[\p{L}\d]/u.test(rest)) left.push(rest); }
    else if (PHONE.test(value) && !person.phone) person.phone = value;
    else if (hidden && !isLink(value)) person.links.push({ address: hidden.link!, label: piece });
    else if (isLink(value)) person.links.push({ address: value });
    else if (cities && !person.city && value.length <= 80 && !/[.!?]$/.test(value) && (/^(?:address|location|city|العنوان|المدينة)/i.test(label ?? "") || some || /,|،/.test(value))) person.city = value;
    else { left.push(piece); continue; }
    some = true;
  }
  return left;
}
const looksLikeContact = (text: string) => contactPieces(text).some((piece) => { const value = piece.replace(LABEL, ""); return EMAIL.test(value) || PHONE.test(value) || isLink(value); });

// Entries

const withEntries = new Set<SectionKind>(["experience", "education", "projects", "volunteering", "awards", "certificates", "publications"]);
const ROLE = /\b(?:manager|engineer|developer|director|assistant|officer|lead|analyst|designer|consultant|teacher|nurse|intern|supervisor|head|coordinator|specialist|administrator|executive|architect|accountant|lecturer|researcher|associate|solicitor|trainee|volunteer|representative|advisor|adviser|chef|editor|writer|founder|president|technician|clerk|cashier|driver|bsc|ba|ma|msc|mba|phd|bachelor|master|diploma|degree|a-levels?)\b|مدير|مهندس|مطور|محاسب|مصمم|معلم|مساعد|مشرف|بكالوريوس|ماجستير|دكتوراه|دبلوم/i;
/** "Shift Supervisor, Northgate Foods" as a title and a place. */
function splitTitle(text: string): { title: string; place?: string; sure: boolean } {
  const [first, ...more] = text.split("\t");
  if (more.length) return { title: first, place: more.join(", "), sure: more.length === 1 };
  const parts = /^(.+?)\s*(?:\s[|·•–—-]\s|\s@\s|\s+at\s+(?=[\p{Lu}\d]))\s*(.+)$/u.exec(text);
  if (parts) return { title: parts[1], place: parts[2], sure: true };
  const commas = text.split(/,\s+|،\s*/);
  if (commas.length < 2) return { title: text, sure: true };
  return { title: text.slice(0, text.lastIndexOf(commas.at(-1)!)).replace(/[,،\s]+$/, ""), place: commas.at(-1)!, sure: commas.length === 2 };
}
const bare = (spans: Span[]): Span[] => {
  const kept = spans.map(({ text, ...marks }) => ({ ...marks, text: text.replace(/\s*\t\s*/g, " · ") })).filter(({ text }) => text);
  if (kept.length) { kept[0] = { ...kept[0], text: kept[0].text.trimStart() }; kept[kept.length - 1] = { ...kept.at(-1)!, text: kept.at(-1)!.text.trimEnd() }; }
  // Marks on a whole line are the old design. Marks on some of its words mean something.
  if (kept.every(({ b }) => b)) for (const span of kept) delete span.b;
  return kept;
};
/** Lines as one text. When some are in a list, the others join it. */
function bodyOf(lines: Line[]): Body | undefined {
  const kept = lines.map((item) => ({ item, spans: bare(item.spans) })).filter(({ spans }) => lineText(spans).trim());
  if (!kept.length) return undefined;
  const list = kept.find(({ item }) => item.list)?.item.list;
  return { ...(list ? { list } : {}), lines: kept.map(({ spans }) => spans) };
}
/** A line of nothing but web addresses, as FrameLab writes a project's links, perhaps with what they are shown as. */
function linksOfLine(item: Line | undefined): CvLink[] | undefined {
  if (!item || item.list) return undefined;
  const pieces = contactPieces(textOf(item)), found = pieces.flatMap((piece): CvLink[] => {
    const hidden = item.spans.find(({ link, text }) => link && text.trim() === piece), labelled = /^(.{1,40}?):\s+(\S+)$/.exec(piece);
    if (isLink(piece)) return [{ address: piece }];
    // A Word file holds the whole address behind the words. It is kept as short as people type one.
    if (hidden) return [{ address: hidden.link!.replace(/^https:\/\/(?:www\.)?/, "").replace(/\/$/, ""), label: piece }];
    return labelled && isLink(labelled[2]) ? [{ address: labelled[2], label: labelled[1] }] : [];
  });
  return found.length && found.length === pieces.length ? found : undefined;
}
/** A line of short names with commas between them, right above a link, names a project's tools. */
function tagsOfLine(item: Line | undefined, next: Line | undefined): string[] | undefined {
  if (!item || item.list || !linksOfLine(next)) return undefined;
  const text = textOf(item), parts = text.split(/[,،]/).map((part) => part.trim());
  return parts.length > 1 && !/[.!?؟]$/.test(text) && parts.every((part) => part && part.length <= TAG_LENGTH && part.split(" ").length <= 4) ? parts : undefined;
}
/** Take a project's tools and links off the start of what it says. */
function takeExtras(lines: Line[]): { rest: Line[]; extras: Pick<Entry, "tags" | "links"> } {
  const tags = tagsOfLine(lines[0], lines[1]), links: CvLink[] = [];
  let at = tags ? 1 : 0;
  for (let found = linksOfLine(lines[at]); found && links.length + found.length <= ENTRY_LINKS; found = linksOfLine(lines[++at])) links.push(...found);
  return { rest: lines.slice(at), extras: { ...(tags ? { tags } : {}), ...(links.length ? { links } : {}) } };
}
type Draft = { header: string[]; dates?: Pick<Entry, "from" | "to" | "when">; lines: Line[]; at: number };
function entriesOf(lines: { line: Line; at: number }[], body: number, unsure: Record<string, string>, project: boolean): Pick<Section, "text" | "entries"> {
  const drafts: Draft[] = [], loose: Line[] = [];
  let open = false;
  const start = (header: string, at: number) => { drafts.push({ header: header ? [header] : [], lines: [], at }); open = true; return drafts.at(-1)!; };
  lines.forEach(({ line: item, at }, index) => {
    const text = textOf(item), current = drafts.at(-1), next = lines[index + 1]?.line, strong = item.role === "title" || (item.role === undefined && !item.list && (!!item.bold || item.level !== undefined || (item.size ?? body) > body * 1.04));
    if (item.list) { if (current) current.lines.push(item); else loose.push(item); open = false; return; }
    const sentence = /[.!?؟]$/.test(text) && !/\b(?:Ltd|Inc|Co|Corp|St|Dr)\.$/.test(text) || text.length > 110;
    const { rest, dates } = item.role === "text" || (sentence && !strong) ? { rest: text, dates: undefined } : splitDates(text);
    if (dates) {
      if (current && open && !current.dates && (!rest || !strong || current.header.length < 1)) { current.dates = dates; if (rest) current.header.push(rest); }
      else start(rest, at).dates = dates;
      return;
    }
    if (strong) { if (current && open && current.header.length < 2 && !(current.dates && current.header.length)) current.header.push(text); else start(text, at); return; }
    // Under a project's title, its tools and links are not an employer.
    if (project && current && (linksOfLine(item) || tagsOfLine(item, next))) { current.lines.push(item); return; }
    // The employer often has a line of its own, under the job. Anything longer says what was done.
    if (item.role !== "text" && !sentence && text.length < 80) {
      // A project that is only its links ends where the next one begins, with its dates under it.
      const following = lines[index + 1]?.line;
      if (project && current && linksOfLine(current.lines.at(-1)) && following && !following.list && readDates(textOf(following))) { start(text, at); return; }
      if (current && open && current.header.length === 1 && !/[,،\t]| at /.test(current.header[0]) && !current.lines.length) { current.header.push(text); return; }
      if (current && open && !current.header.length) { current.header.push(text); return; }
      // Someone starts a new job without bold: a line or two, and then its dates.
      const after = lines[index + 2]?.line, near = (other: Line | undefined) => !!other && !other.list && !!readDates(textOf(other));
      if (!open && (near(next) || (next && !next.list && textOf(next).length < 80 && !/[.!?؟]$/.test(textOf(next)) && near(after)))) { start(text, at); return; }
    }
    if (current) { current.lines.push(item); open = false; } else loose.push(item);
  });
  const entries = drafts.map(({ header, dates, lines: own, at }): Entry => {
    const id = `line-${at}`, [first = "", second, ...others] = header, said = [...others.map((other) => line(other)), ...own];
    const { rest, extras } = project ? takeExtras(said) : { rest: said, extras: {} }, text = bodyOf(rest);
    let title = first, place: string | undefined = second, sure = true;
    if (!second) ({ title, place, sure } = splitTitle(first)); else if (!ROLE.test(first) && ROLE.test(second)) [title, place] = [second, first];
    title = title.replaceAll("\t", ", "); place = place?.replaceAll("\t", ", ");
    if (!title) unsure[id] = t("No title was found for this one.");
    else if (!sure) unsure[id] = t("Check where the title ends and the place begins.");
    return { id, title, ...(place ? { place } : {}), ...dates, ...(text ? { text } : {}), ...extras };
  });
  const text = bodyOf(loose);
  return { ...(text ? { text } : {}), ...(entries.length ? { entries } : {}) };
}

/** Pieces of a line that lists several things, such as "Excel, Word, SAP". */
const listed = (text: string) => text.split(/\s+[·|•∙]\s+|\t/).filter(Boolean);
const tokens = (text: string) => text.toLowerCase().normalize("NFKC").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const said = (cv: Cv) => [...contacts(cv.person).flatMap(({ text, link }) => [text, link ?? ""]), cv.person.name, cv.person.headline,
  ...cv.sections.flatMap(({ kind, title, text, entries }) => [sectionTitle({ kind, title }, cv.language), ...(text?.lines ?? []).map(lineText), ...(entries ?? []).flatMap((entry) => [entry.title, entry.place ?? "", entry.when ?? "", entry.level ?? "", ...(entry.tags ?? []), ...(entry.links ?? []).flatMap(({ address, label }) => [address, label ?? ""]), ...(entry.text?.lines ?? []).map(lineText)])])].join(" ");
/** Lines with words that are not in the CV. Dates are left out, since they are kept as dates, not words. */
export function lostLines(lines: Line[], cv: Cv): Line[] {
  const kept = new Map<string, number>();
  for (const token of tokens(said(cv))) kept.set(token, (kept.get(token) ?? 0) + 1);
  return lines.filter((item) => {
    // A CV has a place for contact details, so it needs no title for them.
    if (kindOf.get(plain(textOf(item))) === "contact") return false;
    const words = contactPieces(splitDates(textOf(item)).rest).flatMap((piece) => tokens(piece.replace(LABEL, ""))), missing = words.filter((token) => !kept.get(token));
    if (missing.length) return true;
    for (const token of words) kept.set(token, kept.get(token)! - 1);
    return false;
  });
}

const NOTE = /^(?:page|صفحة)\s*\d+(?:\s*(?:of|من|\/)\s*\d+)?$/i, DOCUMENT = /^(?:curriculum vitae|cv|r[ée]sum[ée]|السيرة الذاتية)$/i;
/** Read a CV from its lines, in reading order. `kinds` says what a section is, by the line its title is on. */
export function cvFromLines(all: Line[], template?: string, kinds: Record<number, SectionKind> = {}): Imported {
  const person = newCv(template).person, unsure: Record<string, string> = {}, titles: Record<string, number> = {};
  const given = all.map((item, at) => ({ line: item, at, text: textOf(item) })).filter(({ text }) => text && !DOCUMENT.test(text));
  // Text of the most common size is ordinary text.
  const letters = new Map<number, number>();
  for (const { line: { size = 0 }, text } of given) letters.set(size, (letters.get(size) ?? 0) + text.length);
  const body = [...letters].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;

  // Titles that people know come first. Other short lines that look the same are titles too.
  const short = (text: string) => text.length <= 60 && text.split(" ").length <= 7 && !text.includes("\t") && !/[.!?,]$/.test(text);
  const named = given.filter(({ line: item, text }) => item.role === "section" || (item.role === undefined && !item.list && short(text) && kindOf.has(plain(text))));
  const looks = new Map<string, number>();
  for (const { line: item, text } of named) looks.set(lookOf(item, text), (looks.get(lookOf(item, text)) ?? 0) + 1);
  // A look that ordinary lines or job titles could have too says nothing.
  const telling = new Set([...looks].filter(([look, count]) => count > 1 || named.length === 1 || look.startsWith("1|")).map(([look]) => look));
  const first = named[0]?.at ?? Infinity;
  const isTitle = ({ line: item, text, at }: (typeof given)[number]) => item.role === "section" || named.some((other) => other.at === at)
    || (item.role === undefined && !item.list && at > first && short(text) && !splitDates(text).dates && telling.has(lookOf(item, text)) && (item.level === 1 || (item.size ?? body) > body * 1.04 || isUpper(text)) && !looksLikeContact(text));
  const starts = given.filter(isTitle);

  // The name is the largest text that is not a title.
  const larger = (a: (typeof given)[number], b: (typeof given)[number]) => (b.line.size ?? 0) > (a.line.size ?? 0) ? b : a;
  const free = given.filter((item) => !starts.includes(item) && !item.line.list && !looksLikeContact(item.text) && !readDates(item.text) && item.text.length <= 80);
  const before = free.filter(({ at }) => at < first), top = free.length ? free.reduce(larger) : undefined;
  const name = given.find(({ line: item }) => item.role === "name") ?? (before.length && !(top && (top.line.size ?? 0) > (before.reduce(larger).line.size ?? 0) * 1.1) ? before.reduce(larger) : top && (top.line.size ?? 0) > body * 1.2 ? top : undefined);
  const named2 = name && /^(.+?)(?:\t|\s+[|·]\s+)(.+)$/.exec(name.text);
  if (name) person.name = calmName(named2 ? named2[1] : name.text);

  type Group = { title?: (typeof given)[number]; items: typeof given };
  const header: typeof given = [], groups: Group[] = [];
  let group: Group | null = null;
  for (const item of given) {
    // Later pages often repeat the name and number at the top or foot.
    if (NOTE.test(item.text) || (item !== name && person.name && item.text.split("\t").every((piece) => NOTE.test(piece) || plain(piece) === plain(person.name)))) continue;
    if (item === name) { group = null; if (named2) header.push({ ...item, text: named2[2], line: line(named2[2]) }); continue; }
    if (starts.includes(item)) { groups.push(group = { title: item, items: [] }); continue; }
    if (group) group.items.push(item); else header.push(item);
  }
  const leftover: Line[] = [], intro: Line[] = [];
  const contactFrom = (items: typeof given) => {
    for (const { line: item, text } of items) {
      const contact = item.role === "contact" || looksLikeContact(text);
      if (!person.headline && !contact && (item.role === "headline" || (text.length <= 120 && !/[.!?؟]$/.test(text) && !(/,|،/.test(text) && text.length < 40 && header.some((other) => other.text !== text && !looksLikeContact(other.text) && !/,|،/.test(other.text)))))) { person.headline = calm(text).replaceAll("\t", " · "); continue; }
      if (!contact && text.length > 120) { intro.push(item); continue; }
      leftover.push(...takeContacts(item, person, true).map((rest) => line(rest)));
    }
  };
  contactFrom(header);
  const language: CvLanguage | undefined = (all.map(textOf).join("").match(/\p{Script=Arabic}/gu)?.length ?? 0) > (all.map(textOf).join("").match(/\p{Script=Latin}/gu)?.length ?? 0) ? "ar" : undefined;

  // A side column is often written first. What stands under the name matters more.
  if (name) { const later = groups.findIndex(({ title }) => title!.at > name.at); if (later > 0) groups.push(...groups.splice(0, later)); }
  const sections: Section[] = [];
  if (intro.length) { sections.push({ id: "intro", kind: "profile", text: bodyOf(intro)! }); unsure.intro = t("This text had no title. It looks like a profile."); }
  for (const { title, items } of groups) {
    const { text, at } = title!, known = kindOf.get(plain(text)), id = `line-${at}`, kind = kinds[at] ?? (known === "contact" ? undefined : known ?? "custom");
    if (!kind) {
      for (const { line: item } of items) leftover.push(...takeContacts(item, person, true).map((rest) => line(rest)));
      continue;
    }
    titles[id] = at;
    if (!known && !kinds[at]) unsure[id] = t("This title is not a usual one. Choose what the section is.");
    const own = calm(text), usual = Object.values(cvLanguages).some(({ titles: names }) => plain(names[kind]) === plain(own)), section: Section = { id, kind, ...(usual && kind !== "custom" ? {} : { title: own }) };
    if (withEntries.has(kind) || (kind === "custom" && items.some(({ line: item, text: words }) => !item.list && (readDates(words) || (!/[.!?]$/.test(words) && splitDates(words).dates && (item.bold || item.role === "title" || item.level)))))) {
      Object.assign(section, entriesOf(items, body, unsure, kind === "projects"));
      if ((kind === "experience" || kind === "education") && items.length && !section.entries) unsure[id] = t("No dates or titles were found in here, so it is one text.");
    } else {
      // Several skills on one line, with marks between them, become a list.
      const lines = kind === "skills" || kind === "languages" ? items.flatMap(({ line: item, text: words }) => { const parts = listed(words); return parts.length > 1 ? parts.map((part) => line(part, { list: "bullet" as const })) : [item]; }) : items.map(({ line: item }) => item);
      const written = bodyOf(lines);
      if (written) section.text = written;
    }
    sections.push(section);
  }
  const draft: Cv = { ...newCv(template), person, sections, ...(language ? { language } : {}) };
  // Whatever was not used, and whatever a rule above dropped by mistake.
  const lost = lostLines(all.filter((item) => { const text = textOf(item); return text && !DOCUMENT.test(text) && !text.split("\t").every((piece) => NOTE.test(piece) || plain(piece) === plain(person.name)); }), { ...draft, sections: leftover.length ? [...sections, { id: "x", kind: "custom", text: bodyOf(leftover)! }] : sections });
  const rest = bodyOf([...leftover, ...lost]);
  if (rest) { sections.push({ id: "unsorted", kind: "custom", title: UNSORTED, text: rest }); unsure.unsorted = t("These words did not fit anywhere. Move them where they belong, or delete them."); }
  return { cv: parseCv(draft), unsure, titles };
}
/** "MAYA HOLLOWAY" as "Maya Holloway". */
const calmName = (name: string) => isUpper(name) ? name.toLowerCase().replace(/(^|[\s'’-])\p{L}/gu, (letter) => letter.toUpperCase()) : name;

// Plain text

export function linesOfText(text: string): Line[] {
  const rows = text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n").split("\n");
  return rows.flatMap((row) => {
    const mark = /^\s*(?:([•◦▪‣·*–-])|(\d{1,3})[.)])\s+(.+)$/.exec(row);
    return mark ? [line(mark[3], { list: mark[1] ? "bullet" : "number" })] : row.trim() ? [line(row.trim().replace(/\s{3,}/g, "\t"))] : [];
  });
}

// Older FrameLab CVs, which are artboards

const layerRoles: Record<string, Line["role"]> = { Name: "name", Headline: "headline", Contact: "contact", "Section title": "section", "Job title": "title", Dates: "dates", Details: "text" };
/** Whether an artboard is a CV made before CVs had an editor of their own. */
export function isOldCv({ type, json }: Pick<Page, "type" | "json">) {
  if (type !== "artboard" || !json?.includes("Section title")) return false;
  const names = new Set((JSON.parse(json) as CanvasJson).objects.map((layer) => layer.layerName));
  return names.has("Name") && names.has("Section title");
}
export function linesOfPages(pages: Pick<Page, "json">[]): Line[] {
  const read = (layers: Layer[]): Line[] => layers.flatMap((layer) => {
    if (layer.visible === false) return [];
    if (Array.isArray(layer.objects)) return read(layer.objects as Layer[]);
    const { text, list, layerName, fontSize, fontWeight } = layer as Layer & { text?: unknown; list?: ListKind; fontSize?: number; fontWeight?: string | number };
    if (typeof text !== "string") return [];
    const role = layerRoles[String(layerName ?? "")], more: Omit<Line, "spans"> = { size: fontSize, ...(fontWeight === "bold" || Number(fontWeight) >= 600 ? { bold: true } : {}), ...(list ? { list } : {}), ...(role ? { role } : {}) };
    return text.split("\n").filter((words) => words.trim()).map((words) => line(words.trim(), more));
  });
  return pages.flatMap(({ json }) => (json ? read((JSON.parse(json) as CanvasJson).objects) : []));
}

// JSON Resume

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const words = (value: unknown) => typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
const list = (value: unknown) => Array.isArray(value) ? value : [];
const paragraphsOf = (text: string): Span[][] => text.split(/\r?\n/).filter((item) => item.trim()).map((item) => [{ text: item.trim() }]);
/** What a file made by this format, or by FrameLab, says. Throws when it is not one. */
export function cvFromJsonResume(value: unknown, template?: string): Cv {
  if (!isObject(value) || !(isObject(value.basics) || Array.isArray(value.work) || Array.isArray(value.education))) throw new Error("Not a JSON Resume file");
  const resume = value as JsonResume, basics = isObject(resume.basics) ? resume.basics : {}, cv = newCv(template), day = (date: unknown) => /^\d{4}(?:-\d{2})?/.exec(words(date))?.[0];
  const place = isObject(basics.location) ? basics.location : {};
  const link = (address: unknown, label?: unknown) => { const url = words(address); return url && linkAddress(url) ? [{ address: url.replace(/^https?:\/\/(?:www\.)?/, "").replace(/\/$/, ""), ...(words(label) ? { label: words(label) } : {}) }] : []; };
  cv.person = {
    name: words(basics.name), headline: words(basics.label), email: words(basics.email), phone: words(basics.phone),
    city: words(place.address) && !words(place.city) ? words(place.address) : [place.address, place.city, place.region, place.postalCode, place.countryCode].map(words).filter(Boolean).join(", "),
    links: [...link(basics.url), ...list(basics.profiles).filter(isObject).flatMap(({ url, network, username }) => {
      const found = link(url, network);
      // A name that is only the address again does not need saying twice.
      return found.length ? found.map(({ address, label }) => label && address.startsWith(label) ? { address } : { address, ...(label ? { label } : {}) }) : words(username) ? [{ address: [words(network), words(username)].filter(Boolean).join(": ") }] : [];
    })],
  };
  const body = (item: Record<string, unknown>, ...keys: string[]): Body | undefined => {
    const text = keys.flatMap((key) => paragraphsOf(words(item[key]))), points = list(item.highlights ?? item.courses ?? item.keywords ?? item.roles).map(words).filter(Boolean).map((point): Span[] => [{ text: point }]);
    return points.length ? { list: "bullet", lines: [...text, ...points] } : text.length ? { lines: text } : undefined;
  };
  const dates = (item: Record<string, unknown>) => {
    const from = day(item.startDate), to = day(item.endDate) ?? day(item.date) ?? day(item.releaseDate), when = words(item["x-dates"]);
    return when ? { when } : { ...(from ? { from } : {}), ...(to ? { to } : from || item["x-present"] ? { to: "present" as const } : {}) };
  };
  const entry = (item: Record<string, unknown>, title: string, from: string, text?: Body): Entry => ({ id: crypto.randomUUID(), title, ...(from ? { place: from } : {}), ...dates(item), ...(words(item["x-level"]) ? { level: words(item["x-level"]) } : {}), ...(text ? { text } : {}) });
  type Item = Record<string, unknown>;
  /** A project's `url` is one bare address. FrameLab's own files keep a second one, and labels, beside it. */
  const project = (item: Item): Entry => {
    const kept = list(item["x-links"]).filter(isObject).flatMap(({ address, label }) => words(address) ? [{ address: words(address), ...(words(label) ? { label: words(label) } : {}) }] : []);
    const links = (kept.length ? kept : link(item.url)).slice(0, ENTRY_LINKS), tags = list(item.keywords).map(words).filter(Boolean).slice(0, LINE_LIMIT);
    // Its keywords are tags, not points about it.
    return { ...entry(item, words(item.name), words(item.entity), body({ ...item, keywords: undefined }, "description")), ...(links.length ? { links } : {}), ...(tags.length ? { tags } : {}) };
  };
  const shapes: [SectionKind, string, (item: Item) => Entry][] = [
    ["experience", "work", (item) => entry(item, words(item.position), words(item.name) || words(item.company), body(item, "summary"))],
    ["education", "education", (item) => ({ ...entry(item, [words(item.studyType), words(item.area)].filter(Boolean).join(" "), words(item.institution), body(item, "x-summary")), ...(words(item.score) ? { level: words(item.score) } : {}) })],
    ["projects", "projects", project],
    ["volunteering", "volunteer", (item) => entry(item, words(item.position), words(item.organization), body(item, "summary"))],
    ["certificates", "certificates", (item) => entry(item, words(item.name), words(item.issuer), body(item, "x-summary"))],
    ["publications", "publications", (item) => entry(item, words(item.name), words(item.publisher), body(item, "summary"))],
    ["awards", "awards", (item) => entry(item, words(item.title), words(item.awarder), body(item, "summary"))],
  ];
  const found: Section[] = [], id = () => crypto.randomUUID(), summary = paragraphsOf(words(basics.summary));
  if (summary.length) found.push({ id: id(), kind: "profile", text: { lines: summary } });
  for (const [kind, key, make] of shapes) {
    const items = list(resume[key]).filter(isObject), made = items.map(make);
    // Lines that only have words, with no title or dates of their own, were one text.
    const texts = made.filter((item) => !item.place && !item.from && !item.to && !item.when && !hasExtras(item) && (!item.title || !item.text));
    if (made.length && texts.length === made.length) found.push({ id: id(), kind, text: { list: "bullet", lines: made.flatMap(({ title, text }) => [...(title ? [[{ text: title }]] : []), ...(text?.lines ?? [])]) } });
    else if (made.length) found.push({ id: id(), kind, entries: made });
  }
  const simple = (kind: SectionKind, key: string, read: (item: Item) => string) => { const lines = list(resume[key]).filter(isObject).map(read).filter(Boolean); if (lines.length) found.push({ id: id(), kind, text: { list: "bullet", lines: lines.map((text) => [{ text }]) } }); };
  simple("skills", "skills", (item) => { const name = [words(item.name), words(item.level) && `(${words(item.level)})`].filter(Boolean).join(" "), keys = list(item.keywords).map(words).filter(Boolean).join(", "); return keys ? `${name}: ${keys}` : name; });
  simple("languages", "languages", (item) => [words(item.language), words(item.fluency)].filter(Boolean).join(": "));
  for (const [title, key, read] of [["Interests", "interests", (item: Item) => [words(item.name), list(item.keywords).map(words).join(", ")].filter(Boolean).join(": ")], ["References", "references", (item: Item) => [words(item.name), words(item.reference)].filter(Boolean).join(": ")]] as const) {
    const lines = list(resume[key]).filter(isObject).map(read).filter(Boolean);
    if (lines.length) found.push({ id: id(), kind: "custom", title, text: { lines: lines.map((text) => [{ text }]) } });
  }
  for (const own of list(resume["x-sections"]).filter(isObject)) {
    const lines = list(own.lines).map(words).filter(Boolean).map((text): Span[] => [{ text }]), entries = list(own.entries).filter(isObject).map((item) => entry({ ...item, "x-level": item.level }, words(item.title), words(item.place), body(item, "summary")));
    found.push({ id: id(), kind: "custom", title: words(own.title) || "More", ...(lines.length ? { text: { ...(own.list === "bullet" || own.list === "number" ? { list: own.list } : {}), lines } } : {}), ...(entries.length ? { entries } : {}) });
  }
  // FrameLab's own files say in which order the sections were, and what they were called.
  const order = list(resume["x-order"]).filter(isObject), sorted: Section[] = [];
  for (const { kind, title } of order) {
    const at = found.findIndex((section) => section.kind === kind && (kind !== "custom" || section.title === title || !title));
    if (at >= 0) sorted.push({ ...found.splice(at, 1)[0], ...(words(title) ? { title: words(title) } : {}) });
  }
  return parseCv({ ...cv, sections: [...sorted, ...found], ...(resume["x-language"] === "ar" ? { language: "ar" } : {}) });
}
