// Checks for what a CV says: reading and repairing saved CVs, sample words, and the plain layout.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { replaceFonts } from "../src/brand.ts";
import { contacts, entryDates, newCv, parseCv, readCv, sampleLeft, sectionKinds, sectionTitle, sectionTitles, shownSections, writeCv } from "../src/cv.ts";
import { isStandardHeading } from "../src/cvInfo.ts";
import { plainCv } from "../src/cvPlain.ts";
import { sampleCv, sampleIds, samplePhoto } from "../src/cvSamples.ts";
import { parseDoc, textOf } from "../src/doc.ts";
import { record, startHistory, step } from "../src/history.ts";
import { assetsIn, isArtboard, isFlat, parseBundle, parseProject } from "../src/schema.ts";

const asset = `asset:${"a".repeat(64)}`;
const page = (cv, values = {}) => ({ id: "cv", name: "My CV", type: "cv", width: 794, height: 1123, json: writeCv(cv), ...values });
const project = (pages) => ({ version: 2, name: "Job search", activeId: pages[0].id, pages });
const line = (text) => [{ text }];

test("a saved CV reopens exactly, with everything a CV can hold", () => {
  const cv = {
    person: { name: "Amina Vale", headline: "Engineer", email: "a@vale.example", phone: "+44 20 5550", city: "Cardiff", links: [{ address: "vale.example", label: "Portfolio" }], photo: { src: asset, width: 1200, height: 1400 } },
    sections: [
      { id: "p", kind: "profile", title: "Summary", text: { lines: [[{ text: "I build " }, { text: "quiet", b: true }, { text: " systems", link: "https://vale.example" }]] } },
      { id: "e", kind: "experience", entries: [
        { id: "e1", title: "Engineer", place: "Harbourline", from: "2021-03", to: "present", text: { list: "bullet", lines: [line("One"), line("Two")] } },
        { id: "e2", title: "Intern", when: "Summer 2020", hidden: true }] },
      { id: "l", kind: "languages", entries: [{ id: "l1", title: "Welsh", level: "fluent" }] },
      { id: "c", kind: "custom", title: "Talks", hidden: true, text: { list: "number", lines: [line("Logs, 2022")] } },
    ],
    look: { template: "cv-tech", colors: { primary: "#112233" }, fonts: { body: "Inter" }, size: 1.1, spacing: 0.9, margin: "narrow" },
    sample: "cv-tech",
  };
  assert.deepEqual(readCv(writeCv(cv)), cv);
  const saved = parseProject(project([page(cv)]));
  assert.equal(saved.pages[0].type, "cv");
  assert.equal(saved.pages[0].json, writeCv(cv), "a clean CV is not rewritten");
  assert.deepEqual(parseProject(JSON.parse(JSON.stringify(saved))), saved);
  assert.deepEqual(assetsIn(saved.pages[0].json), ["a".repeat(64)], "its photo travels with it");
  const id = "a".repeat(64), bundle = parseBundle({ ...saved, assets: { [id]: "data:image/jpeg;base64,AAAA" } });
  assert.deepEqual(bundle.project, saved);
  assert.ok(isFlat(saved.pages[0]) && !isArtboard(saved.pages[0]), "it is neither an artboard nor a slide");
});

test("mistakes in a file are put right, and anything else is refused", () => {
  const cv = parseCv({
    person: { name: "Two\nlines", phone: 5, links: [{ address: "javascript:alert(1)" }, { address: "ok.example" }, "x"], photo: { src: "https://x.example/a.png", width: 1, height: 1 } },
    sections: [
      { id: "same", kind: "hobbies", title: "Hobbies", entries: [{ id: "same", title: "Chess", from: "2021-13", to: "soon", text: { list: "stars", lines: [[{ text: "a\nb", link: "data:x" }]] } }] },
      { id: "same", kind: "skills", hidden: "yes" },
    ],
    look: { template: "", colors: { primary: "red", accent: "#ABCDEF", other: "#000000" }, fonts: { body: " " }, size: 9, spacing: -1, margin: "huge" },
  });
  assert.deepEqual(cv.person, { name: "Two lines", headline: "", email: "", phone: "", city: "", links: [{ address: "ok.example" }] });
  const [hobbies, skills] = cv.sections, [chess] = hobbies.entries;
  assert.equal(new Set([hobbies.id, skills.id, chess.id]).size, 3, "every part has its own ID");
  assert.deepEqual([hobbies.kind, hobbies.title, skills.hidden], ["custom", "Hobbies", undefined]);
  assert.deepEqual([chess.from, chess.to, chess.text], [undefined, undefined, { lines: [[{ text: "a b" }]] }]);
  assert.deepEqual(cv.look, { template: "cv-classic", colors: { accent: "#abcdef" }, size: 1.25, spacing: 0.6, margin: "normal" });
  assert.deepEqual(readCv(writeCv(cv)), cv, "and then it stays the same");
  for (const broken of [null, {}, [], { sections: {} }, { sections: ["x"] }, { sections: Array(41).fill({ kind: "skills" }) }, { sections: [{ kind: "skills", entries: [1] }] }, { objects: [] }])
    assert.throws(() => parseCv(broken), /Invalid CV/);
  assert.throws(() => parseProject(project([{ ...page(newCv()), json: "{" }])));
  assert.ok(readCv(null).sections.length, "a page without contents starts empty");
});

test("dates read the way people write them", () => {
  const read = (from, to, when) => entryDates({ from, to, when });
  assert.deepEqual([read("2021", "present"), read("2021-03", "2022-11"), read(undefined, "2021"), read("2020", "2020"), read("2019"), read(), read("2020", "2021", "Summer 2025")],
    ["2021 – Present", "Mar 2021 – Nov 2022", "2021", "2020", "2019", "", "Summer 2025"]);
});

test("contact details keep their order and open the right thing", () => {
  const person = { ...newCv().person, email: "a@b.example", phone: "+44 (0)20 5550", city: "Leeds", links: [{ address: "b.example", label: "Work" }] };
  assert.deepEqual(contacts(person), [{ text: "a@b.example", link: "a@b.example" }, { text: "+44 (0)20 5550", link: "+440205550" }, { text: "Work", link: "b.example" }, { text: "Leeds" }]);
  assert.deepEqual(contacts(newCv().person), []);
});

test("hidden and empty parts are left out, and nothing is lost", () => {
  const cv = parseCv({ sections: [
    { id: "a", kind: "profile" }, { id: "b", kind: "skills", text: { lines: [line(" ")] } },
    { id: "c", kind: "experience", entries: [{ id: "c1", title: "Seen" }, { id: "c2", title: "Hidden", hidden: true }, { id: "c3", title: "" }] },
    { id: "d", kind: "awards", hidden: true, text: { lines: [line("Prize")] } },
  ] });
  assert.deepEqual(shownSections(cv).map(({ id, entries }) => [id, entries.map((entry) => entry.id)]), [["c", ["c1"]]]);
  assert.equal(cv.sections[2].entries.length, 3);
});

test("every usual section title is one that tracking systems know", () => {
  for (const kind of sectionKinds) if (kind !== "custom") assert.ok(isStandardHeading(sectionTitles[kind]), kind);
});

test("every CV template has sample words that match its drawing", () => {
  const { templates } = JSON.parse(fs.readFileSync("public/templates/catalog.json", "utf8")), cvs = templates.filter(({ category }) => category === "CVs");
  assert.deepEqual([...sampleIds].sort(), cvs.map(({ id }) => id).sort());
  for (const { id, media, width, height } of cvs) {
    const cv = sampleCv(id);
    assert.deepEqual(parseCv(JSON.parse(writeCv(cv))), cv, `${id} is a valid CV`);
    assert.equal(parseProject(project([page(cv, { width, height })])).pages[0].json, writeCv(cv));
    assert.deepEqual([cv.sample, cv.look.template], [id, id]);
    assert.equal(!!samplePhoto(id), media.length > 0, `${id} photo`);
    const layers = JSON.parse(JSON.parse(fs.readFileSync(`public/templates/layouts/${id}.json`, "utf8")).json).objects;
    const drawn = layers.filter(({ type }) => type === "Textbox").map(({ text }) => text).join("\n").toLowerCase();
    const said = [cv.person.name, cv.person.headline, ...contacts(cv.person).map(({ text }) => text), ...cv.sections.flatMap((section) => [
      sectionTitle(section), ...(section.text?.lines ?? []).map(([{ text }]) => text),
      ...(section.entries ?? []).flatMap((entry) => [entry.title, entry.place, entry.level, entryDates(entry), ...(entry.text?.lines ?? []).map(([{ text }]) => text)]),
    ])].filter(Boolean);
    for (const text of said) assert.ok(drawn.includes(text.toLowerCase()), `${id} shows "${text}"`);
  }
  assert.throws(() => sampleCv("cv-none"));
  sampleCv("cv-classic").person.name = "Changed";
  assert.equal(sampleCv("cv-classic").person.name, "Maya Holloway", "each copy is separate");
});

test("sample words that are still there can be found", () => {
  const sample = sampleCv("cv-classic"), own = structuredClone(sample);
  assert.ok(sampleLeft(sample, sample).length > 10);
  Object.assign(own.person, { name: "Sam Lee", email: "sam@lee.example", phone: "020 1" });
  own.sections = own.sections.filter(({ kind }) => ["experience", "skills", "languages"].includes(kind));
  own.sections[0].entries = [{ ...own.sections[0].entries[0], title: "Planner", place: "Acme", text: { list: "bullet", lines: [line("Planned things"), own.sections[0].entries[0].text.lines[1]] } }];
  assert.deepEqual(sampleLeft(own, sample), [{ section: "experience", text: "Lead a team of 24 across two warehouses and one customer desk" }], "skills and languages may be true for anyone");
  own.sections[0].hidden = true;
  assert.deepEqual(sampleLeft(own, sample), [], "hidden parts are not sent");
  assert.deepEqual(sampleLeft(newCv(), sample), []);
});

test("changing the words undoes in one step and leaves other pages alone", () => {
  const before = page(sampleCv("cv-classic")), other = { ...page(newCv()), id: "other" }, cv = readCv(before.json);
  const after = { ...before, json: writeCv({ ...cv, person: { ...cv.person, name: "Sam Lee" } }) };
  const start = startHistory({ name: "P", pages: [before, other], activeId: "cv" });
  const changed = record(start, { name: "P", pages: [after, other], activeId: "cv" }, null, 0);
  assert.equal(changed.entries.length, 2);
  const undone = step(changed, -1, "cv");
  assert.equal(readCv(undone.snapshot.pages[0].json).person.name, "Maya Holloway");
  assert.equal(undone.snapshot.pages[1], other);
});

test("a font that is missing can be replaced", () => {
  const cv = newCv(), styled = page({ ...cv, look: { ...cv.look, fonts: { heading: "Gone", body: "Inter" } } });
  assert.deepEqual(readCv(replaceFonts([styled], { Gone: "Lora" })[0].json).look.fonts, { heading: "Lora", body: "Inter" });
  const plain = page(cv);
  assert.equal(replaceFonts([plain], { Gone: "Lora" })[0], plain);
});

test("the plain layout says everything once, in order", () => {
  for (const id of sampleIds) {
    const cv = sampleCv(id), { blocks } = parseDoc(plainCv(cv)), text = blocks.map(textOf);
    assert.equal(new Set(plainCv(cv).blocks.map((block) => block.id)).size, plainCv(cv).blocks.length, "IDs are unique");
    assert.equal(text[0], cv.person.name);
    const titles = blocks.filter(({ kind }) => kind === "h1").map(textOf);
    assert.deepEqual(titles, cv.sections.map(sectionTitle));
  }
  assert.ok(parseDoc(plainCv(newCv())).blocks.length, "an empty CV is an empty page");
});
