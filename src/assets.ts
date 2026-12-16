// Original media lives once in IndexedDB, addressed by the hash of its bytes.
// Canvases, history, and project files only carry `asset:<id>` references.
import { openDB } from "idb";
import type { DBSchema, IDBPDatabase } from "idb";
import { ASSET, walkLayers } from "./schema.ts";
import type { BrandKit, CanvasJson } from "./schema.ts";

type StoredAsset = { id: string; blob: Blob; createdAt: number };
export type Backup = { id: string; label: string; raw: string; savedAt: number };
interface Database extends DBSchema {
  assets: { key: string; value: StoredAsset };
  kits: { key: string; value: BrandKit };
  backups: { key: string; value: Backup };
}

let connection: Promise<IDBPDatabase<Database>> | null = null;
export function database() {
  connection ??= openDB<Database>("framelab", 1, {
    upgrade(db) {
      db.createObjectStore("assets", { keyPath: "id" });
      db.createObjectStore("kits", { keyPath: "id" });
      db.createObjectStore("backups", { keyPath: "id" });
    },
    terminated() { connection = null; },
  }).catch((error) => { connection = null; throw error; });
  return connection;
}

const blobs = new Map<string, Blob>();
const urls = new Map<string, string>();
const ids = new Map<string, string>();
/** Media held only in memory because the browser refused to store it. */
const unsaved = new Set<string>();
export const hasUnsavedMedia = () => unsaved.size > 0;

export const toDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});
async function toBlob(source: Blob | string) {
  if (typeof source !== "string") return source;
  const response = await fetch(source);
  if (!response.ok) throw new Error("Image could not be loaded");
  return response.blob();
}
async function digest(blob: Blob) {
  const hash = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
function remember(id: string, blob: Blob) {
  if (blobs.has(id)) return;
  blobs.set(id, blob);
  const previous = urls.get(id);
  if (previous) URL.revokeObjectURL(previous);
  const url = URL.createObjectURL(blob);
  urls.set(id, url);
  ids.set(url, id);
}
async function write(id: string) {
  const blob = blobs.get(id);
  if (!blob) return;
  try {
    await (await database()).put("assets", { id, blob, createdAt: Date.now() });
    unsaved.delete(id);
  } catch {
    unsaved.add(id);
  }
}

/** Store media and return its ID. The file stays usable in memory if storage is full. */
export async function addAsset(source: Blob | string): Promise<string> {
  const blob = await toBlob(source);
  if (!blob.size) throw new Error("The file is empty");
  const id = await digest(blob);
  remember(id, blob);
  // Writing again also refreshes the timestamp that protects recent media from cleanup.
  await write(id);
  return id;
}
export async function retryUnsavedMedia() {
  for (const id of [...unsaved]) await write(id);
  return unsaved.size === 0;
}
/** Bring stored media into memory. Returns the IDs that could not be found. */
export async function loadAssets(wanted: Iterable<string>) {
  const missing: string[] = [];
  for (const id of wanted) {
    if (blobs.has(id)) continue;
    try {
      const found = await (await database()).get("assets", id);
      if (found) remember(id, found.blob);
      else missing.push(id);
    } catch {
      missing.push(id);
    }
  }
  return missing;
}
export async function assetIsStored(id: string) {
  try { return !!(await (await database()).getKey("assets", id)); }
  catch { return false; }
}

export const hasAsset = (reference: string) => blobs.has(reference.slice(ASSET.length));
const missingPicture = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#e5e7eb"/><path d="M130 190l50-60 40 45 22-25 38 40z" fill="none" stroke="#6b7280" stroke-width="6" stroke-linejoin="round"/><text x="200" y="240" font-family="sans-serif" font-size="22" text-anchor="middle" fill="#4b5563">Image unavailable</text></svg>`;
export function assetUrl(id: string) {
  const known = urls.get(id);
  if (known) return known;
  // The placeholder keeps its asset ID, so saving never discards the reference.
  const url = URL.createObjectURL(new Blob([missingPicture], { type: "image/svg+xml" }));
  urls.set(id, url);
  ids.set(url, id);
  return url;
}
const pictures = new Map<string, Promise<ImageBitmap>>();
/** A stored picture ready to draw, or null when its file is missing. Takes `asset:<id>`. */
export async function assetPicture(reference: string) {
  const id = reference.slice(ASSET.length);
  if (!blobs.has(id)) await loadAssets([id]);
  const blob = blobs.get(id);
  if (!blob) return null;
  const known = pictures.get(id);
  const picture = known ?? createImageBitmap(blob);
  pictures.delete(id);
  pictures.set(id, picture);
  // Keep a few, since sliders redraw them constantly and each takes several megabytes.
  while (pictures.size > 12) pictures.delete(pictures.keys().next().value!);
  try { return await picture; }
  catch { pictures.delete(id); return null; }
}
export async function assetDataUrl(id: string) {
  const blob = blobs.get(id);
  if (!blob) return null;
  // Some systems give picture files no type. Browsers recognize the bytes, but
  // project files only accept media with a label. Sound and video get theirs when added.
  return (await toDataUrl(blob)).replace(/^data:(?!(?:image|audio|video)\/)[^;,]*/, "data:image/png");
}
/** Replace temporary image addresses with embedded data, for files that leave the app. */
export async function embedMedia(markup: string) {
  for (const url of new Set(markup.match(/blob:[^"'\s<>)]+/g) ?? [])) {
    const id = ids.get(url);
    const data = id ? await assetDataUrl(id) : null;
    if (data) markup = markup.replaceAll(url, data);
  }
  return markup;
}

export function dehydrate(canvas: CanvasJson) {
  walkLayers(canvas.objects, (layer) => {
    const id = typeof layer.src === "string" ? ids.get(layer.src) : undefined;
    if (id) layer.src = ASSET + id;
  });
  return canvas;
}
export function hydrate(json: string): CanvasJson {
  const canvas = JSON.parse(json) as CanvasJson;
  walkLayers(canvas.objects, (layer) => {
    if (typeof layer.src === "string" && layer.src.startsWith(ASSET))
      layer.src = assetUrl(layer.src.slice(ASSET.length));
  });
  return canvas;
}

const GRACE_PERIOD = 24 * 60 * 60 * 1000;
/** Remove media nothing refers to. Recent files stay, because another tab's undo may need them. */
export async function removeUnusedAssets(keep: Set<string>, now = Date.now()) {
  try {
    const db = await database();
    for (const id of await db.getAllKeys("assets")) {
      if (keep.has(id)) continue;
      const asset = await db.get("assets", id);
      if (asset && now - asset.createdAt > GRACE_PERIOD) await db.delete("assets", id);
    }
  } catch { /* Cleanup is optional. */ }
}

export async function saveBackup(label: string, raw: string) {
  const db = await database();
  const id = `${label}-${new Date().toISOString()}`;
  await db.put("backups", { id, label, raw, savedAt: Date.now() });
  if ((await db.get("backups", id))?.raw !== raw) throw new Error("Backup could not be verified");
}
export async function latestBackup(): Promise<Backup | null> {
  try {
    const all = await (await database()).getAll("backups");
    return all.sort((a, b) => b.savedAt - a.savedAt)[0] ?? null;
  } catch { return null; }
}
