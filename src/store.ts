import { create } from "zustand";
export type Page = {
  id: string;
  name: string;
  json: string | null;
  thumbnail?: string;
  width: number;
  height: number;
};
export type Project = {
  version: 1;
  name: string;
  pages: Page[];
  activeId: string;
};
export function parseProject(value: unknown): Project {
  if (!value || typeof value !== "object") throw new Error("Invalid project");
  const candidate = value as Project;
  if (
    candidate.version !== 1 ||
    typeof candidate.name !== "string" ||
    candidate.name.length > 100 ||
    !Array.isArray(candidate.pages) ||
    !candidate.pages.length ||
    candidate.pages.length > 50
  )
    throw new Error("Invalid project");
  const ids = new Set<string>();
  const validateLayers = (layers: unknown, depth = 0) => {
    if (!Array.isArray(layers) || layers.length > 2000 || depth > 12)
      throw new Error("Invalid layers");
    const supported = new Set([
      "rect",
      "circle",
      "textbox",
      "text",
      "i-text",
      "itext",
      "image",
      "polygon",
      "polyline",
      "ellipse",
      "line",
      "path",
      "group",
      "activeselection",
    ]);
    for (const layer of layers) {
      if (
        !layer ||
        typeof layer.type !== "string" ||
        !supported.has(layer.type.toLowerCase())
      )
        throw new Error("Unsupported layer");
      if (layer.objects !== undefined) validateLayers(layer.objects, depth + 1);
    }
  };
  const pages = candidate.pages.map((page) => {
    if (
      !page ||
      typeof page.id !== "string" ||
      ids.has(page.id) ||
      typeof page.name !== "string" ||
      page.name.length > 100 ||
      !Number.isFinite(page.width) ||
      !Number.isFinite(page.height) ||
      page.width < 1 ||
      page.height < 1 ||
      page.width > 8000 ||
      page.height > 8000 ||
      (page.json !== null && typeof page.json !== "string")
    )
      throw new Error("Invalid artboard");
    ids.add(page.id);
    if (page.json !== null) validateLayers(JSON.parse(page.json).objects);
    return {
      id: page.id,
      name: page.name,
      width: page.width,
      height: page.height,
      json: page.json,
      thumbnail:
        typeof page.thumbnail === "string" ? page.thumbnail : undefined,
    };
  });
  if (!ids.has(candidate.activeId)) throw new Error("Invalid active artboard");
  return {
    version: 1,
    name: candidate.name,
    pages,
    activeId: candidate.activeId,
  };
}
const initial: Project = {
  version: 1,
  name: "Botanical studio",
  pages: [
    {
      id: "page-1",
      name: "Botanical poster",
      json: null,
      width: 540,
      height: 700,
    },
  ],
  activeId: "page-1",
};
let restored = initial;
try {
  const saved = JSON.parse(localStorage.getItem("framelab-project") || "null");
  if (saved) restored = parseProject(saved);
} catch {
  /* Start fresh if storage is unavailable. */
}
function persist(project: Project) {
  try {
    localStorage.setItem("framelab-project", JSON.stringify(project));
    return true;
  } catch {
    return false;
  }
}
type State = Project & {
  history: string[];
  historyIndex: number;
  savedAt: number;
  savedLocally: boolean;
  commit: (pages: Page[], activeId?: string) => void;
  rename: (name: string) => void;
  navigate: (id: string) => void;
  restore: (project: Project) => void;
  travel: (direction: number) => void;
};
export const useProject = create<State>((set, get) => ({
  ...restored,
  history: [JSON.stringify(restored)],
  historyIndex: 0,
  savedAt: Date.now(),
  savedLocally: true,
  commit: (pages, activeId = get().activeId) => {
    const state = get();
    const project: Project = { version: 1, name: state.name, pages, activeId };
    const encoded = JSON.stringify(project);
    if (state.history[state.historyIndex] === encoded) return;
    const history = [
      ...state.history.slice(0, state.historyIndex + 1),
      encoded,
    ].slice(-60);
    const savedLocally = persist(project);
    set({
      ...project,
      history,
      historyIndex: history.length - 1,
      savedAt: Date.now(),
      savedLocally,
    });
  },
  rename: (name) => {
    const state = get();
    const savedLocally = persist({
      version: 1,
      name,
      pages: state.pages,
      activeId: state.activeId,
    });
    set({ name, savedAt: Date.now(), savedLocally });
  },
  navigate: (activeId) => {
    const state = get();
    if (!state.pages.some((page) => page.id === activeId)) return;
    const savedLocally = persist({
      version: 1,
      name: state.name,
      pages: state.pages,
      activeId,
    });
    set({ activeId, savedLocally });
  },
  restore: (project) => {
    const safeProject = parseProject(project);
    const savedLocally = persist(safeProject);
    set({
      ...safeProject,
      history: [JSON.stringify(safeProject)],
      historyIndex: 0,
      savedAt: Date.now(),
      savedLocally,
    });
  },
  travel: (direction) => {
    const state = get();
    const historyIndex = state.historyIndex + direction;
    if (historyIndex < 0 || historyIndex >= state.history.length) return;
    const project = JSON.parse(state.history[historyIndex]);
    const savedLocally = persist(project);
    set({ ...project, historyIndex, savedAt: Date.now(), savedLocally });
  },
}));
