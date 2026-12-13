import type { Page } from "./schema.ts";

// Pages are immutable, so snapshots share every page that did not change.
export type Snapshot = { name: string; pages: Page[]; activeId: string };
export type History = { entries: Snapshot[]; index: number; key: string | null; time: number };

export const HISTORY_LIMIT = 60;
/** Repeated edits of the same property within this window form one undo step. */
export const MERGE_WINDOW = 900;

export const startHistory = (snapshot: Snapshot): History =>
  ({ entries: [snapshot], index: 0, key: null, time: 0 });

const samePages = (a: Page[], b: Page[]) =>
  a.length === b.length && a.every((page, i) => {
    const other = b[i];
    return page === other || (page.id === other.id && page.json === other.json &&
      page.name === other.name && page.width === other.width && page.height === other.height &&
      page.type === other.type && JSON.stringify(page.meta) === JSON.stringify(other.meta));
  });

export function record(history: History, next: Snapshot, key: string | null, time: number): History {
  const current = history.entries[history.index];
  if (current.name === next.name && samePages(current.pages, next.pages)) return history;
  const merge = key !== null && history.key === key && time - history.time < MERGE_WINDOW &&
    history.index === history.entries.length - 1 && history.index > 0;
  const entries = [...history.entries.slice(0, history.index + (merge ? 0 : 1)), next]
    .slice(-HISTORY_LIMIT);
  return { entries, index: entries.length - 1, key, time };
}

/** Step through history, staying on the current artboard when it still exists. */
export function step(history: History, direction: number, activeId: string) {
  const index = history.index + direction;
  if (index < 0 || index >= history.entries.length) return null;
  const snapshot = history.entries[index];
  const before = new Set(history.entries[history.index].pages.map((page) => page.id));
  const added = direction > 0 ? snapshot.pages.some((page) => !before.has(page.id)) : false;
  const keep = !added && snapshot.pages.some((page) => page.id === activeId);
  return {
    history: { ...history, index, key: null },
    snapshot: keep ? { ...snapshot, activeId } : snapshot,
  };
}
