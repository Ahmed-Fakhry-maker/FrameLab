// What the CV form does to a CV, and the choices it offers. No browser code.
import { later, t } from "./i18n.ts";
import { contrast } from "./brand.ts";
import { sampleLeft, sectionTitle, shownSections } from "./cv.ts";
import type { Body, Cv, Entry, Section, SectionKind } from "./cv.ts";
import type { Finding } from "./cvCheck.ts";
import type { FontRole, ListKind, PaletteRole } from "./schema.ts";

type Labels = { /** On the button that adds one. */ add: string; /** One without a title yet. */ fresh: string; title: string; place?: string; /** Has a level, such as "fluent". */ level?: true; /** Has one date instead of two, or none. */ dates?: "one" | "none"; words?: string; /** Has links and tags, such as a project's code and the tools it used. */ extras?: true };
/** How each kind of section is filled in. Its words are translated where they are shown. */
export const kinds: Record<SectionKind, Labels & { /** Starts as words of its own, in this shape. */ text?: ListKind | "plain"; hint?: string }> = {
  profile: { add: later("Add an entry"), fresh: later("New entry"), title: later("Title"), text: "plain", hint: later("Two or three sentences: what you do, for how long, and what you want next.") },
  experience: { add: later("Add a job"), fresh: later("New job"), title: later("Job title"), place: later("Employer"), words: later("What you did"), hint: later("Start with your latest job. Say what changed because of your work, with numbers if you have them.") },
  education: { add: later("Add a course"), fresh: later("New course"), title: later("Qualification"), place: later("School or university"), words: later("Details") },
  skills: { add: later("Add a skill"), fresh: later("New skill"), title: later("Skill"), level: true, dates: "none", text: "bullet", hint: later("One skill on each line.") },
  languages: { add: later("Add a language"), fresh: later("New language"), title: later("Language"), level: true, dates: "none" },
  certificates: { add: later("Add a certificate"), fresh: later("New certificate"), title: later("Certificate"), place: later("Who gave it"), dates: "one", words: later("Details") },
  projects: { add: later("Add a project"), fresh: later("New project"), title: later("Project"), place: later("Client or team"), words: later("What you did"), extras: true },
  publications: { add: later("Add a publication"), fresh: later("New publication"), title: later("Title"), place: later("Publisher or journal"), dates: "one", text: "number", words: later("Details"), extras: true },
  volunteering: { add: later("Add a role"), fresh: later("New role"), title: later("Role"), place: later("Organization"), words: later("What you did") },
  awards: { add: later("Add an award"), fresh: later("New award"), title: later("Award"), place: later("Who gave it"), dates: "one", words: later("Details") },
  custom: { add: later("Add an entry"), fresh: later("New entry"), title: later("Title"), place: later("Place"), text: "plain", words: later("Details"), extras: true },
};
export const newEntry = (): Entry => ({ id: crypto.randomUUID(), title: "" });
/** A new section, ready to type in. */
export function newSection(kind: SectionKind): Section {
  const { text } = kinds[kind], id = crypto.randomUUID();
  return {
    id, kind, ...(kind === "custom" ? { title: "New section" } : {}),
    ...(text ? { text: { ...(text === "plain" ? {} : { list: text }), lines: [[]] } } : { entries: [newEntry()] }),
  };
}
/** Whether a section shows a box for words of its own. */
export const takesText = ({ kind, text, entries }: Section) => !!text || (!!kinds[kind].text && !entries?.length);

/** Change one section, or one entry in any section. */
export const withSection = (cv: Cv, id: string, change: (section: Section) => Section): Cv =>
  ({ ...cv, sections: cv.sections.map((section) => (section.id === id ? change(section) : section)) });
export const withEntry = (cv: Cv, id: string, change: (entry: Entry) => Entry): Cv =>
  ({ ...cv, sections: cv.sections.map((section) => (section.entries?.some((entry) => entry.id === id)
    ? { ...section, entries: section.entries.map((entry) => (entry.id === id ? change(entry) : entry)) } : section)) });
export const copyEntry = (entry: Entry): Entry => ({ ...structuredClone(entry), id: crypto.randomUUID() });
export const copySection = (section: Section): Section => {
  const copy = structuredClone(section);
  return { ...copy, id: crypto.randomUUID(), ...(copy.entries ? { entries: copy.entries.map(copyEntry) } : {}) };
};
export const isEmptyBody = (body: Body | undefined) => !body?.lines.some((line) => line.some(({ text }) => text.trim()));

// Colors and fonts

const channels = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
/** Mix a color with another. A share of 0 is all the first, and 1 is all the second. */
export const mixed = (from: string, to: string, share: number) => {
  const other = channels(to);
  return `#${channels(from).map((value, index) => Math.round(value + (other[index] - value) * share).toString(16).padStart(2, "0")).join("")}`;
};
/** Small text needs this much contrast to be readable (WCAG AA). */
export const CONTRAST = 4.5;
/** The same color, darker only if text in it would be hard to read on white. */
export function readable(color: string) {
  let next = color.toLowerCase();
  for (let step = 1; contrast(next, "#ffffff") < CONTRAST && step <= 20; step++) next = mixed(color, "#000000", step / 20);
  return next;
}
type Colors = Pick<Record<PaletteRole, string>, "primary" | "secondary" | "accent" | "text">;
const colors = (primary: string, secondary: string, accent: string, text: string): Colors => ({ primary, secondary, accent, text });
export const colorThemes: { name: string; colors: Colors }[] = [
  { name: "Navy", colors: colors("#1d3557", "#c2cedd", "#9a3b2e", "#232b36") },
  { name: "Forest", colors: colors("#1f4d3a", "#b9cdbf", "#8a4b1f", "#26302b") },
  { name: "Teal", colors: colors("#0b5563", "#b3d3d9", "#a4402a", "#1c2f33") },
  { name: "Slate", colors: colors("#334155", "#cbd5e1", "#0f6e6e", "#1f2733") },
  { name: "Burgundy", colors: colors("#6d1f33", "#e0bfc7", "#2f5d50", "#2b2124") },
  { name: "Plum", colors: colors("#4c2a5c", "#d4c4dc", "#8a5116", "#2a2230") },
  { name: "Bronze", colors: colors("#5a3d1e", "#dccbb2", "#1f5f7a", "#2c2620") },
  { name: "Black", colors: colors("#111111", "#c8c8c8", "#444444", "#1f1f1f") },
];
export const fontPairs: Record<FontRole, string>[] = [
  ["Inter", "Inter"], ["Montserrat", "Inter"], ["DM Sans", "DM Sans"], ["Space Grotesk", "DM Sans"], ["Oswald", "Inter"],
  ["Lora", "DM Sans"], ["Lora", "Lora"], ["Playfair Display", "Lora"], ["DM Serif Display", "DM Sans"],
].map(([heading, body]) => ({ heading, body }));
export const arabicPairs: typeof fontPairs = [
  ["Cairo", "Cairo"], ["Tajawal", "Tajawal"], ["Cairo", "Tajawal"], ["Amiri", "Amiri"], ["Amiri", "Cairo"], ["Amiri", "Tajawal"],
].map(([heading, body]) => ({ heading, body }));

// Before sending

const mostlyArabic = (cv: Cv) => {
  const words = JSON.stringify([cv.person.name, cv.person.headline, shownSections(cv)]);
  return (words.match(/\p{Script=Arabic}/gu)?.length ?? 0) > (words.match(/[A-Z]/g)?.length ?? 0) * 8;
};
/** What someone would want to know before sending this CV. `sample` is the one it started from. */
export function notices(cv: Cv, sample?: Cv): Finding[] {
  const { person } = cv, found: Finding[] = [], shown = shownSections(cv);
  if (!person.name.trim()) found.push({ text: t("Your name is missing."), field: "name" });
  if (!person.email.trim() && !person.phone.trim()) found.push({ text: t("There is no email address or phone number."), field: "contact" });
  if (!shown.length) found.push({ text: t("No section has anything in it yet.") });
  const left = sample ? sampleLeft(cv, sample) : [], most = left.length > 6 ? 5 : 6;
  for (const { section, text } of left.slice(0, most))
    found.push({ text: t("Example text is still here: “{0}”", text.length > 60 ? `${text.slice(0, 59)}…` : text), field: section ? `${section}/title` : text === person.name ? "name" : "contact" });
  if (left.length > most) found.push({ text: t("{0} more pieces of example text are still here.", left.length - most) });
  if (!cv.language && mostlyArabic(cv)) found.push({ text: t("This CV is in Arabic, but its language is set to English. Choose Arabic, so that lines start on the right."), design: true });
  const hidden = cv.sections.filter((section) => section.hidden).map((section) => sectionTitle(section, cv.language));
  if (hidden.length) found.push({ text: t("Hidden, so not in the file: {0}.", hidden.join(", ")) });
  return found;
}
