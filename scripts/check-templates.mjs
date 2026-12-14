// Validate the template library. Runs before every build, so a template with a
// missing file, changed media, or an unsupported layer never ships.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { assetsIn, parseProject, walkLayers } from "../src/schema.ts";

const minimum = { Posts: 10, Stories: 10, Posters: 10, Invitations: 10, "Business cards": 10, Slides: 10, CVs: 10 };
const text = (value) => typeof value === "string" && value.trim().length > 0;

export function checkTemplates(root = "public") {
  const problems = [];
  const read = (file) => {
    const full = path.join(root, file);
    if (!fs.existsSync(full)) { problems.push(`${file} is missing`); return null; }
    return fs.readFileSync(full);
  };
  const json = (file) => {
    const data = read(file);
    try { return data && JSON.parse(data); }
    catch { problems.push(`${file} is not valid JSON`); return null; }
  };
  const templates = json("templates/catalog.json")?.templates ?? [];
  const ids = new Set(), counts = {}, hashes = new Map(), used = new Set(["templates/catalog.json"]);
  for (const entry of templates) {
    const report = (problem) => problems.push(`${entry.id}: ${problem}`);
    if (!text(entry.id) || ids.has(entry.id)) report("needs a unique ID");
    ids.add(entry.id);
    counts[entry.category] = (counts[entry.category] ?? 0) + 1;
    if (!text(entry.name)) report("needs a name");
    if (!(entry.category in minimum)) report(`has an unknown category, ${entry.category}`);
    if (!Array.isArray(entry.tags) || entry.tags.length < 3 || !entry.tags.every(text)) report("needs at least three tags");
    used.add(entry.preview).add(entry.data);
    if (!read(entry.preview)?.length) report("has no preview");
    const layout = json(entry.data);
    if (!layout) continue;
    const listed = new Map(entry.media.map((media) => [media.id, media]));
    for (const { id, file, credit } of entry.media) {
      used.add(file);
      if (!text(credit)) report(`needs a credit for ${file}`);
      if (!hashes.has(file)) {
        const data = read(file);
        hashes.set(file, data && createHash("sha256").update(data).digest("hex"));
      }
      if (hashes.get(file) !== id) report(`${file} changed after the layout was drawn`);
    }
    const references = new Set(assetsIn(layout.json));
    for (const id of references) if (!listed.has(id)) report(`refers to media that is not listed, ${id}`);
    for (const id of listed.keys()) if (!references.has(id)) report(`lists media it does not use, ${id}`);
    try {
      const page = { id: "page", name: entry.name, type: entry.type, width: entry.width, height: entry.height, ...layout };
      const [parsed] = parseProject({ version: 2, name: entry.name, activeId: "page", pages: [page] }).pages;
      if (parsed.json !== layout.json) report("has invalid layer IDs or metadata");
      if (JSON.stringify(parsed.meta ?? {}) !== JSON.stringify(layout.meta)) report("has invalid artboard metadata");
      let words = 0, linked = 0;
      walkLayers(JSON.parse(layout.json).objects, (layer) => {
        if (layer.type === "Textbox") words++;
        if (layer.brand) linked++;
        if (typeof layer.src === "string" && !layer.src.startsWith("asset:")) report("embeds or links to media directly");
      });
      if (!words) report("has no editable text");
      if (!linked) report("has no brand roles");
    } catch (error) { report(error.message); }
  }
  for (const [category, count] of Object.entries(minimum))
    if ((counts[category] ?? 0) < count) problems.push(`${category} has ${counts[category] ?? 0} templates, and needs ${count}`);
  if (fs.existsSync(path.join(root, "templates")))
    for (const entry of fs.readdirSync(path.join(root, "templates"), { recursive: true, withFileTypes: true })) {
      const file = path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/");
      if (entry.isFile() && !used.has(file)) problems.push(`${file} is not used by any template`);
    }
  return { count: templates.length, problems };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { count, problems } = checkTemplates();
  for (const problem of problems) console.error(problem);
  if (problems.length) process.exit(1);
  console.log(`${count} templates are valid.`);
}
