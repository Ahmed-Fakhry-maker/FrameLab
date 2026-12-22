import { addAsset } from "./assets.ts";
import { canonical } from "./render.ts";
import { refreshIds } from "./schema.ts";
import type { PageMeta, PageType } from "./schema.ts";
import type { Page } from "./schema.ts";
import { cvWords } from "./cvInfo.ts";
import type { CvInfo } from "./cvInfo.ts";

export type TemplateEntry = {
  id: string;
  name: string;
  category: string;
  tags: string[];
  width: number;
  height: number;
  type: PageType;
  preview: string;
  data: string;
  media: { id: string; file: string; credit: string }[];
  /** CVs and cover letters only. */
  cv?: CvInfo;
};

let pending: Promise<TemplateEntry[]> | null = null;
/** The catalog is loaded the first time the template panel opens. */
export function loadCatalog() {
  pending ??= fetch(`${import.meta.env.BASE_URL}templates/catalog.json`).then(async (response) => {
    if (!response.ok) throw new Error("Templates could not be loaded");
    return ((await response.json()) as { templates: TemplateEntry[] }).templates;
  }).catch((error) => { pending = null; throw error; });
  return pending;
}

export type CvFilter = { industry?: string; level?: string; ats?: boolean };

export function searchTemplates(catalog: TemplateEntry[], query: string, category: string, filter: CvFilter = {}) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return catalog.filter((entry) => {
    if (category !== "All" && entry.category !== category) return false;
    const { industry, level, ats } = filter;
    if ((industry || level || ats) && !entry.cv) return false;
    if (industry && entry.cv?.industry !== industry) return false;
    if (level && entry.cv?.level !== level) return false;
    if (ats && !entry.cv?.ats) return false;
    const text = `${entry.name} ${entry.category} ${entry.tags.join(" ")} ${cvWords(entry.cv)}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** Build a new artboard from a template, storing its media and giving every layer a new ID. */
export async function buildTemplate(entry: TemplateEntry): Promise<Page> {
  const response = await fetch(`${import.meta.env.BASE_URL}${entry.data}`);
  if (!response.ok) throw new Error("This template could not be opened. Check your connection and try again.");
  const data = (await response.json()) as { json: string; meta?: PageMeta };
  for (const media of entry.media)
    if (await addAsset(`${import.meta.env.BASE_URL}${media.file}`) !== media.id)
      throw new Error("This template's image could not be verified.");
  const size = { width: entry.width, height: entry.height };
  return {
    id: crypto.randomUUID(), name: entry.name, type: entry.type, ...size,
    json: await canonical({ json: refreshIds(data.json).json, ...size }),
    meta: { ...data.meta, templateId: entry.id },
  };
}
