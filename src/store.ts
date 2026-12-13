import { create } from "zustand";
import { hasUnsavedMedia, retryUnsavedMedia } from "./assets.ts";
import { record, startHistory, step } from "./history.ts";
import type { History } from "./history.ts";
import { parseProject } from "./schema.ts";
import type { Page, Project } from "./schema.ts";

export type { Page, Project } from "./schema.ts";
export const STORAGE_KEY = "framelab-project-v2";
export const LEGACY_KEY = "framelab-project";

const blank: Project = {
  version: 2,
  name: "Untitled project",
  pages: [{ id: "page-1", name: "Artboard 1", type: "artboard", json: null, width: 540, height: 700 }],
  activeId: "page-1",
};

function persist({ name, pages, activeId }: Omit<Project, "version">) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, name, pages, activeId }));
    return true;
  } catch {
    return false;
  }
}

type State = Project & {
  history: History;
  savedLocally: boolean;
  /** Another tab saved a different version. Saving here waits until one is chosen. */
  conflict: boolean;
  /** A message from startup that the editor shows once. */
  notice: string;
  /** Apply one user action. Edits sharing a `mergeKey` in quick succession undo together. */
  commit: (pages: Page[], activeId?: string, mergeKey?: string) => void;
  rename: (name: string) => void;
  navigate: (id: string) => void;
  restore: (project: Project, notice?: string) => void;
  travel: (direction: number) => void;
  retrySave: () => Promise<boolean>;
  setConflict: (conflict: boolean) => void;
};

export const useProject = create<State>((set, get) => {
  // Whether the newest project state reached storage. Media is tracked separately,
  // so a slow media retry can never hide a project save that failed after it began.
  let written = true;
  const write = (next: Omit<Project, "version">) => { written = !get().conflict && persist(next); };
  const isSaved = () => written && !hasUnsavedMedia();
  const apply = (next: Omit<Project, "version">, history: History) => {
    write(next);
    const savedLocally = isSaved();
    set({ ...next, history, savedLocally });
    if (written && !savedLocally)
      void retryUnsavedMedia().then(() => set({ savedLocally: isSaved() }));
  };
  const transact = (change: Partial<Omit<Project, "version">>, key: string | null) => {
    const state = get();
    const next = { name: state.name, pages: state.pages, activeId: state.activeId, ...change };
    const history = record(state.history, next, key, Date.now());
    if (history === state.history) return;
    apply(next, history);
  };
  return {
    ...blank,
    history: startHistory(blank),
    savedLocally: true,
    conflict: false,
    notice: "",
    commit: (pages, activeId, mergeKey) =>
      transact({ pages, activeId: activeId ?? get().activeId }, mergeKey ?? null),
    rename: (name) => transact({ name }, "rename"),
    navigate: (activeId) => {
      const { name, pages } = get();
      if (!pages.some((page) => page.id === activeId)) return;
      write({ name, pages, activeId });
      set({ activeId, savedLocally: isSaved() });
    },
    restore: (project, notice = "") => {
      const { name, pages, activeId } = parseProject(project);
      // Opening a project is a deliberate choice of version.
      set({ conflict: false });
      apply({ name, pages, activeId }, startHistory({ name, pages, activeId }));
      set({ notice });
    },
    travel: (direction) => {
      const state = get();
      const result = step(state.history, direction, state.activeId);
      if (result) apply(result.snapshot, result.history);
    },
    retrySave: async () => {
      await retryUnsavedMedia();
      write(get());
      const savedLocally = isSaved();
      set({ savedLocally });
      return savedLocally;
    },
    setConflict: (conflict) => {
      if (conflict === get().conflict) return;
      set({ conflict });
      // Once the versions agree again, or this one is chosen, save straight away.
      if (!conflict) write(get());
      else written = false;
      set({ savedLocally: isSaved() });
    },
  };
});

/** Artboard previews are derived data, so they stay out of history and saved files. */
export const useThumbnails = create<Record<string, { json: string | null; width: number; height: number; url: string }>>(() => ({}));
export const setThumbnail = (page: Page, url: string) =>
  useThumbnails.setState({ [page.id]: { json: page.json, width: page.width, height: page.height, url } });
