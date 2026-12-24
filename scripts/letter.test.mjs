// Checks for cover letters: what they save, what they say by themselves, and the advice about them.
import test from "node:test";
import assert from "node:assert/strict";
import { newCv, parseCv, readCv, writeCv } from "../src/cv.ts";
import { addressLines, dateOf, evidence, evidenceSentence, firstSentence, greetingOf, letterDate, letterFindings, letterName, newLetter, nextLetter, signOffOf, withParagraph } from "../src/cvLetter.ts";
import { sampleCv, sampleIds } from "../src/cvSamples.ts";
import { letterWords, sampleLetter } from "../src/letterSamples.ts";

const day = new Date(2027, 0, 14), english = {}, arabic = { language: "ar" }, line = (text) => [{ text }];
const letter = (values = {}) => ({ id: "l", company: "Ridge & Trail", text: { lines: [line("I would like to join Ridge & Trail.")] }, ...values });
const said = (item, more = []) => letterFindings({ ...sampleCv("cv-classic"), letters: [item, ...more] }, item).map(({ text }) => text);

test("letters are saved with their CV and read back exactly", () => {
  const full = { id: "a", role: "Manager", company: "Acme", recipient: "Ms Patel", address: "1 Road\nLeeds", date: "2027-01-14", greeting: "Hello,", signOff: "Best,", text: { list: "bullet", lines: [line("One")] }, sample: "cv-classic" };
  const cv = { ...newCv(), letters: [full, { id: "b" }] };
  assert.deepEqual(readCv(writeCv(cv)).letters, [full, { id: "b" }]);
  assert.equal("letters" in readCv(writeCv(newCv())), false, "older CVs are written as before");
  const mended = parseCv({ sections: [], letters: [{ id: "x", company: "Two\nlines", address: 5, date: "2027-13-01", text: "no" }, { id: "x" }] }).letters;
  assert.deepEqual(mended[0], { id: "x", company: "Two lines" });
  assert.notEqual(mended[1].id, "x");
  for (const letters of [{}, ["x"], Array(51).fill({})]) assert.throws(() => parseCv({ sections: [], letters }), /Invalid CV/);
});

test("greetings and closings follow the reader and the paper, unless someone writes their own", () => {
  const says = (values, cv = english, us = false) => [greetingOf({ id: "l", ...values }, cv), signOffOf({ id: "l", ...values }, cv, us)];
  assert.deepEqual(says({}), ["Dear hiring team,", "Yours faithfully,"]);
  assert.deepEqual(says({ recipient: "Hiring team" }), ["Dear hiring team,", "Yours faithfully,"]);
  assert.deepEqual(says({ recipient: "Ms Patel" }), ["Dear Ms Patel,", "Yours sincerely,"]);
  assert.deepEqual(says({ recipient: "Ms Patel" }, english, true), ["Dear Ms Patel,", "Sincerely,"]);
  assert.deepEqual(says({ recipient: "Ms Patel", greeting: "Hi Anna,", signOff: "Best," }), ["Hi Anna,", "Best,"]);
  assert.match(says({}, arabic)[0], /فريق التوظيف/);
});

test("dates are written the way each country does", () => {
  const item = newLetter(day);
  assert.equal(item.date, "2027-01-14");
  assert.equal(dateOf(new Date(2026, 11, 3)), "2026-12-03");
  assert.deepEqual([letterDate(item, english, false), letterDate(item, english, true), letterDate(item, arabic, false), letterDate({ id: "l" }, english, false)], ["14 January 2027", "January 14, 2027", "14 يناير 2027", ""]);
});

test("a letter used for another job forgets the old one", () => {
  const next = nextLetter(letter({ role: "Manager", recipient: "Ms Patel", greeting: "Hi Anna,", address: "1 Road", sample: "cv-classic" }), day);
  assert.notEqual(next.id, "l");
  assert.deepEqual({ ...next, id: "" }, { id: "", date: "2027-01-14", text: { lines: [line("I would like to join Ridge & Trail.")] } });
  assert.deepEqual([letterName(letter({ role: "Manager" })), letterName(next)], ["Manager, Ridge & Trail", "New letter"]);
  assert.deepEqual(addressLines(letter({ recipient: "Ms Patel", address: "1 Road\n\nLeeds" })), ["Ms Patel", "Ridge & Trail", "1 Road", "Leeds"]);
});

test("offered sentences use only what the person has said", () => {
  assert.equal(firstSentence({ id: "l" }), "");
  assert.equal(firstSentence({ id: "l", role: "planner", company: "Acme" }), "I am applying for the planner role at Acme.");
  const cv = sampleCv("cv-classic"), points = evidence(cv);
  assert.ok(points.length > 1 && points.every(({ point }) => /\d/.test(point) && writeCv(cv).includes(point)));
  assert.equal(evidenceSentence(points[0]), "At Fern & Field, I cut late deliveries from 12% to 3% by rebuilding the weekly route plan.");
  assert.equal(evidenceSentence({ point: "Top seller for 6 quarters", from: "Shop" }), "Top seller for 6 quarters.", "only verbs follow “I”");
  assert.deepEqual(evidence({ ...cv, sections: cv.sections.map((section) => ({ ...section, hidden: true })) }), [], "hidden parts are not offered");
  assert.deepEqual(withParagraph({ lines: [line("One"), []] }, "Two"), { lines: [line("One"), line("Two")] });
  assert.deepEqual(withParagraph(undefined, "Two"), { lines: [line("Two")] });
});

test("each thing to look at in a letter is found, and a good letter has none", () => {
  assert.deepEqual(said(letter()), []);
  assert.match(said(letter({ text: { lines: [[]] } }))[0], /no words/);
  assert.match(said(letter({ company: "Acme" }))[0], /does not mention Acme/);
  assert.match(said(letter({ company: "Acme" }), [{ id: "m", company: "Ridge & Trail" }])[0], /another of your letters/);
  assert.match(said(letter({ text: { lines: [line(`Ridge & Trail ${"word ".repeat(400)}`)] } }))[0], /Under 400/);
  const sample = said(sampleLetter("cv-classic"));
  assert.ok(sample.some((text) => /paragraphs of example text/.test(text)) && sample.some((text) => /example company/.test(text)));
});

test("every sample CV in the library has a letter", () => {
  for (const id of sampleIds.filter((name) => letterWords(name))) assert.deepEqual(parseCv({ sections: [], letters: [sampleLetter(id)] }).letters, [sampleLetter(id)], id);
  assert.equal(sampleIds.filter((id) => letterWords(id)).length, 22);
  assert.equal(sampleLetter("cv-none"), undefined);
});
