// Every word of the CV editor has an Arabic translation, with the same values in it.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { families } from "../src/cvDesigns.ts";
import { colorThemes } from "../src/cvEdit.ts";
import { setUiLanguage, t } from "../src/i18n.ts";
import { arabic } from "../src/i18nArabic.ts";

const folder = new URL("../src/", import.meta.url), used = new Set([...families, ...colorThemes.map(({ name }) => name)]);
for (const file of fs.readdirSync(folder, { recursive: true }).map((name) => name.replaceAll("\\", "/"))) if (/\.tsx?$/.test(file) && !/(^|\/)i18n/.test(file))
  for (const [, words] of fs.readFileSync(new URL(file, folder), "utf8").matchAll(/\b(?:t|later|say)\(\s*("(?:[^"\\]|\\.)*")/g)) used.add(JSON.parse(words));
const values = (text) => [...new Set(text.match(/\{\d\}/g) ?? [])].sort().join();

test("every text has an Arabic translation, and none is left over", () => {
  assert.ok(used.size > 300);
  assert.deepEqual([...used].filter((words) => !arabic[words]), []);
  assert.deepEqual(Object.keys(arabic).filter((words) => !used.has(words)), []);
});
test("translations keep the values of the English text", () => {
  for (const [words, found] of Object.entries(arabic)) {
    if (typeof found === "string") { assert.equal(values(found), values(words), words); continue; }
    // "Two pages" is one word in Arabic, so only that form may leave the count out.
    for (const [form, text] of Object.entries(found)) assert.equal(values(form === "two" ? `{0}${text}` : text), values(words), `${words}, ${form}`);
  }
});
test("Arabic counts in the right form", () => {
  setUiLanguage("ar");
  try {
    assert.deepEqual([2, 3, 10, 11, 100].map((count) => t("{0} entries", count)), ["عنصران", "3 عناصر", "10 عناصر", "11 عنصرًا", "100 عنصر"]);
    assert.equal(t("Page {0} of {1}", 1, 2), "صفحة 1 من 2");
    assert.equal(t("“{0}” has no dates.", "+971 4 555 0131"), "لا تواريخ في «\u2068+971 4 555 0131\u2069».");
    assert.equal(t("Words without a translation {0}", 5), "Words without a translation 5");
  } finally { setUiLanguage("en"); }
  assert.equal(t("Saved as {0}", "a {1}.pdf"), "Saved as a {1}.pdf");
});
test("the form follows each CV's language until the person picks one, and an old suggestion is not a choice", async () => {
  const kept = new Map([["framelab-cv-editor-language", "ar"]]);
  const fake = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: (key) => kept.delete(key) };
  const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: fake, configurable: true, writable: true });
  globalThis.document = {};
  try {
    // A copy of its own, which reads this browser's storage when it loads.
    const words = await import(`../src/i18n.ts?browser=${Date.now()}`);
    assert.equal(words.uiLanguage(), "en", "Arabic kept by the old key is not a choice");
    assert.equal(kept.has("framelab-cv-editor-language"), false, "and the old key is cleared");
    words.followCvLanguage("ar");
    assert.equal(words.uiLanguage(), "ar", "an Arabic CV gets an Arabic form");
    words.followCvLanguage("en");
    assert.equal(words.uiLanguage(), "en", "an English CV gets an English form");
    assert.equal(kept.size, 0, "following a CV keeps nothing");
    words.setUiLanguage("ar");
    words.followCvLanguage("en");
    assert.equal(words.uiLanguage(), "ar", "the person's own choice wins over the CV's language");
    assert.equal(kept.get("framelab-cv-form-language"), "ar");
  } finally {
    delete globalThis.document;
    if (before) Object.defineProperty(globalThis, "localStorage", before); else delete globalThis.localStorage;
  }
});
