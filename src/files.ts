// Startup, version 1 migration, and portable project files.
import { StaticCanvas } from "fabric";
import { addAsset, assetDataUrl, assetIsStored, loadAssets, removeUnusedAssets, saveBackup } from "./assets.ts";
import { megabytes, packProject, PROJECT_FILE_LIMIT, ProjectFileError } from "./bundle.ts";
import { readStart } from "./cvStart.ts";
import { seedCanvas } from "./editor.ts";
import { useKits } from "./kits.ts";
import { serialize } from "./render.ts";
import { migrateV1, parseProjectV1, parseBundle, parseProject, projectAssets } from "./schema.ts";
import type { Project } from "./schema.ts";
import { LEGACY_KEY, STORAGE_KEY, useProject } from "./store.ts";
import { buildTemplate, loadCatalog } from "./templates.ts";

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };

async function starterJson() {
  const canvas = new StaticCanvas(undefined, { width: 540, height: 700, renderOnAddRemove: false });
  try { await seedCanvas(canvas); return serialize(canvas); }
  finally { void canvas.dispose(); }
}
/** New visitors start with a CV ready to edit. Without the template library, they get the poster. */
async function starterProject(): Promise<Project> {
  try {
    const entry = (await loadCatalog()).find(({ id }) => id === "cv-classic");
    if (entry) {
      const page = { ...await buildTemplate(entry), name: "My CV" };
      return { version: 2, name: "My CV", activeId: page.id, pages: [page] };
    }
  } catch { /* Offline on the first visit: use the poster, which needs no download. */ }
  return posterProject();
}
async function posterProject(): Promise<Project> {
  return {
    version: 2, name: "Botanical studio", activeId: "page-1",
    pages: [{
      id: "page-1", name: "Botanical poster", type: "artboard", width: 540, height: 700,
      json: await starterJson(), meta: { background: { color: "background" } },
    }],
  };
}
async function upgrade(value: unknown) {
  const project = await migrateV1(value, addAsset);
  // Version 1 filled this artboard with the starter poster the first time it opened.
  if (project.pages.some((page) => page.id === "page-1" && page.json === null)) {
    const json = await starterJson();
    project.pages = project.pages.map((page) => page.id === "page-1" && page.json === null ? { ...page, json } : page);
  }
  return project;
}

/**
 * Open the saved project. The version 1 save is never modified here: it is
 * archived only after a later startup has reopened the complete upgraded copy.
 */
export async function boot() {
  const { restore } = useProject.getState();
  const kits = useKits.getState().load();
  const saved = read(STORAGE_KEY);
  const legacy = read(LEGACY_KEY);
  let project: Project | null = null;
  let notice = "";
  if (saved) {
    try { project = parseProject(JSON.parse(saved)); }
    catch {
      await saveBackup("damaged", saved).catch(() => {
        try { localStorage.setItem(`${STORAGE_KEY}-damaged`, saved); } catch { /* Keep starting. */ }
      });
      notice = "Your last save was damaged. A copy is in the project menu under Download backup.";
    }
  }
  if (project) {
    let missing = await loadAssets(projectAssets(project.pages));
    if (missing.length && legacy) {
      // An interrupted upgrade can leave media behind. The original still has it.
      await migrateV1(JSON.parse(legacy), addAsset).catch(() => {});
      missing = await loadAssets(missing);
    }
    if (missing.length)
      notice = `${missing.length} image${missing.length === 1 ? " is" : "s are"} no longer in this browser. Open a downloaded project file to recover ${missing.length === 1 ? "it" : "them"}.`;
    else if (legacy) {
      const stored = await Promise.all([...projectAssets(project.pages)].map(assetIsStored));
      if (stored.every(Boolean))
        await saveBackup("version-1", legacy).then(() => localStorage.removeItem(LEGACY_KEY)).catch(() => {});
    }
  } else if (legacy) {
    try { project = await upgrade(JSON.parse(legacy)); }
    catch {
      notice = "Your saved project could not be opened. The original is still in this browser: use Download backup in the project menu.";
    }
  }
  await kits;
  const start = readStart(location.search, location.hash);
  if (project || !start) restore(project ?? await starterProject(), notice);
  if (start) {
    // Reloading the page must not add it again.
    history.replaceState(null, "", location.pathname);
    try { await (await import("./start.ts")).openStart(start, !project); }
    catch (error) {
      if (!project) restore(await starterProject());
      useProject.setState({ notice: error instanceof Error ? error.message : "That could not be opened. Please try again." });
    }
  }
  watchOtherTabs();
  const keep = projectAssets(useProject.getState().pages);
  for (const kit of useKits.getState().kits) for (const logo of kit.logos) keep.add(logo.assetId);
  // Kit logos are needed for previews. Cleanup can finish after the editor opens.
  await loadAssets(keep);
  void removeUnusedAssets(keep);
}

/** Both tabs save to the same place, so a save made elsewhere needs a decision here. */
function watchOtherTabs() {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      // Read both copies the same way, so only real differences count.
      const { name, pages } = parseProject(JSON.parse(event.newValue));
      const state = useProject.getState();
      const mine = parseProject({ version: 2, name: state.name, pages: state.pages, activeId: state.activeId });
      // Opening another artboard also saves, but changes nothing worth asking about.
      const same = name === mine.name && JSON.stringify(pages) === JSON.stringify(mine.pages);
      state.setConflict(!same);
    } catch { /* An unreadable save is handled the next time the editor opens. */ }
  });
}
/** Replace this tab's copy with the one another tab saved. */
export async function openOtherVersion() {
  const project = parseProject(JSON.parse(read(STORAGE_KEY) ?? "null"));
  await Promise.all([loadAssets(projectAssets(project.pages)), useKits.getState().load()]);
  useProject.getState().restore(project);
}

export const legacyCopy = () => read(LEGACY_KEY) ?? read(`${STORAGE_KEY}-damaged`);

/** Everything needed to reopen this project elsewhere, and how many pictures could not be found. */
export async function bundleProject() {
  const { name, pages, activeId } = useProject.getState();
  const used = new Set(pages.map((page) => page.meta?.kitId));
  const kits = useKits.getState().kits.filter((kit) => used.has(kit.id));
  const wanted = projectAssets(pages);
  for (const kit of kits) for (const logo of kit.logos) wanted.add(logo.assetId);
  const missing = await loadAssets(wanted);
  const assets: Record<string, string> = {};
  for (const id of wanted) {
    const data = await assetDataUrl(id);
    if (data) assets[id] = data;
  }
  return { files: packProject({ name, pages, activeId }, assets, kits), missing: missing.length };
}

/** Read and check a project file. Nothing changes until `open` is called. */
export async function readProjectFile(file: File): Promise<{ name: string; open: () => Promise<void> }> {
  if (file.size > PROJECT_FILE_LIMIT)
    throw new ProjectFileError(`This file is ${megabytes(file.size)}. Project files can be up to ${megabytes(PROJECT_FILE_LIMIT)}.`);
  const value = JSON.parse(await file.text());
  if (value?.version === 1)
    return { name: parseProjectV1(value).name, open: async () => useProject.getState().restore(await upgrade(value)) };
  const bundle = parseBundle(value);
  return {
    name: bundle.project.name,
    open: async () => {
      for (const [id, data] of Object.entries(bundle.assets))
        if (await addAsset(data) !== id) throw new Error("Project media does not match its reference");
      const missing = await loadAssets(projectAssets(bundle.project.pages));
      const known = new Set(useKits.getState().kits.map((kit) => kit.id));
      for (const kit of bundle.brandKits) if (!known.has(kit.id)) await useKits.getState().save(kit);
      useProject.getState().restore(bundle.project,
        missing.length ? `${missing.length} image${missing.length === 1 ? " is" : "s are"} missing from this project file.` : "");
    },
  };
}
