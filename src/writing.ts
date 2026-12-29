// Asking for AI writing help, and putting a suggestion where it belongs. Only the text it needs is sent.
import { bodyText, lineText } from "./cv.ts";
import type { Body, Cv } from "./cv.ts";
import { cvText } from "./cvExport.ts";
import { t, uiLanguage } from "./i18n.ts";
import { ADVERT_LIMIT, NAME_LIMIT, textLimits, WRITE_PATH } from "../server/rules.js";
import type { WriteAnswer, WriteKind, WriteProblem, WriteRequest } from "../server/rules.js";

export type Ask = Omit<WriteRequest, "person">;
export type Reply = WriteAnswer | WriteProblem;
/** What a suggestion is about: one line of a text, or all of it. */
export type Spot = { kind: WriteKind; before: string; /** Where the line was. */ line?: number };

const KEY = "framelab-writing-id";
let mine: string | null = null;
/** A random ID, only for counting this browser's requests. */
function person() {
  if (mine) return mine;
  try { mine = localStorage.getItem(KEY); } catch { /* Storage can be turned off. */ }
  if (!mine || !/^[0-9a-f-]{36}$/.test(mine)) {
    mine = crypto.randomUUID();
    try { localStorage.setItem(KEY, mine); } catch { /* It lasts until the page closes. */ }
  }
  return mine;
}
const WAIT = 65_000;
/** Ask for one suggestion. Anything that goes wrong comes back as a problem to show. */
export async function askForHelp(ask: Ask, signal: AbortSignal): Promise<Reply> {
  const stop = new AbortController(), end = () => stop.abort(), timer = setTimeout(end, WAIT);
  signal.addEventListener("abort", end);
  try {
    const response = await fetch(WRITE_PATH, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...ask, person: person() }), signal: stop.signal });
    const reply = await response.json() as Partial<WriteAnswer> & Partial<WriteProblem>;
    if (response.ok && typeof reply.text === "string" && reply.text.trim()) return reply as WriteAnswer;
    if (!response.ok && typeof reply.error === "string") return reply as WriteProblem;
  } catch { /* Offline, too slow, or not an answer. */ } finally { clearTimeout(timer); signal.removeEventListener("abort", end); }
  return { error: "unavailable" };
}
export function problemText(problem: WriteProblem) {
  if (problem.error === "declined") return t("The AI did not write anything for this text. Your own words have not changed.");
  if (problem.error !== "limit") return t("AI writing help cannot be reached right now. Your own words have not changed.");
  const time = new Date(problem.resets).toLocaleTimeString(uiLanguage() === "ar" ? "ar-u-nu-latn" : undefined, { hour: "numeric", minute: "2-digit" });
  return problem.scope === "person" ? t("You have used all of today’s suggestions. There are more after {0}.", time) : t("Too many suggestions were asked for on your network today. There are more after {0}.", time);
}
/** What is wrong with a text before it is even sent. */
export const tooLong = (kind: WriteKind, text: string) => text.length > textLimits[kind] ? t("This text is too long for AI writing help. Keep it under {0} characters.", textLimits[kind]) : null;

/** A text as it is sent: its lines, without the empty ones. */
export const saidIn = (body: Body | undefined) => (body?.lines ?? []).map((line) => lineText(line).trim()).filter(Boolean).join("\n");
const lineAt = (body: Body | undefined, { line, before }: Spot) => {
  const lines = (body?.lines ?? []).map((item) => lineText(item).trim());
  return line !== undefined && lines[line] === before ? line : lines.indexOf(before);
};
/** The text with a suggestion in it, or nothing when the words it was written for have changed. */
export function withSuggestion(body: Body | undefined, spot: Spot, text: string): Body | null {
  if (spot.kind !== "improve") return saidIn(body) === spot.before ? { lines: text.split("\n").map((line) => [{ text: line }]) } : null;
  const at = lineAt(body, spot);
  return at < 0 ? null : { ...body, lines: body!.lines.map((line, index) => index === at ? [{ text }] : line) };
}
/** Whether using a suggestion would lose bold, italic, or a link. */
export function losesStyle(body: Body | undefined, spot: Spot) {
  const lines = spot.kind === "improve" ? [body?.lines[lineAt(body, spot)] ?? []] : body?.lines ?? [];
  return lines.some((line) => line.some(({ b, i, u, link }) => b || i || u || link));
}

const plain = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The CV's words for a letter, without the person's name, contact details, links, or photo. */
export function cvForLetter(cv: Cv) {
  const { name, headline, email, phone, links } = cv.person;
  let text = cvText({ ...cv, person: { name: "", headline, email: "", phone: "", city: "", links: [] } });
  // They can also be in the text itself.
  for (const own of [name, email, phone, ...links.map(({ address }) => address)]) if (own.trim().length > 3) text = text.replace(new RegExp(plain(own.trim()), "g"), "");
  text = text.replace(/[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>(),;]+|(?:https?:\/\/|www\.)\S+|\+\d[\d\s().-]{6,}\d/gi, "").replace(/ {2,}/g, " ").trim();
  if (text.length <= textLimits.letter) return text;
  // The latest work comes first, so the end is what a letter needs least.
  const cut = text.slice(0, textLimits.letter);
  return cut.slice(0, Math.max(cut.lastIndexOf("\n"), 1)).trim();
}
/** Everything a draft is written from, or nothing when the CV has nothing in it yet. */
export function letterAsk(cv: Cv, { role, company }: { role?: string; company?: string }, advert: string): Ask | null {
  const text = cv.sections.some(({ hidden, text: words, entries }) => !hidden && (bodyText(words).trim() || entries?.some((entry) => !entry.hidden && entry.title.trim()))) ? cvForLetter(cv) : "";
  if (!text) return null;
  const some = (words: string | undefined, limit: number) => words?.trim().slice(0, limit) || undefined;
  return { kind: "letter", language: cv.language ?? "en", text, role: some(role, NAME_LIMIT), company: some(company, NAME_LIMIT), advert: some(advert, ADVERT_LIMIT) };
}
