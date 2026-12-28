// Checks for a CV's other forms: file names, plain text, JSON Resume, and Word files, which are opened
// again and read part by part.
import test from "node:test";
import assert from "node:assert/strict";
import { bodyText, contacts, lineText, shownSections } from "../src/cv.ts";
import { cvText, fileInfo, fileName, jsonResume, letterText, pictureNames } from "../src/cvExport.ts";
import { sampleCv, sampleIds } from "../src/cvSamples.ts";
import { writeDocx } from "../src/docx.ts";
import { sampleLetter } from "../src/letterSamples.ts";

const cv = sampleCv("cv-classic"), letter = { ...sampleLetter("cv-classic"), date: "2027-01-14" }, a4 = { width: 794, height: 1123 }, us = { width: 816, height: 1056 };
const colors = { primary: "#1f3d33", accent: "#b4532a", text: "#26302b", line: "#d5dad7" }, day = new Date(Date.UTC(2027, 0, 14));
/** The files in a zip whose parts are stored as they are. */
async function parts(blob) {
  const bytes = Buffer.from(await blob.arrayBuffer()), files = {};
  for (let at = 0; bytes.readUInt32LE(at) === 0x04034b50; ) {
    const size = bytes.readUInt32LE(at + 18), name = bytes.readUInt16LE(at + 26), start = at + 30 + name + bytes.readUInt16LE(at + 28);
    files[bytes.toString("utf8", at + 30, at + 30 + name)] = bytes.toString("utf8", start, start + size);
    at = start + size;
  }
  return files;
}
/** Every tag is closed in order, and nothing unsafe is left in the words. */
function wellFormed(xml, name) {
  const open = [];
  const rest = xml.replace(/<\?xml[^>]*\?>/, "").replace(/<(\/?)([\w:]+)((?:\s+[\w:]+="[^"<]*")*)\s*(\/?)>/g, (_, end, tag, _more, self) => {
    if (end) assert.equal(open.pop(), tag, `${name}: ${tag} closes`); else if (!self) open.push(tag);
    return "";
  });
  assert.deepEqual(open, [], name);
  assert.ok(!/[<>]|&(?!amp;|lt;|gt;|quot;)/.test(rest), `${name}: ${rest.slice(0, 80)}`);
}
const unsafe = (text) => text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&amp;", "&");
const paragraphs = (xml) => [...xml.matchAll(/<w:p>(.*?)<\/w:p>/gs)].map(([, inside]) => ({ style: /<w:pStyle w:val="(\w+)"/.exec(inside)?.[1], text: unsafe([...inside.matchAll(/<w:t [^>]*>([^<]*)<\/w:t>|(<w:tab\/>)/g)].map(([, words, tab]) => (tab ? "\t" : words)).join("")) }));

test("files are named after the person, what they are, and the job", () => {
  assert.equal(fileName(cv, "cv"), "Maya-Holloway-CV");
  assert.equal(fileName(cv, "letter", letter), "Maya-Holloway-Letter-Ridge-Trail");
  assert.equal(fileName(cv, "both", letter), "Maya-Holloway-CV-and-letter-Ridge-Trail");
  assert.equal(fileName({ person: { name: "" } }, "cv"), "CV");
  assert.equal(fileName({ person: { name: "../José O’Neil: \"x\"" } }, "cv"), "José-O-Neil-x-CV", "nothing a file name cannot hold");
  assert.equal(fileName({ person: { name: "ليلى حداد" } }, "cv"), "ليلى-حداد-CV");
  assert.deepEqual(fileInfo(cv, "cv"), { title: "Maya Holloway – CV", author: "Maya Holloway", subject: `CV: ${cv.person.headline}`, language: "en" });
});

test("pictures get one name for a single page, and numbered names for more", () => {
  assert.deepEqual(pictureNames("Maya-Holloway-CV", 1, "png"), ["Maya-Holloway-CV.png"]);
  assert.deepEqual(pictureNames("Maya-Holloway-CV-and-letter-Ridge-Trail", 3, "jpg"),
    ["Maya-Holloway-CV-and-letter-Ridge-Trail-1.jpg", "Maya-Holloway-CV-and-letter-Ridge-Trail-2.jpg", "Maya-Holloway-CV-and-letter-Ridge-Trail-3.jpg"]);
  assert.deepEqual(pictureNames("Maya-Holloway-CV", 0, "png"), []);
});

test("plain text holds every shown word of every sample, in order, and nothing hidden", () => {
  for (const id of sampleIds) {
    const sample = sampleCv(id), text = cvText(sample);
    let at = text.indexOf(sample.person.name);
    assert.equal(at, 0, id);
    for (const { text: way } of contacts(sample.person)) assert.ok(text.includes(way), `${id}: ${way}`);
    for (const { text: body, entries = [] } of shownSections(sample)) for (const words of [body, ...entries.flatMap((entry) => [entry.title, entry.place, entry.text])]) {
      for (const line of typeof words === "string" ? [words] : (words?.lines ?? []).map(lineText)) if (line.trim()) { at = text.indexOf(line.trim(), at); assert.ok(at >= 0, `${id}: ${line}`); }
    }
  }
  const hidden = { ...cv, sections: cv.sections.map((section) => ({ ...section, hidden: true })) };
  assert.equal(cvText(hidden).trim().split("\n").length, 2 + contacts(cv.person).length);
  assert.match(letterText(cv, letter, false), /14 January 2027\n\nHiring team\nRidge & Trail\n[^\n]+\n\nDear hiring team,\n\nI am applying[\s\S]+Yours faithfully,\nMaya Holloway\n$/);
});

test("JSON Resume uses the format's own names and dates, and keeps what it has no name for", () => {
  const date = /^([1-2]\d{3}-[0-1]\d-[0-3]\d|[1-2]\d{3}-[0-1]\d|[1-2]\d{3})$/;
  for (const id of sampleIds) {
    const resume = jsonResume(sampleCv(id));
    assert.deepEqual(JSON.parse(JSON.stringify(resume)), resume, id);
    for (const list of ["work", "volunteer", "education", "awards", "certificates", "publications", "projects", "skills", "languages"]) for (const entry of resume[list] ?? [])
      for (const key of ["startDate", "endDate", "date", "releaseDate"]) if (key in entry) assert.match(entry[key], date, `${id} ${list} ${key}`);
    for (const address of [resume.basics.url, ...(resume.basics.profiles ?? []).map(({ url }) => url)]) if (address) new URL(address);
  }
  const { basics, work } = jsonResume(cv);
  assert.deepEqual([basics.name, basics.label, basics.email, basics.location.address], [cv.person.name, cv.person.headline, cv.person.email, cv.person.city]);
  assert.equal(work[0].name, "Fern & Field");
  assert.equal("endDate" in work[0], false, "a job someone still has does not end");
  assert.ok(work[0].highlights.length > 1);
  const own = { ...cv, sections: [{ id: "a", kind: "custom", title: "Tours", text: { list: "bullet", lines: [[{ text: "Spain" }]] } }] };
  assert.deepEqual(jsonResume(own)["x-sections"], [{ title: "Tours", list: "bullet", lines: ["Spain"] }]);
});

test("Word files have a name, real headings, lists, and links, and every word", async () => {
  for (const id of sampleIds) {
    const sample = sampleCv(id), files = await parts(writeDocx(sample, a4, colors, { cv: true }, day)), xml = files["word/document.xml"];
    for (const [name, text] of Object.entries(files)) wellFormed(text, `${id} ${name}`);
    const all = paragraphs(xml), sections = shownSections(sample);
    assert.deepEqual([all[0].style, all[0].text], ["Title", sample.person.name], id);
    assert.equal(all.filter(({ style }) => style === "Heading1").length, sections.length, id);
    const text = all.map(({ text }) => text).join("\n");
    for (const { text: body, entries = [] } of sections) for (const words of [bodyText(body), ...entries.flatMap((entry) => [entry.title, bodyText(entry.text)])]) for (const line of words.split("\n")) assert.ok(text.includes(line.trim()), `${id}: ${line}`);
    const links = [...xml.matchAll(/r:id="(link\d+)"/g)].map(([, link]) => link);
    for (const link of links) assert.match(files["word/_rels/document.xml.rels"], new RegExp(`Id="${link}"[^>]+TargetMode="External"`), id);
    for (const [, list] of xml.matchAll(/<w:numId w:val="(\d+)"/g)) assert.ok(files["word/numbering.xml"].includes(`<w:num w:numId="${list}">`), id);
  }
});

test("a Word file can hold a letter, or a letter and a CV, on either paper", async () => {
  const one = await parts(writeDocx(cv, us, colors, { letter }, day)), all = paragraphs(one["word/document.xml"]).map(({ text }) => text);
  assert.ok(all.includes("January 14, 2027") && all.includes("Dear hiring team,") && all.at(-1) === "Maya Holloway");
  assert.match(one["word/document.xml"], /<w:pgSz w:w="12240" w:h="15840"\/>/);
  assert.match(one["docProps/core.xml"], /<dc:title>Maya Holloway – Cover letter<\/dc:title>/);
  const both = (await parts(writeDocx(cv, a4, colors, { cv: true, letter }, day)))["word/document.xml"];
  assert.equal(both.match(/<w:br w:type="page"\/>/g).length, 1);
  assert.equal(both.match(/<w:pStyle w:val="Title"\/>/g).length, 2);
});

test("odd letters, numbered lists, and Arabic are written safely", async () => {
  const odd = { ...cv, language: "ar", person: { ...cv.person, name: "ليلى <b> & \"x\"\u0001" }, sections: ["a", "b"].map((id) => ({ id, kind: "custom", title: "A & B", text: { list: "number", lines: [[{ text: "خبرة", b: true }]] } })) };
  const files = await parts(writeDocx(odd, a4, colors, { cv: true }, day)), xml = files["word/document.xml"];
  for (const [name, text] of Object.entries(files)) wellFormed(text, name);
  assert.equal(paragraphs(xml)[0].text, 'ليلى <b> & "x"');
  assert.deepEqual([...xml.matchAll(/<w:numId w:val="(\d+)"/g)].map(([, list]) => list), ["2", "3"], "each list starts at 1");
  assert.equal(xml.match(/<w:p>/g).length, xml.match(/<w:bidi\/>/g).length - 1, "every paragraph, and the page, run right to left");
  assert.match(xml, /<w:b\/><w:bCs\/><w:rtl\/>/);
});
