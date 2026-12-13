// Startup, version 1 migration, and portable project files.
import { StaticCanvas } from "fabric";
import { addAsset, assetDataUrl, assetIsStored, loadAssets, removeUnusedAssets, saveBackup } from "./assets.ts";
import { seedCanvas } from "./editor.ts";
import { useKits } from "./kits.ts";
import { serialize } from "./render.ts";
import { migrateV1, parseBundle, parseProject, projectAssets } from "./schema.ts";
import type { Project } from "./schema.ts";
import { LEGACY_KEY, STORAGE_KEY, useProject } from "./store.ts";

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };

async function starterJson() {
  const canvas = new StaticCanvas(undefined, { width: 540, height: 700, renderOnAddRemove: false });
  try { await seedCanvas(canvas); return serialize(canvas); }
  finally { void canvas.dispose(); }
}
async function starterProject(): Promise<Project> {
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
  restore(project ?? await starterProject(), notice);
  const keep = projectAssets(useProject.getState().pages);
  for (const kit of useKits.getState().kits) for (const logo of kit.logos) keep.add(logo.assetId);
  // Kit logos are needed for previews. Cleanup can finish after the editor opens.
  await loadAssets(keep);
  void removeUnusedAssets(keep);
}

export const legacyCopy = () => read(LEGACY_KEY) ?? read(`${STORAGE_KEY}-damaged`);

export async function bundleProject() {
  const { name, pages, activeId } = useProject.getState();
  const used = new Set(pages.map((page) => page.meta?.kitId));
  const brandKits = useKits.getState().kits.filter((kit) => used.has(kit.id));
  const assets: Record<string, string> = {};
  const wanted = projectAssets(pages);
  for (const kit of brandKits) for (const logo of kit.logos) wanted.add(logo.assetId);
  for (const id of wanted) {
    const data = await assetDataUrl(id);
    if (data) assets[id] = data;
  }
  return new Blob([JSON.stringify({ version: 2, name, pages, activeId, assets, brandKits }, null, 2)],
    { type: "application/json" });
}

const FILE_LIMIT = 200 * 1024 * 1024;
export async function openProjectFile(file: File) {
  if (file.size > FILE_LIMIT) throw new Error("Project file is too large");
  const value = JSON.parse(await file.text());
  if (value?.version === 1) {
    useProject.getState().restore(await upgrade(value));
    return;
  }
  const bundle = parseBundle(value);
  for (const [id, data] of Object.entries(bundle.assets))
    if (await addAsset(data) !== id) throw new Error("Project media does not match its reference");
  const missing = await loadAssets(projectAssets(bundle.project.pages));
  const known = new Set(useKits.getState().kits.map((kit) => kit.id));
  for (const kit of bundle.brandKits) if (!known.has(kit.id)) await useKits.getState().save(kit);
  useProject.getState().restore(bundle.project,
    missing.length ? `${missing.length} image${missing.length === 1 ? " is" : "s are"} missing from this project file.` : "");
}
