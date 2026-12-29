// Checks for the editor's side of AI writing help: what is sent, and where a suggestion goes.
import test from "node:test";
import assert from "node:assert/strict";
import { readRequest } from "../server/writer.js";
import { newCv } from "../src/cv.ts";
import { sampleCv, sampleIds } from "../src/cvSamples.ts";
import { askForHelp, cvForLetter, letterAsk, losesStyle, problemText, saidIn, withSuggestion } from "../src/writing.ts";

const line = (text, marks = {}) => [{ text, ...marks }], person = "00000000-0000-4000-8000-000000000001";

test("a letter is asked for without the person's name, contact details, links, or photo", () => {
  for (const id of sampleIds) {
    const cv = sampleCv(id), text = cvForLetter(cv), { name, email, phone, links } = cv.person;
    for (const own of [name, email, phone, ...links.map(({ address }) => address)]) assert.ok(!own || !text.includes(own), `${id}: ${own}`);
    assert.ok(text.length > 200, id);
    assert.ok(readRequest({ ...letterAsk(cv, { role: "Buyer" }, "An advert"), person }), id);
  }
  const cv = sampleCv("cv-classic");
  cv.sections[0].text = { lines: [line(`I am ${cv.person.name}, in 2019-2021 at Fern. Write to me@home.example, https://me.example/cv or +44 20 7946 0000.`)] };
  const text = cvForLetter(cv);
  assert.match(text, /I am , in 2019-2021 at Fern\./);
  assert.ok(!/@|me\.example|7946/.test(text));
});
test("a letter needs a CV with something in it, and long ones are cut to what the server takes", () => {
  assert.equal(letterAsk(newCv(), { role: "Buyer" }, ""), null);
  const cv = sampleCv("cv-classic");
  cv.sections[0].text = { lines: Array.from({ length: 190 }, (_, index) => line(`${index} ${"word ".repeat(40)}`)) };
  const ask = letterAsk(cv, { role: "r".repeat(500), company: " " }, "a".repeat(20_000));
  assert.ok(readRequest({ ...ask, person }));
  assert.deepEqual([ask.company, ask.role.length, ask.advert.length], [undefined, 200, 10_000]);
});
test("a suggestion replaces only the words it was written for", () => {
  const body = { list: "bullet", lines: [line("Same"), line("Sold shoes", { b: true }), line("Same")] };
  assert.deepEqual(withSuggestion(body, { kind: "improve", before: "Same", line: 2 }, "Better"), { list: "bullet", lines: [body.lines[0], body.lines[1], line("Better")] });
  assert.deepEqual(withSuggestion(body, { kind: "improve", before: "Sold shoes", line: 0 }, "Better").lines[1], line("Better"), "a line that moved is found again");
  assert.equal(withSuggestion(body, { kind: "improve", before: "Gone", line: 1 }, "Better"), null);
  assert.deepEqual([losesStyle(body, { kind: "improve", before: "Sold shoes", line: 1 }), losesStyle(body, { kind: "improve", before: "Same", line: 0 })], [true, false]);
  const letter = { lines: [line("One"), line(" "), line("Two")] };
  assert.equal(saidIn(letter), "One\nTwo");
  assert.deepEqual(withSuggestion(letter, { kind: "letter", before: "One\nTwo" }, "A\nB"), { lines: [line("A"), line("B")] });
  assert.equal(withSuggestion({ lines: [line("One")] }, { kind: "letter", before: "One\nTwo" }, "A"), null);
  assert.deepEqual(withSuggestion(undefined, { kind: "letter", before: "" }, "A"), { lines: [line("A")] });
});
test("whatever goes wrong comes back as a problem with words for it", async () => {
  const real = globalThis.fetch, ask = { kind: "improve", language: "en", text: "Sold shoes" }, signal = new AbortController().signal, sent = [];
  const reply = async (answer) => { globalThis.fetch = async (_, options) => { sent.push(JSON.parse(options.body)); return answer(); }; return askForHelp(ask, signal); };
  try {
    assert.deepEqual(await reply(() => Response.json({ text: "Better", left: 3 })), { text: "Better", left: 3 });
    for (const answer of [() => { throw new TypeError("offline"); }, () => new Response("<html>"), () => Response.json({}), () => Response.json({ text: " " })]) assert.deepEqual(await reply(answer), { error: "unavailable" });
    assert.deepEqual(await reply(() => Response.json({ error: "declined" }, { status: 422 })), { error: "declined" });
  } finally { globalThis.fetch = real; }
  assert.ok(readRequest(sent[0]), "the server takes what is sent");
  assert.equal(new Set(sent.map(({ person: id }) => id)).size, 1, "one browser keeps one ID");
  const resets = new Date(2027, 0, 1, 2).toISOString();
  assert.match(problemText({ error: "limit", scope: "person", resets }), /all of today’s.*2/);
  assert.match(problemText({ error: "limit", scope: "network", resets }), /network/);
  assert.notEqual(problemText({ error: "declined" }), problemText({ error: "unavailable" }));
});
