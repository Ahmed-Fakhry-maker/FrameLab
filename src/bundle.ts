// Portable project files. Downloads and imports share one size limit, so FrameLab
// can always open what it saved. No browser UI here: Node checks use it directly.
import { projectAssets } from "./schema.ts";
import type { BrandKit, Page, Project } from "./schema.ts";

export const PROJECT_FILE_LIMIT = 200 * 1024 * 1024;
/** A problem whose message is written for the person using the editor. */
export class ProjectFileError extends Error {}

export const megabytes = (bytes: number) => `${Math.round(bytes / 1024 / 1024)} MB`;
const bytesOf = (text: string) => new Blob([text]).size;

/**
 * Write the project as one file, or as several when it is over the limit. Each
 * file is a complete project holding some of the artboards, in their order.
 */
export function packProject(
  project: Omit<Project, "version">,
  assets: Record<string, string>,
  kits: BrandKit[],
  limit = PROJECT_FILE_LIMIT,
): Blob[] {
  const entries = new Map(Object.entries(assets).map(([id, data]) => [id, `${JSON.stringify(id)}:${JSON.stringify(data)}`]));
  const sizes = new Map([...entries].map(([id, entry]) => [id, bytesOf(entry)]));
  const plan = (pages: Page[], name = project.name) => {
    const used = new Set(pages.map((page) => page.meta?.kitId));
    const brandKits = kits.filter((kit) => used.has(kit.id));
    const wanted = projectAssets(pages);
    for (const kit of brandKits) for (const logo of kit.logos) wanted.add(logo.assetId);
    const media = [...wanted].filter((id) => entries.has(id));
    const activeId = pages.some((page) => page.id === project.activeId) ? project.activeId : pages[0].id;
    // Media goes last, as separate pieces, so a large project never becomes one huge string.
    const head = `${JSON.stringify({ version: 2, name, pages, activeId, brandKits }).slice(0, -1)},"assets":{`;
    const commas = Math.max(0, media.length - 1);
    return { head, media, size: bytesOf(head) + media.reduce((sum, id) => sum + sizes.get(id)!, commas) + 2 };
  };
  const write = ({ head, media }: ReturnType<typeof plan>) =>
    new Blob([head, ...media.flatMap((id, index) => index ? [",", entries.get(id)!] : [entries.get(id)!]), "}}"],
      { type: "application/json" });

  const whole = plan(project.pages);
  if (whole.size <= limit) return [write(whole)];
  // Part names add a few characters, so plan with the longest one.
  const label = (part: number, count: number) => {
    const suffix = ` (${part} of ${count})`;
    return project.name.slice(0, 100 - suffix.length) + suffix;
  };
  const fits = (pages: Page[]) => plan(pages, label(99, 99)).size <= limit;
  const parts: Page[][] = [];
  for (const page of project.pages) {
    if (!fits([page]))
      throw new ProjectFileError(`“${page.name}” is over the ${megabytes(limit)} project file limit. Use smaller pictures on that artboard, then download again.`);
    const last = parts.at(-1);
    if (last && fits([...last, page])) last.push(page);
    else parts.push([page]);
  }
  return parts.map((pages, index) => write(plan(pages, label(index + 1, parts.length))));
}
