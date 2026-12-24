// Checks a CV before it is sent: whether applicant tracking systems can read it, and whether the writing
// could be stronger. Everything runs on this device. There is no score, because every system and every
// reader is different: each finding says what to look at, and where. No browser code.
import { t } from "./i18n.ts";
import { bodyText, entryDates, entryTitle, lineText, sectionTitle, shownSections } from "./cv.ts";
import type { Cv, Entry, Section } from "./cv.ts";
import { wordsOf } from "./cvLanguage.ts";
import { educationHeadings, experienceHeadings, isStandardHeading } from "./cvInfo.ts";
import { linkAddress } from "./paper.ts";

/** Something to look at, with the part of the form that changes it. */
export type Finding = { text: string; field?: string; /** It is changed in the Design step. */ design?: true };

// Can a tracking system read it?

type DrawnLayer = { type: string; layerName?: unknown; text?: unknown; left?: unknown };
export type AtsProblem = { kind: "picture" | "experience" | "education" | "columns" } | { kind: "heading"; title: string };
/**
 * What tracking systems may trip over on drawn pages. They read text in order and skip pictures. The
 * template library is held to this when it is built, and someone's own CV is checked with it in the editor.
 */
export function atsProblems(layers: DrawnLayer[]): AtsProblem[] {
  const named = (name: string) => layers.filter((layer) => layer.layerName === name), titles = named("Section title"), problems: AtsProblem[] = [];
  if (layers.some(({ type }) => type === "Image" || type === "Group")) problems.push({ kind: "picture" });
  for (const { text } of titles) if (!isStandardHeading(String(text))) problems.push({ kind: "heading", title: String(text) });
  const has = (options: string[]) => titles.some(({ text }) => options.some((option) => option.toLowerCase() === String(text).toLowerCase()));
  if (!has(experienceHeadings)) problems.push({ kind: "experience" });
  if (!has(educationHeadings)) problems.push({ kind: "education" });
  if (new Set([...titles, ...named("Details")].map(({ left }) => Math.round(Number(left)))).size > 1) problems.push({ kind: "columns" });
  return problems;
}

/** The same problems in words, with those only the CV itself can show. `layers` are from its drawn pages. */
export function atsFindings(cv: Cv, layers: DrawnLayer[]): Finding[] {
  const { person, language } = cv, shown = shownSections(cv), found: Finding[] = [], drawn = atsProblems(layers);
  const titled = (title: string) => shown.find((section) => sectionTitle(section, language).toLowerCase() === title.toLowerCase());
  if (person.email.trim() && !linkAddress(person.email)?.startsWith("mailto:")) found.push({ text: t("“{0}” is not a whole email address.", person.email), field: "contact" });
  if (drawn.some(({ kind }) => kind === "columns")) found.push({ text: t("This template sets words side by side, and some systems read across both columns. For online forms, a template marked ATS-friendly is safer."), design: true });
  if (drawn.some(({ kind }) => kind === "picture")) found.push({ text: t("Systems skip your photo. Most online forms do not need one."), field: "photo" });
  const odd = drawn.flatMap((problem) => problem.kind === "heading" ? [problem.title] : []);
  for (const title of odd) {
    const section = titled(title);
    // "Contact" is written by the template, and every system looks for the details under it anyway.
    if (section) found.push({ text: t("“{0}” is not a usual section title, so a system may not know what is in it.", sectionTitle(section, language)) + (section.kind === "custom" ? "" : ` ${t("“{0}” is safer.", wordsOf(cv).titles[section.kind])}`), field: `${section.id}/title` });
  }
  if (!shown.some(({ kind }) => kind === "experience")) found.push({ text: t("There is no experience section. If you have not had a job yet, volunteering and projects count too.") });
  if (!shown.some(({ kind }) => kind === "education")) found.push({ text: t("There is no education section. Many online forms look for one.") });
  for (const entry of jobsOf(shown)) if (entry.when) found.push({ text: t("“{0}” may not be read as a date. Months and years are safer.", entry.when), field: `${entry.id}/title` });
  return found;
}

// Could the writing be stronger?

/** Longer than this, and a point runs over three lines on most templates. */
const LONG_POINT = 35, LONG_PROFILE = 80, REPEATS = 3, GAP = 6;
const weak = /^(?:(?:i )?(?:was |am )?(?:responsible for|in charge of|tasked with|involved in)|duties (?:included|include|were)|helped (?:out )?(?:with|to)\b|assisted (?:with|in)|worked on|participated in|مسؤول[ة]? عن|شاركت في|ساعدت في)/i;
const amount = /\d|\p{Nd}|%|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozens?|hundreds?|thousands?|millions?|half|halved|twice|doubled|tripled|quarter)\b/iu;
const small = new Set(["the", "a", "an", "and", "my", "in", "on", "at", "for", "with", "to", "of", "our"]);
const wordsIn = (text: string) => text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
const jobsOf = (sections: Section[]) => sections.flatMap(({ kind, entries }) => kind === "experience" ? entries ?? [] : []);
const pointsOf = ({ text }: Entry) => text?.lines.map((line) => lineText(line).trim()).filter(Boolean) ?? [];
const short = (text: string) => text.length > 60 ? `${text.slice(0, 59).trimEnd()}…` : text;

/** Months since the year 0. A year alone covers all of its months. */
const startOf = (date: string) => { const [year, month] = date.split("-").map(Number); return year * 12 + (month ? month - 1 : 0); };
const endOf = (date: string) => { const [year, month] = date.split("-").map(Number); return year * 12 + (month ? month - 1 : 11); };
const monthsLong = (months: number) => months < 24 ? t("{0} months", months) : t("{0} years", Math.floor(months / 12));
type Time = { from: number; to: number; entry: Entry };
function timesOf(entries: Entry[], today: Date): Time[] {
  const now = today.getFullYear() * 12 + today.getMonth();
  return entries.flatMap((entry) => {
    const { from, to, when } = entry, first = from ?? (to === "present" ? undefined : to), last = to ?? from;
    if (when || !first || !last) return [];
    return [{ from: startOf(first), to: last === "present" ? now : Math.min(endOf(last), Math.max(now, startOf(first))), entry }];
  });
}
/** How long someone has worked, without counting time twice or time between jobs. */
export function monthsWorked(cv: Cv, today = new Date()) {
  let months = 0, reach = -1;
  for (const { from, to } of timesOf(jobsOf(shownSections(cv)), today).sort((a, b) => a.from - b.from)) {
    months += Math.max(0, to - Math.max(from - 1, reach));
    reach = Math.max(reach, to);
  }
  return months;
}

/** What could make the words stronger. `pages` is how many it takes, once that is known. */
export function writingFindings(cv: Cv, { pages, lastPage, today = new Date() }: { pages?: number; /** How much of the last page is used, from 0 to 1. */ lastPage?: number; today?: Date } = {}): Finding[] {
  const shown = shownSections(cv), { language } = cv, found: Finding[] = [], jobs = jobsOf(shown);
  const worked = shown.filter(({ kind }) => kind === "experience" || kind === "projects" || kind === "volunteering").flatMap(({ entries }) => entries ?? []);

  // The latest jobs matter most, so older ones can stay short.
  for (const entry of jobs.slice(0, 3)) {
    const points = pointsOf(entry), name = short(entryTitle(entry, language) || t("This job"));
    if (points.length > 1 && !points.some((point) => amount.test(point))) found.push({ text: t("“{0}” has no numbers. If you know how many, how much, or how often, say so.", name), field: `${entry.id}/text` });
  }
  const openings = new Map<string, Entry[]>();
  for (const entry of worked) for (const point of pointsOf(entry)) {
    if (weak.test(point)) found.push({ text: t("“{0}” starts weakly. Start with what you did, such as “Ran”, “Built”, or “Cut”.", short(point)), field: `${entry.id}/text` });
    const count = wordsIn(point).length;
    if (count > LONG_POINT) found.push({ text: t("“{1}” is {0} words long. Two shorter points are easier to read.", count, short(point)), field: `${entry.id}/text` });
    const first = wordsIn(point)[0]?.toLowerCase().replace(/[^\p{L}\p{N}'’-]/gu, "") ?? "";
    if (first.length > 1 && !small.has(first) && !/^\d/.test(first)) openings.set(first, [...openings.get(first) ?? [], entry]);
  }
  for (const [word, entries] of openings) if (entries.length >= REPEATS)
    found.push({ text: t("{0} points start with “{1}”. Try another word for some of them.", entries.length, word[0].toUpperCase() + word.slice(1)), field: `${entries.at(-1)!.id}/text` });
  for (const section of shown) if (section.kind === "profile") {
    const count = wordsIn(bodyText(section.text)).length;
    if (count > LONG_PROFILE) found.push({ text: t("Your profile is {0} words long. Two or three sentences are enough.", count), field: `${section.id}/text` });
  }

  // Dates
  for (const entry of shown.flatMap(({ entries }) => entries ?? [])) {
    const { from, to } = entry;
    if (from && to && to !== "present" && (from.length === to.length ? from > to : from.slice(0, 4) > to.slice(0, 4))) found.push({ text: t("“{0}” ends before it starts.", short(entryTitle(entry, language))), field: `${entry.id}/title` });
  }
  const undated = jobs.filter((entry) => !entryDates(entry));
  for (const entry of undated.slice(0, 3)) found.push({ text: t("“{0}” has no dates.", short(entryTitle(entry, language))), field: `${entry.id}/title` });
  const dated = jobs.filter((entry) => !entry.when && entryDates(entry)), exact = (entry: Entry) => [entry.from, entry.to].filter((date) => date && date !== "present").every((date) => date!.length > 4);
  const odd = dated.filter((entry) => exact(entry) !== exact(dated[0]));
  if (odd.length) found.push({ text: t("Some jobs show months and others only years. One style looks tidier, and months show there are no gaps."), field: `${odd[0].id}/title` });
  // Studies, projects, and volunteering fill the time between jobs. Dates that cannot be read could too, so say nothing then.
  if (!undated.length && !jobs.some(({ when }) => when)) {
    const filled = shown.filter(({ kind }) => ["experience", "education", "projects", "volunteering"].includes(kind)).flatMap(({ entries }) => entries ?? []);
    const times = timesOf(filled, today).sort((a, b) => a.from - b.from), first = Math.min(...timesOf(jobs, today).map(({ from }) => from));
    let reach = times[0]?.to ?? 0;
    for (const { from, to, entry } of times) {
      const gap = from - reach - 1;
      if (gap > GAP && reach >= first) found.push({ text: t("There are about {0} between “{1}” and what came before it. That is fine, but be ready to say what you did.", monthsLong(gap), short(entryTitle(entry, language))), field: `${entry.id}/title` });
      reach = Math.max(reach, to);
    }
  }

  // Length, by how long someone has worked. Researchers list everything.
  if (pages && !shown.some(({ kind }) => kind === "publications")) {
    const years = monthsWorked(cv, today) / 12;
    if (pages > 1 && years < 4) found.push({ text: t("This is {0} pages long. With under four years of work, one page is usual.", pages), design: true });
    else if (pages > 2) found.push({ text: t("This is {0} pages long. Most employers expect one or two, so shorten or hide your oldest jobs.", pages) });
    else if (pages > 1 && lastPage !== undefined && lastPage < 0.2) found.push({ text: t("The last page has only a few lines on it. “Fit to one page” in Design may bring them back."), design: true });
  }
  return found;
}
