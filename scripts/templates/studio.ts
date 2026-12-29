// Runs inside the browser started by build-templates.mjs. It draws every template
// with the editor's own code, then renders the preview from the saved result.
import { FabricImage, Textbox } from "fabric";
import { addAsset, assetUrl } from "../../src/assets.ts";
import { a4, cvDesign } from "../../src/cvDesigns.ts";
import { layoutCv } from "../../src/cvLayout.ts";
import { sampleCv, samplePhoto } from "../../src/cvSamples.ts";
import { loadFonts } from "../../src/fonts.ts";
import { serialize, thumbnail, withSurface } from "../../src/render.ts";
import { refreshIds } from "../../src/schema.ts";
import { cards } from "./cards.ts";
import { Studio } from "./dsl.ts";
import type { Definition, Media } from "./dsl.ts";
import { checkCvs, drawCv } from "./cvCheck.ts";
import { cvs } from "./cvs.ts";
import { letters } from "./letters.ts";
import { invitations } from "./invitations.ts";
import { posters } from "./posters.ts";
import { posts } from "./posts.ts";
import { slides } from "./slides.ts";
import { stories } from "./stories.ts";

// CVs come first: they are what FrameLab is for.
const catalog: [string, Definition[]][] = [
  ["CVs", cvs], ["Cover letters", letters], ["Posts", posts], ["Stories", stories], ["Posters", posters],
  ["Invitations", invitations], ["Business cards", cards], ["Slides", slides],
];
type MediaFile = { name: string; file: string; credit: string };

/** Pictures for the website are `LARGE` pixels wide, so people can read the words. */
const LARGE = 900;
const large = (page: { json: string; width: number; height: number }) =>
  withSurface(page, (canvas) => canvas.toDataURL({ format: "webp", quality: 0.84, multiplier: LARGE / page.width }));
/** The Classic template's CV in another template, for the website's home page. */
async function sameCv(id: string) {
  const cv = sampleCv("cv-classic"), pages = await layoutCv({ ...cv, look: { ...cv.look, template: id } }, a4, {});
  if (pages.length > 1) throw new Error(`The home page's CV needs more than one page in ${id}`);
  return large({ ...a4, json: JSON.stringify({ background: "#ffffff", objects: pages[0].objects.map((object) => object.toObject()) }) });
}

/** Pictures of the first page of a design that is only drawn on CV pages, for the website: a preview and a large one. */
async function cvPictures(id: string) {
  const design = cvDesign(id), name = samplePhoto(id), photo = new Image();
  if (design.id !== id) throw new Error(`No CV design called ${id}`);
  if (name) { photo.src = assetUrl(await addAsset(`/templates/media/${name}.jpg`)); await photo.decode(); }
  await loadFonts([design.theme.heading, design.theme.body]);
  const [first] = await layoutCv(sampleCv(id), design.size, { photo: name ? photo : undefined });
  const page = { ...design.size, json: JSON.stringify({ background: design.theme.background, objects: first.objects.map((object) => object.toObject()) }) };
  return { preview: await withSurface(page, thumbnail), large: await large(page) };
}

async function rasterize(svg: string, quality: number) {
  const image = new Image();
  image.src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext("2d")!.drawImage(image, 0, 0);
  return canvas.toDataURL("image/jpeg", quality);
}

function inspect(studio: Studio) {
  const problems: string[] = [];
  const texts = studio.canvas.getObjects().filter((object) => object instanceof Textbox);
  const box = (object: Textbox) => { object.setCoords(); return object.getBoundingRect(); };
  for (const text of texts) {
    const { left, top, width, height } = box(text);
    if (left < 0 || top < 0 || left + width > studio.width || top + height > studio.height)
      problems.push(`text leaves the page: "${text.text}" bottom ${Math.round(top + height)} of ${studio.height}, right ${Math.round(left + width)} of ${studio.width}`);
  }
  texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => {
    const p = box(a), q = box(b);
    const x = Math.min(p.left + p.width, q.left + q.width) - Math.max(p.left, q.left);
    const y = Math.min(p.top + p.height, q.top + q.height) - Math.max(p.top, q.top);
    if (x > 4 && y > 8) problems.push(`"${a.text}" overlaps "${b.text}" by ${Math.round(x)} × ${Math.round(y)}`);
  }));
  return problems;
}

async function build(files: MediaFile[]) {
  const library: Record<string, Media> = {};
  for (const { name, file, credit } of files) {
    const id = await addAsset(`/${file}`);
    const { _element } = (await FabricImage.fromURL(assetUrl(id))) as unknown as { _element: HTMLImageElement };
    library[name] = { id, element: _element, src: assetUrl(id), credit, file };
  }
  const entries = [];
  for (const [category, definitions] of catalog) for (const definition of definitions) {
    const { width, height } = definition.size!;
    await loadFonts([definition.theme.heading, definition.theme.body, "DM Serif Display"]);
    const studio = new Studio(width, height, definition.theme, library);
    const problems: string[] = [];
    try {
      await definition.draw(studio);
      problems.push(...inspect(studio));
    } catch (error) { problems.push(String(error)); }
    let next = 0;
    const { json } = refreshIds(serialize(studio.canvas), () => `${definition.id}-${++next}`);
    const media = [...studio.media.values()].map(({ id, file, credit }) => ({ id, file, credit }));
    const preview = await withSurface({ json, width, height }, thumbnail);
    entries.push({
      id: definition.id, name: definition.name, category, tags: definition.tags, width, height,
      ...(definition.cv ? { cv: definition.cv } : {}),
      type: category === "Slides" ? "slide" : "artboard", json, preview, media, problems,
      ...(category === "CVs" || category === "Cover letters" ? { large: await large({ json, width, height }) } : {}),
      background: studio.background, credits: [...new Set(media.map(({ credit }) => credit))],
    });
    void studio.canvas.dispose();
  }
  return entries;
}
Object.assign(window, { rasterize, buildTemplates: build, sameCv, cvPictures, checkCvs, drawCv });
