// Checks for a project's tags and links: what is kept when a CV is read, and that they come back the same
// from every kind of file, in English and Arabic.
import test from "node:test";
import assert from "node:assert/strict";
import { parseCv, parseTags, writeCv } from "../src/cv.ts";
import { cvText, jsonResume } from "../src/cvExport.ts";
import { cvFromJsonResume, cvFromLines, linesOfText } from "../src/cvImport.ts";
import { cvDesign } from "../src/cvDesigns.ts";
import { sampleCv } from "../src/cvSamples.ts";
import { cvWebPage } from "../src/cvWeb.ts";
import { writeDocx } from "../src/docx.ts";
import { readDocx } from "../src/docxRead.ts";

const colors = { primary: "#1f3d33", accent: "#b4532a", text: "#26302b", line: "#d5dad7" }, a4 = { width: 794, height: 1123 };
const projectsOf = (cv) => cv.sections.find(({ kind }) => kind === "projects").entries;
const extras = (cv) => projectsOf(cv).map(({ title, links, tags }) => ({ title, links, tags }));
/** A CV with one project, in English or in Arabic. */
function oneProject(language) {
  const arabic = language === "ar";
  return parseCv({
    ...sampleCv("cv-first-job"), ...(arabic ? { language } : {}),
    sections: [{
      id: "projects", kind: "projects", entries: [{
        id: "one", title: arabic ? "تطبيق الحافلات" : "Bus Buddy", place: arabic ? "تطبيق أندرويد" : "Android app", from: "2024", to: "2025",
        tags: arabic ? ["كوتلن", "أندرويد"] : ["Kotlin", "Android"],
        links: [{ address: "nair.example/bus-buddy", label: arabic ? "الشفرة" : "Code" }, { address: "bus.nair.example" }],
        text: { lines: [[{ text: arabic ? "يعرض مواعيد الحافلات لطلاب الجامعة" : "Shows live arrivals for a campus of 18,000 students" }]] },
      }],
    }],
  });
}

test("an entry keeps two links that open, and tags without repeats", () => {
  const cv = parseCv({
    ...sampleCv("cv-classic"),
    sections: [{ id: "p", kind: "projects", entries: [{
      id: "one", title: "App",
      links: [{ address: "javascript:alert(1)" }, { address: "not an address" }, { address: " github.com/you/app ", label: "Code" }, { address: "app.example" }, { address: "third.example" }],
      tags: [" Go ", "go", "", 4, "x".repeat(60), ...Array.from({ length: 20 }, (_, index) => `tag ${index}`)],
    }] }],
  });
  const [entry] = projectsOf({ sections: cv.sections.map((section) => ({ ...section, kind: "projects" })) });
  assert.deepEqual(entry.links, [{ address: "github.com/you/app", label: "Code" }, { address: "app.example" }]);
  assert.equal(entry.tags[0], "Go");
  assert.equal(entry.tags[1], "x".repeat(40), "a long tag is cut to 40 letters");
  assert.equal(entry.tags.length, 12, "twelve tags at most");
  assert.ok(!entry.tags.includes("go"), "the same tag is kept once");
  assert.deepEqual(parseTags("TypeScript, React ,, react, PostgreSQL"), ["TypeScript", "React", "PostgreSQL"]);
  assert.deepEqual(parseTags("بايثون، جانغو"), ["بايثون", "جانغو"], "an Arabic comma separates tags too");
  // Nothing is added to entries without them, and a saved CV reads back the same.
  const plain = parseCv(sampleCv("cv-classic"));
  assert.ok(plain.sections.flatMap(({ entries = [] }) => entries).every((item) => !("links" in item) && !("tags" in item)));
  const saved = oneProject();
  assert.deepEqual(parseCv(JSON.parse(writeCv(saved))), saved);
});

test("JSON Resume has the project's url and keywords, and they come back", () => {
  for (const language of ["en", "ar"]) {
    const cv = oneProject(language), resume = jsonResume(cv), [project] = resume.projects;
    assert.equal(project.url, "https://nair.example/bus-buddy");
    assert.deepEqual(project.keywords, cv.language === "ar" ? ["كوتلن", "أندرويد"] : ["Kotlin", "Android"]);
    assert.deepEqual(extras(cvFromJsonResume(JSON.parse(JSON.stringify(resume)))), extras(cv), language);
  }
  // A file from another tool: the url is the link, and keywords are tags rather than points.
  const [other] = projectsOf(cvFromJsonResume({ basics: { name: "Sam" }, projects: [{ name: "Atlas", url: "https://www.atlas.example/", keywords: ["Rust", "WebGPU"], highlights: ["Draws maps fast"] }] }));
  assert.deepEqual(other.links, [{ address: "atlas.example" }]);
  assert.deepEqual(other.tags, ["Rust", "WebGPU"]);
  assert.deepEqual(other.text.lines.map(([{ text }]) => text), ["Draws maps fast"]);
  // Other sections keep theirs under FrameLab's own names.
  const custom = parseCv({ ...sampleCv("cv-classic"), sections: [{ id: "c", kind: "custom", title: "Talks", entries: [{ id: "t", title: "Logs people can read", links: [{ address: "talks.example/logs", label: "Video" }], tags: ["Observability"] }] }] });
  const back = cvFromJsonResume(JSON.parse(JSON.stringify(jsonResume(custom)))).sections.find(({ kind }) => kind === "custom").entries[0];
  assert.deepEqual([back.links, back.tags], [[{ address: "talks.example/logs", label: "Video" }], ["Observability"]]);
});

test("plain text and Word say the tags and links, and they are read back", async () => {
  for (const language of ["en", "ar"]) {
    const cv = oneProject(language), text = cvText(cv);
    assert.match(text, language === "ar" ? /الشفرة: nair\.example\/bus-buddy/ : /Code: nair\.example\/bus-buddy/);
    assert.match(text, /bus\.nair\.example/);
    assert.deepEqual(extras(cvFromLines(linesOfText(text)).cv), extras(cv), `${language} from text`);
    const word = writeDocx(cv, a4, colors, { cv: true }), lines = await readDocx(word);
    const linked = lines.flatMap(({ spans }) => spans).filter(({ link }) => link?.includes("bus"));
    assert.deepEqual(linked.map(({ link }) => link), ["https://nair.example/bus-buddy", "https://bus.nair.example/"], `${language} Word links open`);
    assert.deepEqual(extras(cvFromLines(lines).cv), extras(cv), `${language} from Word`);
  }
});

test("the web page shows the tags and opens the links", () => {
  const cv = oneProject(), html = cvWebPage(cv, { ...cvDesign(cv.look.template).theme, ...cv.look.colors, ...cv.look.fonts }, {});
  assert.match(html, /<p class="tags">Kotlin · Android<\/p>/);
  assert.match(html, /href="https:\/\/nair\.example\/bus-buddy"[^>]*>Code</);
  assert.match(html, /href="https:\/\/bus\.nair\.example\/"[^>]*>bus\.nair\.example</);
});
