// Checks for the advice about a CV: every rule has a CV that passes it and one that does not.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { newCv, parseCv } from "../src/cv.ts";
import { atsFindings, atsProblems, monthsWorked, writingFindings } from "../src/cvCheck.ts";
import { keyWords, stem } from "../src/cvMatch.ts";
import { sampleCv, sampleIds } from "../src/cvSamples.ts";

const today = new Date("2026-12-15"), line = (text) => [{ text }];
const body = (...points) => ({ list: "bullet", lines: points.map(line) });
const job = (values = {}) => ({ id: crypto.randomUUID(), title: "Planner", place: "Acme", from: "2020-01", to: "present", text: body("Cut costs by 12%", "Ran 3 sites"), ...values });
const make = (jobs, more = []) => parseCv({ ...newCv(), sections: [{ id: "work", kind: "experience", entries: jobs }, { id: "school", kind: "education", entries: [{ id: "s1", title: "Degree", place: "Leeds" }] }, ...more] });
const said = (cv, options = {}) => writingFindings(cv, { today, ...options }).map(({ text }) => text);
const drawn = (titles, { lefts = titles.map(() => 60), more = [] } = {}) => [...titles.map((text, index) => ({ type: "Textbox", layerName: "Section title", text, left: lefts[index] })), ...more];

/** One rule: quiet about the first CV, and saying something that matches about the second. */
const rule = (name, pattern, passes, fails, field) => test(name, () => {
  for (const good of [passes].flat()) assert.deepEqual(said(...good).filter((text) => pattern.test(text)), []);
  for (const bad of [fails].flat()) {
    const found = writingFindings(bad[0], { today, ...bad[1] }).filter(({ text }) => pattern.test(text));
    assert.equal(found.length, 1, `${name}: ${JSON.stringify(said(...bad))}`);
    if (field) assert.equal(found[0].field, field);
  }
});
const good = [make([job()])];

test("a clean CV gets no advice about its writing", () => assert.deepEqual(said(good[0], { pages: 1 }), []));

rule("results need numbers", /has no numbers/, [good, [make([job({ text: body("Halved the time it takes", "Trained the team") })])], [make([job({ text: body("One short point") })])]],
  [[make([job({ id: "j", text: body("Planned routes", "Trained the team") })])]], "j/text");
rule("older jobs can stay short", /has no numbers/, [[make([job(), job({ from: "2015", to: "2019" }), job({ from: "2012", to: "2014" }), job({ from: "2009", to: "2011", text: body("Planned", "Trained") })])]], []);
rule("openings are strong", /starts weakly/, [good, [make([job({ text: body("Answered for 3 sites", "Response times fell 10%") })])]],
  [[make([job({ id: "j", text: body("Responsible for 3 sites") })])], [make([job({ id: "j", text: body("Was tasked with 3 sites") })])], [make([job({ id: "j", text: body("مسؤول عن 3 مواقع") })])]], "j/text");
rule("first words vary", /points start with/, [good, [make([job({ text: body("Led 2 teams", "Led 3 sites", "The first year", "The second") })])]],
  [[make([job({ text: body("Led 2 teams", "Led 3 sites") }), job({ id: "k", text: body("led a move of 9 offices"), from: "2018-01", to: "2019-12" })])]], "k/text");
rule("points are short", /words long\. Two shorter/, [good, [make([job({ text: body(Array(35).fill("5").join(" ")) })])]], [[make([job({ id: "j", text: body(Array(36).fill("5").join(" ")) })])]], "j/text");
rule("profiles are short", /profile is/, [[make([job()], [{ id: "p", kind: "profile", text: { lines: [line("I plan things. ".repeat(20))] } }])]],
  [[make([job()], [{ id: "p", kind: "profile", text: { lines: [line("I plan things. ".repeat(30))] } }])]], "p/text");
rule("dates run forwards", /ends before it starts/, [good, [make([job({ from: "2021-05", to: "2021" })])]], [[make([job({ id: "j", from: "2021-05", to: "2020-01" })])]], "j/title");
rule("jobs have dates", /has no dates/, [good, [make([job({ from: undefined, to: undefined, when: "Summers" })])]], [[make([job({ id: "j", from: undefined, to: undefined })])]], "j/title");
rule("dates share a style", /One style/, [good, [make([job({ from: "2020", to: "present" }), job({ from: "2015", to: "2019" })])]], [[make([job(), job({ id: "k", from: "2015", to: "2019" })])]], "k/title");
rule("gaps are pointed out", /what came before it/, [
  good,
  [make([job({ from: "2021-01" }), job({ from: "2018-01", to: "2020-08" })])],
  [make([job({ from: "2021" }), job({ from: "2018", to: "2020" })])],
  // Studies, or dates nobody can place, may fill it.
  [make([job({ from: "2021-01" }), job({ from: "2017-01", to: "2018-01" })], [{ id: "x", kind: "education", entries: [{ id: "x1", title: "Master's", from: "2018-02", to: "2020-12" }] }])],
  [make([job({ from: "2021-01" }), job({ from: "2017-01", to: "2018-01" }), job({ from: undefined, to: undefined, when: "Many summers" })])],
], [[make([job({ id: "j", from: "2021-01" }), job({ from: "2018-01", to: "2019-12" })])], [make([job({ id: "j", from: "2021" }), job({ from: "2015", to: "2018" })])]], "j/title");
rule("early careers fit one page", /one page is usual/, [[make([job({ from: "2024-01" })]), { pages: 1 }], [make([job({ from: "2015-01" })]), { pages: 2 }]], [[make([job({ from: "2024-01" })]), { pages: 2 }], [make([]), { pages: 2 }]]);
rule("long CVs are shortened, except research ones", /one or two/, [[make([job({ from: "2010" })]), { pages: 2 }], [make([job({ from: "2010" })], [{ id: "b", kind: "publications", text: body("Paper") }]), { pages: 5 }]], [[make([job({ from: "2010" })]), { pages: 3 }]]);
rule("a nearly empty last page is pointed out", /few lines/, [[make([job({ from: "2010" })]), { pages: 2, lastPage: 0.5 }]], [[make([job({ from: "2010" })]), { pages: 2, lastPage: 0.1 }]]);

test("time at work is counted once", () => {
  assert.equal(monthsWorked(make([job({ from: "2020-01", to: "2020-12" })]), today), 12);
  assert.equal(monthsWorked(make([job({ from: "2020-01", to: "2020-12" }), job({ from: "2020-06", to: "2021-06" })]), today), 18);
  assert.equal(monthsWorked(make([job({ from: "2020", to: "2020" }), job({ from: "2022-01", to: "2022-06" })]), today), 18);
  assert.equal(monthsWorked(newCv(), today), 0);
});

test("each thing a tracking system trips over is found on a drawn page", () => {
  const clean = drawn(["Experience", "Education"]);
  assert.deepEqual(atsProblems(clean), []);
  assert.deepEqual(atsProblems(drawn(["الخبرة العملية", "Experience", "education"])), []);
  assert.deepEqual(atsProblems([...clean, { type: "Image" }]), [{ kind: "picture" }]);
  assert.deepEqual(atsProblems(drawn(["Experience", "Education", "My journey"])), [{ kind: "heading", title: "My journey" }]);
  assert.deepEqual(atsProblems(drawn(["Education"])), [{ kind: "experience" }]);
  assert.deepEqual(atsProblems(drawn(["Experience"])), [{ kind: "education" }]);
  assert.deepEqual(atsProblems(drawn(["Experience", "Education"], { lefts: [60, 300] })), [{ kind: "columns" }]);
});

test("findings about tracking systems say where to change them", () => {
  const find = (cv, layers = drawn(["Experience", "Education"])) => atsFindings(cv, layers).map(({ text, field, design }) => [text.slice(0, 24), field ?? (design ? "design" : undefined)]);
  assert.deepEqual(find(good[0]), []);
  assert.deepEqual(find({ ...good[0], person: { ...good[0].person, email: "sam@home" } }), [["“sam@home” is not a whole".slice(0, 24), "contact"]]);
  assert.deepEqual(find({ ...good[0], person: { ...good[0].person, email: "sam@home.example" } }), []);
  assert.deepEqual(find(good[0], [...drawn(["Experience", "Education"], { lefts: [60, 300] }), { type: "Image" }]), [["This template sets words ", "design"], ["Systems skip your photo.", "photo"]].map(([text, field]) => [text.slice(0, 24), field]));
  const odd = parseCv({ ...good[0], sections: [{ ...good[0].sections[0], title: "My journey" }, good[0].sections[1]] });
  assert.match(atsFindings(odd, drawn(["My journey", "Education"]))[0].text, /“Experience” is safer/);
  assert.equal(atsFindings(odd, drawn(["My journey", "Education"]))[0].field, "work/title");
  assert.deepEqual(find(make([])).map(([, field]) => field), [undefined], "no experience");
  assert.deepEqual(find(make([job({ id: "j", from: undefined, to: undefined, when: "Every summer" })])), [["“Every summer” may not b", "j/title"]]);
});

test("the library's ATS-friendly templates pass the same check", () => {
  const { templates } = JSON.parse(fs.readFileSync("public/templates/catalog.json", "utf8"));
  for (const { data, cv, category, id } of templates) if (category === "CVs") {
    const problems = atsProblems(JSON.parse(JSON.parse(fs.readFileSync(`public/${data}`, "utf8")).json).objects);

    if (cv.ats) assert.deepEqual(problems, [], id);
  }
});

test("example CVs are examples of good writing", () => {
  for (const id of sampleIds) assert.ok(said(sampleCv(id), { pages: 1 }).length < 2, id);
});

const advert = `Operations Manager\nFern Logistics wants an experienced Operations Manager for our growing team.\n- Manage warehouse operations across three sites\n- Use SAP and Excel for stock control\n- Knowledge of stock control systems (SAP, WMS)\n- NEBOSH qualification\n- Strong communication skills\nWe offer a competitive salary, pension, and 25 days holiday.`;
test("an advert's key words are compared with the CV", () => {
  const words = keyWords(advert, sampleCv("cv-classic")), of = (found) => words.filter((word) => word.found === found).map(({ text }) => text);
  for (const text of ["Operations Manager", "Excel"]) assert.ok(of(true).includes(text), `${text} is in the CV: ${of(true)}`);
  for (const text of ["SAP", "WMS", "stock control"]) assert.ok(of(false).includes(text), `${text} is missing: ${of(false)}`);
  for (const text of ["salary", "pension", "team", "holiday", "Strong", "25"]) assert.ok(!words.some((word) => word.text.toLowerCase() === text.toLowerCase()), `${text} says nothing about the job`);
  assert.equal(words.find(({ text }) => text === "SAP").count, 2);
  assert.deepEqual(keyWords("", sampleCv("cv-classic")), []);
});
test("only words from the advert are shown, and hidden parts of the CV do not count", () => {
  const cv = sampleCv("cv-software");
  for (const { text } of keyWords("Design REST APIs in Go. C++ and CI/CD are useful. Kubernetes.", cv)) assert.ok("Design REST APIs in Go. C++ and CI/CD are useful. Kubernetes.".includes(text), text);
  const kubernetes = (from) => keyWords("Kubernetes", from)[0].found;
  assert.equal(kubernetes(cv), true);
  assert.equal(kubernetes({ ...cv, sections: cv.sections.map((section) => ({ ...section, hidden: true })) }), false);
});
test("different endings of a word meet", () => {
  for (const [a, b] of [["managing", "manager"], ["planned", "planning"], ["assessments", "assessment"], ["policies", "policy"], ["organised", "organized"], ["المشاريع", "مشاريع"]]) assert.equal(stem(a), stem(b), `${a}, ${b}`);
  for (const [a, b] of [["sales", "salt"], ["java", "javascript"], ["account", "accident"]]) assert.notEqual(stem(a), stem(b), `${a}, ${b}`);
});
