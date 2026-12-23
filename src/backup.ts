// Remembers the last project file someone downloaded, to remind them when it is out of date.
import type { Page } from "./schema.ts";

const KEY = "framelab-last-backup";
export type Backup = { at: number; pages: string };
/** A short text that changes when any page's name or content does. */
export function fingerprint(pages: Pick<Page, "name" | "json">[]) {
  let hash = 5381;
  for (const { name, json } of pages) {
    const words = `${name}\n${json ?? ""}\n`;
    for (let index = 0; index < words.length; index++) hash = ((hash * 33) ^ words.charCodeAt(index)) >>> 0;
  }
  return `${pages.length}-${hash.toString(36)}`;
}
export function rememberBackup(pages: Page[]) {
  // Without storage there is nothing to remember, and the reminder stays.
  try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), pages: fingerprint(pages) } satisfies Backup)); } catch { /* Storage can be full or turned off. */ }
}
export function lastBackup(): Backup | null {
  try {
    const { at, pages } = JSON.parse(localStorage.getItem(KEY) ?? "null") ?? {};
    return Number.isFinite(at) && typeof pages === "string" ? { at, pages } : null;
  } catch { return null; }
}
/** What to tell someone about their backup, and whether they need a new one. */
export function backupAdvice(pages: Pick<Page, "name" | "json">[], last: Backup | null): { needed: boolean; text: string } {
  if (!last) return { needed: true, text: "Your work is only in this browser. Clearing the browser's data deletes it, so keep a backup file." };
  const day = new Date(last.at).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
  return last.pages === fingerprint(pages) ? { needed: false, text: `Your backup from ${day} is up to date.` }
    : { needed: true, text: `You have made changes since your last backup on ${day}.` };
}
