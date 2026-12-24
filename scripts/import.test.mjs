// Checks for importing CVs: dates, section titles, and jobs in the ways people write them, every kind
// of file, and above all that no words are lost.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { deflateRawSync } from "node:zlib";
import { newCv, writeCv } from "../src/cv.ts";
import { cvText, jsonResume } from "../src/cvExport.ts";
import { cvFromJsonResume, cvFromLines, isOldCv, line, linesOfPages, linesOfText, lostLines, readDates, splitDates, UNSORTED } from "../src/cvImport.ts";
import { sampleCv, sampleIds } from "../src/cvSamples.ts";
import { writeDocx } from "../src/docx.ts";
import { DocxError, readDocx } from "../src/docxRead.ts";
import { pdfLines } from "../src/pdfLines.ts";

const colors = { primary: "#1f3d33", accent: "#b4532a", text: "#26302b", line: "#d5dad7" }, a4 = { width: 794, height: 1123 };
const read = (text) => cvFromLines(linesOfText(text)), section = ({ cv }, kind) => cv.sections.find((item) => item.kind === kind);
const words = (text) => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
/** Every word of `lines` is somewhere in the CV. Dates are written another way there, so they are checked apart. */
const nothingLost = (lines, cv, name) => assert.deepEqual(lostLines(lines, cv).map(({ spans }) => spans.map(({ text }) => text).join("")).filter((text) => !/^(?:curriculum vitae|cv|page \d)/i.test(text) && !text.includes(cv.person.name)), [], name);

test("dates are read in the ways people write them", () => {
  for (const [text, wanted] of Object.entries({
    "2017 – 2021": { from: "2017", to: "2021" }, "Mar 2021 - Present": { from: "2021-03", to: "present" }, "March 2021 to Sept. 2023": { from: "2021-03", to: "2023-09" },
    "03/2021 – 11/2022": { from: "2021-03", to: "2022-11" }, "2021-03 — now": { from: "2021-03", to: "present" }, "(2019)": { to: "2019" }, "Since 2020": { from: "2020", to: "present" },
    "مارس 2021 – حتى الآن": { from: "2021-03", to: "present" }, "Summer 2025": { when: "Summer 2025" }, "2015-17": { when: "2015-17" }, "12 March 2021": { when: "12 March 2021" },
  })) assert.deepEqual(readDates(text), wanted, text);
  for (const text of ["Room 2021", "Grew sales by 2000", "1850", "May", "2021 budget"]) assert.equal(readDates(text), undefined, text);
  assert.deepEqual(splitDates("Manager, Acme (2019 - 2021)"), { rest: "Manager, Acme", dates: { from: "2019", to: "2021" } });
  assert.deepEqual(splitDates("Jan 2019 – Present | Manager"), { rest: "Manager", dates: { from: "2019-01", to: "present" } });
  assert.deepEqual(splitDates("Manager\t2019 – 2021"), { rest: "Manager", dates: { from: "2019", to: "2021" } });
  assert.deepEqual(splitDates("Led 40 people"), { rest: "Led 40 people" });
});

test("a CV with the usual marks and separators becomes a form", () => {
  const result = read(`JANE O'NEIL
Senior Software Developer
Email: jane@example.com | Tel: +44 20 5550 0131 | linkedin.com/in/jane | Location: Leeds, UK

PROFESSIONAL SUMMARY
Developer with ten years of experience.

WORK EXPERIENCE
Senior Developer | Acme Corp | Jan 2019 - Present
• Led a team of 5
• Cut costs by 20%

Northgate Foods
Software Engineer
Mar 2015 – Dec 2018
• Built the shop

EDUCATION
BSc Computer Science, University of Leeds, 2011 - 2014

SKILLS
JavaScript · TypeScript · SQL

INTERESTS
Chess and running`), { cv, unsure } = result;
  assert.deepEqual(cv.person, { name: "Jane O'Neil", headline: "Senior Software Developer", email: "jane@example.com", phone: "+44 20 5550 0131", city: "Leeds, UK", links: [{ address: "linkedin.com/in/jane" }] });
  assert.deepEqual(cv.sections.map(({ kind, title }) => [kind, title]), [["profile", "Professional summary"], ["experience", "Work experience"], ["education", undefined], ["skills", undefined], ["custom", "Interests"]]);
  const jobs = section(result, "experience").entries.map(({ title, place, from, to, text }) => [title, place, from, to, text.lines.length]);
  assert.deepEqual(jobs, [["Senior Developer", "Acme Corp", "2019-01", "present", 2], ["Software Engineer", "Northgate Foods", "2015-03", "2018-12", 1]], "the job comes first, whichever way the file had it");
  assert.deepEqual(section(result, "education").entries.map(({ title, place, from, to }) => [title, place, from, to]), [["BSc Computer Science", "University of Leeds", "2011", "2014"]]);
  assert.deepEqual(section(result, "skills").text, { list: "bullet", lines: [[{ text: "JavaScript" }], [{ text: "TypeScript" }], [{ text: "SQL" }]] });
  assert.deepEqual(unsure, {});
});

test("words that fit nowhere are kept in a section of their own, and marked", () => {
  const lines = linesOfText("Sam Reed\nsam@example.com\nLikes trains\nHas a boat\n\nPlain words with no titles at all.");
  const { cv, unsure } = cvFromLines(lines), rest = cv.sections.find(({ title }) => title === UNSORTED);
  assert.ok(rest && unsure[rest.id]);
  nothingLost(lines, cv, "no titles");
  assert.equal(cvFromLines([]).cv.sections.length, 0);
});

test("a section's kind can be changed, and the words are read again as that kind", () => {
  const lines = linesOfText("Sam Reed\n\nEDUCATION\nBA History\n2010 – 2013\n\nTHINGS I DID\nTour Guide, City Walks\n2019 – 2021\nShowed people the city."), first = cvFromLines(lines), own = first.cv.sections[1];
  assert.equal(own.kind, "custom");
  assert.ok(first.unsure[own.id]);
  const { cv, unsure } = cvFromLines(lines, undefined, { [first.titles[own.id]]: "experience" });
  assert.deepEqual([cv.sections[1].kind, cv.sections[1].title, cv.sections[1].entries[0].place], ["experience", "Things i did", "City Walks"]);
  assert.equal(unsure[own.id], undefined);
});

test("an Arabic CV is read, and says it is in Arabic", () => {
  const result = read("ليلى حداد\nمديرة عمليات\nleila@example.com | 0100 555 0131\n\nالخبرة العملية\nمديرة عمليات، شركة النور\nمارس 2021 – حتى الآن\n• خفضت التأخير من 12% إلى 3%\n\nالمهارات\n• التخطيط"), { cv } = result;
  assert.deepEqual([cv.language, cv.person.name, cv.person.phone], ["ar", "ليلى حداد", "0100 555 0131"]);
  const [job] = section(result, "experience").entries;
  assert.deepEqual([job.title, job.place, job.from, job.to], ["مديرة عمليات", "شركة النور", "2021-03", "present"]);
  assert.equal(section(result, "skills").title, undefined);
});

test("every sample comes back the same from plain text and Word, with nothing lost", async () => {
  // One award has its year in its own words, which becomes a date.
  const same = (cv) => cvText(cv).replace("of the Year\n2022", "of the Year, 2022");
  for (const id of sampleIds) {
    const cv = sampleCv(id), text = cvText(cv), plain = linesOfText(text), word = await readDocx(writeDocx(cv, a4, colors, { cv: true }));
    for (const [name, lines] of [["text", plain], ["Word", word]]) {
      const result = cvFromLines(lines).cv;
      assert.equal(same(result), text, `${id} from ${name}`);
      nothingLost(lines, result, `${id} from ${name}`);
    }
  }
});

test("JSON Resume files come back as they were, and files from other tools open", () => {
  const bare = (cv) => cvText(cv).replace(/^\d+\. /gm, "");
  for (const id of sampleIds) assert.deepEqual(words(bare(cvFromJsonResume(JSON.parse(JSON.stringify(jsonResume(sampleCv(id))))))).sort(), words(bare(sampleCv(id))).sort(), id);
  const cv = cvFromJsonResume({
    basics: { name: "John Doe", label: "Programmer", email: "john@gmail.example", phone: "(912) 555-4321", url: "https://johndoe.example", summary: "A summary", location: { address: "2712 Broadway St", postalCode: "CA 94115", city: "San Francisco", countryCode: "US" }, profiles: [{ network: "Twitter", username: "john", url: "https://twitter.example/john" }] },
    work: [{ name: "Company", position: "President", startDate: "2013-01-01", endDate: "2014-01-01", summary: "Description", highlights: ["Started the company"] }, { name: "Now", position: "Chair", startDate: "2020-05" }],
    education: [{ institution: "University", area: "Software", studyType: "Bachelor", startDate: "2011-01-01", endDate: "2013-01-01", score: "4.0", courses: ["DB1101"] }],
    skills: [{ name: "Web", level: "Master", keywords: ["HTML", "CSS"] }], languages: [{ language: "English", fluency: "Native" }], interests: [{ name: "Wildlife", keywords: ["Ferrets"] }], references: [{ name: "Jane", reference: "Good." }],
  });
  assert.equal(cv.person.city, "2712 Broadway St, San Francisco, CA 94115, US");
  assert.deepEqual(cv.sections.map(({ kind }) => kind), ["profile", "experience", "education", "skills", "languages", "custom", "custom"]);
  assert.deepEqual([cv.sections[1].entries[0].from, cv.sections[1].entries[1].to, cv.sections[2].entries[0].title], ["2013-01", "present", "Bachelor Software"]);
  assert.equal(cv.sections[3].text.lines[0][0].text, "Web (Master): HTML, CSS");
  for (const wrong of [null, [], {}, { pages: [] }, "x"]) assert.throws(() => cvFromJsonResume(wrong), /JSON Resume/);
});

test("older FrameLab CVs are read by the names of their layers", () => {
  const templates = fs.readdirSync("public/templates/layouts").filter((name) => /^cv-/.test(name) && name !== "cv-letter.json").map((name) => [name.replace(".json", ""), JSON.parse(fs.readFileSync(`public/templates/layouts/${name}`, "utf8"))]);
  let count = 0;
  for (const [id, template] of templates) {
    if (!sampleIds.includes(id)) continue;
    const page = { type: "artboard", json: template.json };
    assert.ok(isOldCv(page), id);
    const lines = linesOfPages([page]), { cv } = cvFromLines(lines);
    count++;
    assert.equal(cv.person.name, sampleCv(id).person.name, id);
    assert.equal(cv.person.email, sampleCv(id).person.email, id);
    assert.deepEqual(cv.sections.filter(({ title }) => title === UNSORTED), [], id);
    nothingLost(lines, cv, id);
  }
  assert.ok(count >= 20, `${count} templates`);
  assert.equal(isOldCv({ type: "artboard", json: '{"objects":[]}' }), false);
  assert.equal(isOldCv({ type: "cv", json: writeCv(newCv()) }), false);
});

/** A zip the way Word writes it, with everything compressed. */
function packed(files) {
  const parts = [], index = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const title = Buffer.from(name), data = deflateRawSync(Buffer.from(text)), head = Buffer.alloc(30), entry = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(8, 8); head.writeUInt32LE(data.length, 18); head.writeUInt16LE(title.length, 26);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(data.length, 20); entry.writeUInt16LE(title.length, 28); entry.writeUInt32LE(at, 42);
    parts.push(head, title, data); index.push(entry, title);
    at += 30 + title.length + data.length;
  }
  const end = Buffer.alloc(22), size = index.reduce((sum, part) => sum + part.length, 0);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(at, 16);
  return new Blob([Buffer.concat([...parts, ...index, end])]);
}
test("Word files from elsewhere: tables, text boxes, headers, fields, and looks set by hand", async () => {
  const run = (text, look = "") => `<w:r>${look ? `<w:rPr>${look}</w:rPr>` : ""}<w:t xml:space="preserve">${text}</w:t></w:r>`, p = (inside, settings = "") => `<w:p>${settings ? `<w:pPr>${settings}</w:pPr>` : ""}${inside}</w:p>`, cell = (inside) => `<w:tc>${inside}</w:tc>`;
  const file = packed({
    "word/document.xml": `<?xml version="1.0"?><w:document xmlns:w="w"><w:body>
      <w:tbl><w:tr>${cell(p(run("SKILLS", "<w:b/>")) + p(run("Excel"), `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>`))}${cell(p(run("EXPERIENCE", "<w:b/>")))}</w:tr></w:tbl>
      <w:tbl><w:tr>${cell(p(run("Shift Supervisor, Northgate Foods", "<w:b/>")))}${cell(p(run("2017 – 2021")))}</w:tr></w:tbl>
      ${p(`${run("Trained 40 ")}<w:ins>${run("new &amp; keen")}</w:ins><w:del><w:r><w:delText>old</w:delText></w:r></w:del>${run(" starters")}`)}
      ${p(`<w:r><mc:AlternateContent><mc:Choice><w:drawing><w:txbxContent>${p(run("LANGUAGES", "<w:b/>"))}${p(run("Spanish: fluent"))}</w:txbxContent></w:drawing></mc:Choice><mc:Fallback><w:txbxContent>${p(run("Spanish: fluent"))}</w:txbxContent></mc:Fallback></mc:AlternateContent></w:r>`)}
      ${p(`<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>HYPERLINK "x"</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>${run("Arabic: basic")}<w:r><w:fldChar w:fldCharType="end"/></w:r>`)}
    </w:body></w:document>`,
    "word/header1.xml": `<w:hdr>${p(run("Lee Ortiz", `<w:sz w:val="48"/>`))}${p(run("lee@example.com"))}</w:hdr>`,
    "word/styles.xml": `<w:styles><w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`,
    "word/numbering.xml": `<w:numbering><w:abstractNum w:abstractNumId="7"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="7"/></w:num></w:numbering>`,
  });
  const lines = await readDocx(file), result = cvFromLines(lines), { cv } = result;
  assert.deepEqual([cv.person.name, cv.person.email], ["Lee Ortiz", "lee@example.com"]);
  assert.deepEqual(cv.sections.map(({ kind }) => kind), ["skills", "experience", "languages"]);
  const [job] = section(result, "experience").entries;
  assert.deepEqual([job.title, job.place, job.from, job.to, job.text.lines[0].map(({ text }) => text).join("")], ["Shift Supervisor", "Northgate Foods", "2017", "2021", "Trained 40 new & keen starters"]);
  assert.deepEqual(section(result, "languages").text.lines.map((spans) => spans[0].text), ["Spanish: fluent", "Arabic: basic"]);
  nothingLost(lines, cv, "Word");
});

test("files that are not Word files are refused, with the reason", async () => {
  const kind = async (bytes) => { try { await readDocx(new Blob([bytes])); } catch (error) { return error instanceof DocxError ? error.kind : String(error); } };
  assert.equal(await kind(Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0)), "old");
  assert.equal(await kind(Uint8Array.of(1, 2, 3)), "damaged");
  assert.equal(await kind(Buffer.from("PK\u0003\u0004 broken")), "damaged");
  assert.equal(await kind(Buffer.from(await packed({ "other.xml": "<a/>" }).arrayBuffer())), "damaged");
});

test("PDF text is put back into lines: wrapped words, bullets drawn alone, and dates on the right", () => {
  let op = 0;
  const piece = (text, x, y, more = {}) => ({ op: op++, text, font: "f", size: 12, color: "#000", alpha: 1, bold: false, italic: false, x, y, width: text.length * 6, angle: 0, ...more });
  const lines = pdfLines([
    piece("Shift Supervisor", 50, 100, { bold: true, font: "b" }), piece("2017 – 2021", 480, 100),
    piece("•", 50, 116, { width: 4 }), piece("Trained every new starter in the warehouse and wrote the guide that every other site", 64, 116), piece("uses today", 64, 130),
    piece("•", 50, 146, { width: 4 }), piece("Ran the evening shift", 64, 146),
    piece("Spanish: fluent", 50, 180), piece("English: native", 50, 195),
    piece("long", 50, 220, { width: 24 }), piece("-", 74, 220, { width: 4 }), piece("term", 78, 220, { width: 24 }),
  ]).map(({ spans, list }) => [list ?? "", spans.map(({ text }) => text).join("")]);
  assert.deepEqual(lines, [["", "Shift Supervisor\t2017 – 2021"], ["bullet", "Trained every new starter in the warehouse and wrote the guide that every other site uses today"], ["bullet", "Ran the evening shift"], ["", "Spanish: fluent"], ["", "English: native"], ["", "long-term"]]);
});

test("later pages' names and numbers are left out, and capitals are calmed", () => {
  const { cv } = cvFromLines([line("MAYA HOLLOWAY", { size: 30 }), line("Experience", { size: 18, bold: true }), line("Guide, City Walks\t2019 – 2021", { size: 14, bold: true }), line("Maya Holloway\tPage 2 of 2", { size: 10 }), line("Showed people the city, every day of the week, in all weathers.", { size: 14 })]);
  assert.equal(cv.person.name, "Maya Holloway");
  assert.deepEqual(cv.sections.map(({ kind }) => kind), ["experience"]);
  assert.equal(cv.sections[0].entries[0].text.lines.length, 1);
});
