// Checks for a project's tags and links: what is kept, what every other form of the CV shows, and that
// JSON Resume, Word, plain text, and share links bring them back.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { newCv, parseCv, readCv, sampleLeft, shownSections, splitTags, TAG_LENGTH, TAG_LIMIT, writeCv } from "../src/cv.ts";
import { cvDesign } from "../src/cvDesigns.ts";
import { cvText, jsonResume } from "../src/cvExport.ts";
import { cvFromJsonResume, cvFromLines, linesOfText } from "../src/cvImport.ts";
import { sampleCv } from "../src/cvSamples.ts";
import { cvWebPage } from "../src/cvWeb.ts";
import { writeDocx } from "../src/docx.ts";
import { readDocx } from "../src/docxRead.ts";
import { packCv, unpackCv } from "../src/share.ts";

const colors = { primary: "#1f3d33", accent: "#b4532a", text: "#26302b", line: "#d5dad7" }, a4 = { width: 794, height: 1123 };
const themeOf = (cv) => cvDesign(cv.look.template).theme;
const projects = (cv) => cv.sections.find(({ kind }) => kind === "projects").entries;
/** What an entry says, without the ids that change when a file is read. */
const bare = (entries) => entries.map(({ id: _id, ...entry }) => entry);
const one = (entry, more = {}) => parseCv({ ...newCv(), sections: [{ id: "p", kind: "projects", entries: [{ id: "e", ...entry }] }], ...more });
const full = { title: "Bus Buddy", place: "Android app", to: "2025", text: { list: "bullet", lines: [[{ text: "Shows live arrivals" }]] }, tags: ["Kotlin", "Node.js", "C++"], links: [{ address: "code.example/priya/bus-buddy" }, { address: "demo.example/try", label: "Demo" }] };
const arabic = { title: "دليل الحافلات", place: "تطبيق", to: "2025", text: { lines: [[{ text: "يعرض مواعيد الوصول" }]] }, tags: ["كوتلن", "Firebase"], links: [{ address: "code.example/bus", label: "الشيفرة" }] };

test("a project keeps a few tags and two links, checked like the person's own, and other entries keep neither", () => {
  const cv = one({ title: "A", tags: ["React, Node", "", "  ", "React", "x".repeat(60), ...Array.from({ length: 20 }, (_, index) => `t${index}`)],
    links: [{ address: "javascript:alert(1)" }, "x", { address: "ok.example", label: "" }, { address: "b.example", label: "Two\nlines" }, { address: "c.example" }] });
  const [entry] = projects(cv);
  assert.deepEqual(entry.links, [{ address: "ok.example" }, { address: "b.example", label: "Two lines" }]);
  assert.equal(entry.tags.length, TAG_LIMIT);
  assert.deepEqual(entry.tags.slice(0, 2), ["React", "Node"], "a comma parts two tags, and each is written once");
  assert.equal(entry.tags[2], "x".repeat(TAG_LENGTH));
  assert.deepEqual(readCv(writeCv(cv)), cv);
  const job = parseCv({ ...newCv(), sections: [{ id: "e", kind: "experience", entries: [{ id: "j", title: "Job", tags: ["a"], links: [{ address: "a.example" }] }] }] });
  assert.deepEqual(job.sections[0].entries[0], { id: "j", title: "Job" });
  assert.deepEqual(splitTags("React،  SQL , ,Go,"), ["React", "SQL", "Go"]);
  assert.equal(shownSections(one({ title: "", tags: ["Go"] }))[0].entries.length, 1, "tags alone are worth showing");
  assert.equal("tags" in projects(one({ title: "A", tags: [], links: [] }))[0], false);
});

test("a sample's project links are found when they are still there", () => {
  const sample = sampleCv("cv-tech"), found = sampleLeft(sample, sample).map(({ text }) => text);
  assert.ok(found.includes("vale.example/tidepool"), found.join());
  assert.deepEqual(projects(sample).map(({ tags, links }) => [tags.length > 0, links.length]), [[true, 1]]);
  assert.deepEqual(projects(sampleCv("cv-first-job")).map(({ tags, links }) => [tags.length > 0, links.length]), [[true, 1], [true, 1]]);
});

test("plain text, Word, and the web page show a project's tags and open its links", async () => {
  for (const [entry, language, comma] of [[full, undefined, ", "], [arabic, "ar", "، "]]) {
    const cv = one(entry, language ? { language } : {}), tags = entry.tags.join(comma), text = cvText(cv);
    for (const part of [tags, ...entry.links.map(({ address, label }) => (label ? `${label}: ${address}` : address))]) assert.ok(text.includes(`\n${part}\n`), `${part} in ${text}`);

    const lines = await readDocx(writeDocx(cv, a4, colors, { cv: true })), spans = lines.flatMap((line) => line.spans);
    assert.ok(lines.some((line) => line.spans.map((span) => span.text).join("") === tags), "Word has the tags");
    for (const { address, label } of entry.links) assert.equal(new URL(spans.find((span) => span.text === (label || address)).link).href, new URL(`https://${address}`).href);

    const html = cvWebPage(cv, themeOf(cv));
    assert.ok(html.includes(`<p class="tags">${tags}</p>`), "the page has the tags");
    for (const { address, label } of entry.links) assert.match(html, new RegExp(`<li><bdi dir="ltr"><a href="https://${address}">${label || address}</a></bdi></li>`));
  }
});

test("JSON Resume uses url and keywords, and brings tags, both links, and labels back", () => {
  for (const [entry, language] of [[full, undefined], [arabic, "ar"]]) {
    const cv = one(entry, language ? { language } : {}), resume = JSON.parse(JSON.stringify(jsonResume(cv))), [project] = resume.projects;
    assert.equal(project.url, `https://${entry.links[0].address}`);
    assert.deepEqual(project.keywords, entry.tags);
    assert.deepEqual(bare(projects(cvFromJsonResume(resume))), bare(projects(cv)), language);
  }
  const plain = JSON.parse(JSON.stringify(jsonResume(one({ title: "A", links: [{ address: "a.example" }] }))));
  assert.equal("x-links" in plain.projects[0], false, "one bare address needs only url");
  // From another tool: keywords are tags, not points, and a project with no dates or words stays one.
  const other = cvFromJsonResume({ basics: {}, projects: [{ name: "Site", url: "https://www.site.example/", keywords: ["HTML", "CSS"] }] });
  assert.deepEqual(bare(projects(other)), [{ title: "Site", links: [{ address: "site.example" }], tags: ["HTML", "CSS"] }]);
});

test("its own plain text and Word files give the tags and links back", async () => {
  for (const [entry, language] of [[full, undefined], [{ ...full, place: undefined }, undefined], [arabic, "ar"]]) {
    const cv = one(entry, language ? { language } : {});
    for (const lines of [linesOfText(cvText(cv)), await readDocx(writeDocx(cv, a4, colors, { cv: true }))]) {
      const [back] = projects(cvFromLines(lines).cv);
      assert.deepEqual([back.tags, back.links?.map(({ label }) => label)], [entry.tags, entry.links.map(({ label }) => label)]);
      assert.equal(cvText(cvFromLines(lines).cv), cvText(cv));
    }
  }
  // Projects with nothing but tools and links stay apart.
  const { text: _text, ...short } = full, two = parseCv({ ...newCv(), sections: [{ id: "p", kind: "projects", entries: [{ id: "a", ...short }, { id: "b", ...short, title: "Pantry", to: "2024" }] }] });
  assert.equal(cvText(cvFromLines(linesOfText(cvText(two))).cv), cvText(two));
  // Words with commas that no link follows stay words.
  const [kept] = projects(cvFromLines(linesOfText("Sam Lee\n\nPROJECTS\nGarden, 2024\nAcme, London\nPlanted it.\n")).cv);
  assert.equal(kept.tags, undefined);
});

test("a share link carries tags and links, and links made before them still open", async () => {
  const cv = one(full), { cv: back } = await unpackCv(await packCv(cv, "a4"));
  assert.deepEqual(projects(back), projects(cv));
  const old = JSON.parse(fs.readFileSync("fixtures/v1/share-links.json", "utf8"));
  for (const [id, { hash, entries }] of Object.entries(old)) {
    const opened = projects((await unpackCv(hash)).cv);
    assert.deepEqual(opened.map(({ title }) => title), entries, id);
    assert.ok(opened.every(({ tags, links }) => !tags && !links), id);
  }
});
