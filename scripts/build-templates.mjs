// Draw the template library: artwork, editable layouts, previews, and the catalog.
// Run after changing anything in scripts/templates: npm run templates
import fs from "node:fs";
import path from "node:path";
import { createServer } from "vite";
import { cvDesigns } from "../src/cvDesigns.ts";
import { looks } from "../src/site/pages.ts";
import { launch } from "./harness.mjs";
import { artwork } from "./templates/art.mjs";

const output = path.resolve("public/templates");
const server = await createServer({ server: { port: 0 }, logLevel: "error" });
await server.listen();
const origin = server.resolvedUrls.local[0];
const browser = await launch();
const save = (file, data) => {
  fs.mkdirSync(path.dirname(path.join(output, file)), { recursive: true });
  fs.writeFileSync(path.join(output, file), data);
};
const decode = (dataUrl) => Buffer.from(dataUrl.split(",")[1], "base64");

const mark = (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><circle cx="200" cy="200" r="184" fill="none" stroke="${color}" stroke-width="20"/><path d="M200 92C262 138 262 222 200 268C138 222 138 138 200 92Z" fill="${color}"/><path d="M112 190C170 196 200 240 200 308C136 304 104 258 112 190ZM288 190C230 196 200 240 200 308C264 304 296 258 288 190Z" fill="${color}" opacity=".62"/></svg>\n`;
const original = "Original artwork by FrameLab";
const media = [
  ...Object.keys(artwork).map((name) => ({ name, file: `templates/media/${name}.jpg`, credit: original })),
  { name: "logo-dark", file: "templates/media/logo-dark.svg", credit: original },
  { name: "logo-light", file: "templates/media/logo-light.svg", credit: original },
  { name: "botanical", file: "images/botanical.jpg", credit: "Botanical plant photograph from Unsplash (photo-1501004318641-b39e6451bec6)" },
  { name: "garden", file: "images/garden.jpg", credit: "Gardening tools photograph from Unsplash (photo-1416879595882-3373a0480b5b)" },
];
try {
  const page = await browser.openPage();
  const open = async () => {
    await page.goto(`${origin}scripts/templates/studio.html`);
    await page.until("!!window.buildTemplates", "template studio", 600);
  };
  await open();
  // Artwork keeps its bytes between runs, because its hash is part of every saved layout.
  for (const [name, svg] of Object.entries(artwork)) {
    const file = path.join(output, `media/${name}.jpg`);
    if (!fs.existsSync(file) || process.argv.includes("--artwork"))
      save(`media/${name}.jpg`, decode(await page.evaluate(`rasterize(${JSON.stringify(svg)}, 0.84)`)));
  }
  save("media/logo-dark.svg", mark("#26302b"));
  save("media/logo-light.svg", mark("#ffffff"));
  await open();
  const entries = await page.evaluate(`buildTemplates(${JSON.stringify(media)})`);
  const templates = entries.map(({ json, preview, large, problems, background, credits, ...entry }) => {
    for (const problem of problems) console.log(`${entry.id}: ${problem}`);
    const meta = { ...(background ? { background: { color: background } } : {}), ...(credits.length ? { credits } : {}) };
    save(`layouts/${entry.id}.json`, `${JSON.stringify({ json, meta }, null, 1)}\n`);
    save(`previews/${entry.id}.webp`, decode(preview));
    if (large) save(`large/${entry.id}.webp`, decode(large));
    return { ...entry, preview: `templates/previews/${entry.id}.webp`, data: `templates/layouts/${entry.id}.json` };
  });
  for (const [id] of looks) save(`same/${id}.webp`, decode(await page.evaluate(`sameCv("${id}")`)));
  // Designs with no matching letter are not in the library, but the website shows them too.
  const others = cvDesigns.filter(({ info }) => !info.pair);
  for (const { id } of others) {
    const { preview, large } = await page.evaluate(`cvPictures("${id}")`);
    save(`previews/${id}.webp`, decode(preview));
    save(`large/${id}.webp`, decode(large));
  }
  save("catalog.json", `${JSON.stringify({ version: 1, templates }, null, 1)}\n`);
  console.log(`${templates.length} templates and ${others.length} more CV pictures drawn, ${entries.filter(({ problems }) => problems.length).length} need attention.`);
  if (entries.some(({ problems }) => problems.length) || browser.errors.length) process.exitCode = 1;
  if (browser.errors.length) console.error(browser.errors);
} finally {
  await browser.close();
  await server.close();
}
