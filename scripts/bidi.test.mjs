// Arabic lines are put in the order they are read and drawn in.
import assert from "node:assert/strict";
import test from "node:test";
import { bidiRuns, isRtl, steady } from "../src/bidi.ts";

/** The runs of a line from left to right, as people see them. */
const seen = (text, paragraph) => { const letters = [...text]; return bidiRuns(letters, undefined, paragraph).sort((a, b) => a.at - b.at).map(({ from, to }) => letters.slice(from, to).join("").trim()).filter(Boolean); };

test("English words and numbers in an Arabic line keep their own direction", () => {
  assert.deepEqual(seen("خبرة في SAP منذ 2019"), ["2019", "منذ", "SAP", "خبرة في"]);
  assert.deepEqual(bidiRuns([..."خبرة SAP"]).map(({ rtl }) => rtl), [true, false]);
});
test("phone numbers, addresses, and names with signs stay whole", () => {
  assert.deepEqual(seen("هاتف +971 4 555 0131"), ["+971 4 555 0131", "هاتف"]);
  assert.deepEqual(seen("البريد nour@alshami.example"), ["nour@alshami.example", "البريد"]);
  assert.deepEqual(seen("لغة C++"), ["C++", "لغة"]);
  assert.equal(steady("+971 4 555 0131").length, 15);
});
test("a range of years starts on the right in Arabic", () => {
  const [first, , last] = seen("2017 – 2021 م");
  assert.ok(isRtl(first) || first === "2021", first);
  assert.ok(seen("2017 – 2021", "عربي").join("").startsWith("2021"));
  assert.equal(seen("2017 – 2021", "English").join(""), "2017 – 2021");
  assert.ok(last);
});
test("an English line stays as it is", () => {
  assert.deepEqual(seen("Ran a team of 24", "Ran a team of 24"), ["Ran a team of 24"]);
  assert.deepEqual(bidiRuns([]), []);
});
