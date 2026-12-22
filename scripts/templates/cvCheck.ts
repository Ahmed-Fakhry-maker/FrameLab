// Draws every CV design with short, normal, long, and awkward CVs, and looks for lost words, text over
// other text, and text off the page. scripts/check-cv-layouts.mjs runs it in a browser.
import { StaticCanvas, Textbox } from "fabric";
import type { FabricObject } from "fabric";
import { addAsset, assetUrl } from "../../src/assets.ts";
import { bodyText, contacts, entryDates, entryTitle, newCv, parseCv, sectionTitle, shownSections } from "../../src/cv.ts";
import type { Cv, CvLook, Entry } from "../../src/cv.ts";
import { a4, cvDesigns, letter, showsPhoto } from "../../src/cvDesigns.ts";
import { fitCv, layoutCv } from "../../src/cvLayout.ts";
import type { CvPage } from "../../src/cvLayout.ts";
import { sampleCv, sampleIds, samplePhoto } from "../../src/cvSamples.ts";
import { serialize, withSurface } from "../../src/render.ts";
import { refreshIds } from "../../src/schema.ts";

const line = (text: string) => [{ text }];
const many = (count: number, make: (index: number) => string) => Array.from({ length: count }, (_, index) => line(make(index)));
const nothing = (): Cv => ({ ...newCv(), sections: [] });
/** Enough work for three pages, and every kind of section. */
function longCv(): Cv {
  const cv = sampleCv("cv-academic"), jobs = sampleCv("cv-classic").sections.find(({ kind }) => kind === "experience")!.entries!;
  const experience = cv.sections.find(({ kind }) => kind === "experience")!;
  experience.entries = Array.from({ length: 5 }, (_, round) => [...experience.entries!, ...jobs].map((entry): Entry => ({ ...entry, id: `${entry.id}-${round}`, title: `${entry.title} ${round + 1}` }))).flat();
  cv.sections.push(
    { id: "papers", kind: "publications", text: { list: "number", lines: many(24, (index) => `Vale, A. and Ito, K. (${2024 - index}). Paper number ${index + 1} on how coastal towns plan for high water, and what they wish they had known. Journal of Quiet Places.`) } },
    { id: "certs", kind: "certificates", entries: [{ id: "c1", title: "First aid", to: "2024-03" }, { id: "c2", title: "Food safety", place: "City College", from: "2020-01", to: "2020-09" }] },
    { id: "essay", kind: "custom", title: "Statement", text: { lines: many(4, (index) => `Paragraph ${index + 1}. ${"I like plain words, careful plans, and rooms where people can say what is wrong. ".repeat(9)}`) } });
  return parseCv(cv);
}
/** Things people really type that are hard to lay out. */
function awkwardCv(): Cv {
  return parseCv({
    ...nothing(),
    person: {
      name: "Wolfeschlegelsteinhausenbergerdorff-Featherstonehaugh Maximiliana Alexandrina", headline: "Head of cross-border regulatory transformation programmes, partnerships, and very long job titles",
      email: "maximiliana.alexandrina.wolfeschlegelsteinhausen@department-of-long-addresses.example", phone: "+44 (0)20 5550 0100 ext. 4471", city: "Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch",
      links: [{ address: "https://www.portfolio-of-careful-work.example/people/maximiliana/projects?sort=newest&view=all" }, { address: "code.example/max", label: "Code" }, { address: "social.example/in/max" }],
    },
    sections: [
      { id: "p", kind: "profile", title: "A section title that is much longer than anyone would sensibly choose", text: { lines: [[{ text: "I write " }, { text: "bold", b: true }, { text: " plans, " }, { text: "slanted", i: true }, { text: " notes, and " }, { text: "a site", link: "https://notes.example" }, { text: ". Seehttps://www.an-address-without-any-spaces.example/that/goes/on/and/on/and/on/until/it/is/wider/than/the/page/itself.html for more." }]] } },
      { id: "e", kind: "experience", entries: [
        { id: "e1", title: "Senior Principal Associate Director of Something Exceptionally Specific", place: "The Incorporated Company of Extremely Long Organization Names and Partners", from: "2021-09", to: "present", text: { list: "bullet", lines: [line("Short"), line("One very long point. ".repeat(40)), line("Last")] } },
        { id: "e2", title: "No dates" }, { id: "e3", title: "", when: "Every other summer between 2009 and 2014, except 2011" }, { id: "e4", title: "", text: { lines: [line("Only words, with no title and no dates.")] } },
        { id: "e5", title: "Only a place follows", place: "Here", level: "part time" }] },
      { id: "s", kind: "skills", entries: [{ id: "s1", title: "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft", level: "expert" }, { id: "s2", title: "Tea" }] },
      { id: "x", kind: "custom", title: "Notes", text: { list: "number", lines: many(12, (index) => `Note ${index + 1}`) } },
      { id: "h", kind: "awards", text: { lines: [line("Hidden words")] }, hidden: true },
    ],
  });
}
const letters = (text: string) => [...text.toLowerCase().replace(/[\s·|:,–]/g, "")].sort().join("");
function expected(cv: Cv) {
  const { person } = cv, text = [person.name, person.headline, ...contacts(person).map((way) => way.text)];
  for (const section of shownSections(cv)) {
    text.push(sectionTitle(section), bodyText(section.text));
    for (const entry of section.entries ?? []) text.push(entryTitle(entry), entry.level ?? "", entryDates(entry), bodyText(entry.text));
  }
  return text.join("");
}
const nameOf = (object: FabricObject) => (object as FabricObject & { layerName?: string }).layerName;
/** What is wrong with a drawn CV. */
function problemsOf(cv: Cv, pages: CvPage[], paper: { width: number; height: number }) {
  const problems: string[] = [], texts = pages.map(({ objects }) => objects.filter((object) => object instanceof Textbox));
  const words = texts.flat().filter((text) => nameOf(text) !== "Page note");
  const own = words.map(({ text }) => text).join(""), titled = words.some(({ text, layerName }: Textbox & { layerName?: string }) => layerName === "Section title" && text.toLowerCase() === "contact") ? "contact" : "";
  if (letters(own) !== letters(expected(cv) + titled)) problems.push(`words differ: ${letters(own).length} letters drawn, ${letters(expected(cv) + titled).length} expected`);
  // A word divided over two lines must not show a gap when both parts end up on one.
  const source = [expected(cv), ...cv.person.links.map(({ address }) => address)].join(" ").toLowerCase();
  for (const text of words) for (const row of (text as unknown as { _textLines: string[][] })._textLines) {
    const parts = row.join("").toLowerCase().split(/\s+/).filter(Boolean);
    parts.slice(1).forEach((part, at) => { if (source.includes(parts[at] + part) && !source.includes(`${parts[at]} ${part}`)) problems.push(`"${parts[at]} ${part}" has a gap in it`); });
  }
  texts.forEach((page, index) => {
    const boxes = page.map((text) => { text.setCoords(); return { text, ...text.getBoundingRect() }; });
    for (const { text, left, top, width, height } of boxes)
      if (left < -0.5 || top < 0 || left + width > paper.width + 0.5 || top + height > paper.height) problems.push(`page ${index + 1}: "${text.text.slice(0, 30)}" leaves the paper`);
    boxes.forEach((a, at) => boxes.slice(at + 1).forEach((b) => {
      const x = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left), y = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
      if (x > 1 && y > 2) problems.push(`page ${index + 1}: "${a.text.text.slice(0, 30)}" is over "${b.text.text.slice(0, 30)}" by ${Math.round(y)}`);
    }));
    if (!page.some((text) => nameOf(text) !== "Page note") && expected(cv)) problems.push(`page ${index + 1} is empty`);
    // Every title needs some of its words under it or beside it.
    const stranded = boxes.some((title) => nameOf(title.text) === "Section title" && !boxes.some(({ text, top, height, left, width }) => ["Details", "Job title", "Dates"].includes(nameOf(text) ?? "") && top + height > title.top + 2 && left + width > title.left && left < title.left + 400));
    if (stranded) problems.push(`page ${index + 1} ends with a title`);
  });
  return problems;
}
export async function checkCvs(saved: Record<string, string>) {
  const photo = new Image(), problems: string[] = [], counts: Record<string, number[]> = {}, started = performance.now();
  const photos: Record<string, HTMLImageElement> = {};
  for (const name of new Set(sampleIds.map(samplePhoto).filter((name) => name !== undefined))) {
    photos[name] = new Image();
    photos[name].src = assetUrl(await addAsset(`/templates/media/${name}.jpg`));
    await photos[name].decode();
  }
  photo.src = photos["portrait-sage"].src;
  await photo.decode();
  const long = longCv(), awkward = awkwardCv(), short = parseCv({ ...nothing(), person: { ...nothing().person, name: "Jo Li" }, sections: [{ id: "p", kind: "profile", text: { lines: [line("Hello.")] } }] });
  for (const design of cvDesigns) {
    const own = sampleIds.includes(design.id) ? sampleCv(design.id) : sampleCv("cv-portrait");
    // The library's file must be what this code draws now.
    if (saved[design.id]) {
      const name = samplePhoto(design.id), [page] = await layoutCv(own, design.size, { photo: name ? photos[name] : undefined, layerLinks: true });
      const canvas = new StaticCanvas(undefined, { ...design.size, enableRetinaScaling: false, renderOnAddRemove: false, backgroundColor: design.theme.background });
      canvas.add(...page.objects);
      let next = 0;
      const { json } = refreshIds(serialize(canvas), () => `${design.id}-${++next}`);
      if (json !== saved[design.id]) {
        const now = JSON.parse(json).objects, then = JSON.parse(saved[design.id]).objects, at = now.findIndex((layer: object, index: number) => JSON.stringify(layer) !== JSON.stringify(then[index]));
        const keys = at < 0 ? [] : Object.keys({ ...now[at], ...then[at] }).filter((key) => JSON.stringify(now[at][key]) !== JSON.stringify(then[at]?.[key]));
        problems.push(`${design.id}: differs from the library file (${now.length} layers, ${then.length} saved) at ${at}: ${keys.map((key) => `${key} ${JSON.stringify(now[at][key])?.slice(0, 60)} not ${JSON.stringify(then[at]?.[key])?.slice(0, 60)}`).join("; ")}`);
      }
      void canvas.dispose();
    }
    const cases: [string, Cv, Partial<CvLook>, { width: number; height: number }][] = [
      ["empty", nothing(), {}, a4], ["short", short, {}, a4], ["normal", own, {}, design.size], ["other paper", own, {}, design.size === a4 ? letter : a4], ["long", long, {}, a4], ["awkward", awkward, {}, a4],
      ["large", long, { size: 1.25, spacing: 1.5, margin: "wide" }, letter], ["small", long, { size: 0.8, spacing: 0.6, margin: "narrow" }, a4], ["awkward and large", awkward, { size: 1.25, margin: "wide" }, letter],
    ];
    for (const [name, words, look, paper] of cases) {
      const cv = { ...words, look: { ...words.look, ...look, template: design.id } };
      for (const picture of showsPhoto(design) ? [photo, undefined] : [undefined]) {
        const pages = await layoutCv(cv, paper, { photo: picture });
        problems.push(...problemsOf(cv, pages, paper).slice(0, 4).map((problem) => `${design.id}, ${name}${picture ? ", photo" : ""}: ${problem}`));
        if (!picture) (counts[design.id] ??= []).push(pages.length);
      }
    }
    if (counts[design.id][4] < 3) problems.push(`${design.id}: the long CV has only ${counts[design.id][4]} pages`);
  }
  // Fitting on one page keeps text readable, and says so when it cannot be done.
  const busy = sampleCv("cv-classic"), jobs = busy.sections.find(({ kind }) => kind === "experience")!;
  jobs.entries!.push(...jobs.entries!.slice(0, 2).map((entry) => ({ ...entry, id: `${entry.id}-again` })));
  if ((await layoutCv(busy, a4)).length !== 2) problems.push("the busy CV should need two pages");
  const fitted = await fitCv(busy, a4);
  if (!fitted || fitted.size * 14 < 12) problems.push(`fit to one page gave ${JSON.stringify(fitted)}`);
  else if ((await layoutCv({ ...busy, look: fitted }, a4)).length !== 1) problems.push("a fitted CV needs more than one page");
  if (await fitCv(long, a4)) problems.push("a three-page CV cannot fit on one readable page");
  return { problems, counts, fitted, seconds: Math.round((performance.now() - started) / 100) / 10 };
}
/** Pictures of one design, for looking at. */
export async function drawCv(id: string, which: "normal" | "long" | "awkward", scale = 0.5) {
  const own = sampleIds.includes(id) ? sampleCv(id) : sampleCv("cv-portrait"), cv = { long: longCv, awkward: awkwardCv, normal: () => own }[which](), photo = new Image();
  photo.src = "/templates/media/portrait-sage.jpg";
  await photo.decode();
  const pages = await layoutCv({ ...cv, look: { ...cv.look, template: id } }, a4, { photo });
  return Promise.all(pages.map(({ objects }) => withSurface({ ...a4, json: JSON.stringify({ background: "#ffffff", objects: objects.map((object) => object.toObject()) }) }, (canvas) => canvas.toDataURL({ format: "png", multiplier: scale }))));
}
