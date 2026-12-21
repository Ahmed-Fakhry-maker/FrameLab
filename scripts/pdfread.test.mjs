// Checks for reading PDF pages, page ranges, and zip files. These run in Node.
import test from "node:test";
import assert from "node:assert/strict";
import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { breaksIn, familyOf, pageRange, paragraphs, readParts } from "../src/pdfRead.ts";
import { zip } from "../src/zip.ts";

// A page of 600 × 800 points, drawn at one pixel each, with y pointing up as in every PDF.
const size = { width: 600, height: 800 }, view = [1, 0, 0, -1, 0, 800];
const fonts = { f1: { name: "ABCDEF+Lora-Bold" }, f2: { name: "Helvetica" }, t3: { name: "Marks", isType3Font: true } };
const glyphs = (text) => [...text].map((unicode) => ({ unicode, width: 500, isSpace: unicode === " " }));
const page = (...steps) => readParts({ fnArray: steps.map(([name]) => OPS[name]), argsArray: steps.map(([, ...args]) => args) }, OPS, view, size, (id) => fonts[id]);
const write = (text, x, y, { font = "f2", size: tall = 10, color = "#000000", matrix = [1, 0, 0, 1] } = {}) =>
  [["beginText"], ["setFont", font, tall], ["setFillRGBColor", color], ["setTextMatrix", [...matrix, x, y]], ["showText", glyphs(text)], ["endText"]];
const box = (x, y, width, height, paint = "fill") =>
  ["constructPath", OPS[paint], [new Float32Array([0, x, y, 1, x + width, y, 1, x + width, y + height, 1, x, y + height, 4])], new Float32Array([x, y, x + width, y + height])];
const picture = (id, x, y, width, height) => [["save"], ["transform", width, 0, 0, height, x, y], ["paintImageXObject", id, 1, 1], ["restore"]];
const texts = ({ pieces }) => pieces.map(({ text }) => text);

test("text keeps its place, size, color, and weight", () => {
  const [piece] = page(...write("Hello", 50, 700, { font: "f1", size: 20, color: "#336699" })).pieces;
  assert.deepEqual([piece.text, piece.x, piece.y, piece.width, piece.size, piece.color, piece.bold], ["Hello", 50, 100, 50, 20, "#336699", true]);
  const [turned] = page(...write("Up", 300, 400, { matrix: [0, 1, -1, 0] })).pieces;
  assert.equal(Math.round(turned.angle), -90);
});
test("text that something covers stays covered", () => {
  const steps = [...write("Public", 50, 700), ...write("Secret", 50, 600), box(40, 595, 200, 20)];
  const parts = page(...steps);
  assert.deepEqual(texts(parts), ["Public"]);
  assert.equal(parts.fixedText, 1);
  assert.deepEqual(texts(page(box(40, 595, 200, 20), ...write("On top", 50, 600))), ["On top"], "a panel behind text does not lock it");
  assert.deepEqual(texts(page(...write("Underlined", 50, 600), box(40, 598, 200, 20, "stroke"))), ["Underlined"], "an outline hides nothing");
});
test("text the editor cannot copy faithfully stays in the background", () => {
  for (const [label, steps] of [
    ["leaning", write("Leaning", 50, 700, { matrix: [1, 0, 0.4, 1] })], ["mirrored", write("Mirror", 250, 700, { matrix: [-1, 0, 0, 1] })],
    ["drawn letters", write("Marks", 50, 700, { font: "t3" })], ["right to left", write("שלום", 50, 700)], ["no meaning", write("", 50, 700)],
    ["pattern color", [["setFillColorN", "pattern"], ...write("Pattern", 50, 700).filter(([name]) => name !== "setFillRGBColor")]],
  ]) {
    const parts = page(...steps);
    assert.deepEqual([parts.pieces.length, parts.fixedText], [0, 1], label);
  }
  const hidden = page(["setTextRenderingMode", 3], ...write("Words under a scan", 50, 700));
  assert.deepEqual([hidden.pieces.length, hidden.fixedText, hidden.hiddenText], [0, 0, 1]);
});
test("pictures can be moved unless their edges are cut in a shape", () => {
  const parts = page(...picture("img", 100, 500, 200, 100));
  assert.deepEqual(parts.pictures[0].matrix, [200, 0, 0, 100, 100, 200]);
  assert.equal(parts.covered, 200 * 100 / (600 * 800));
  const cut = page(["save"], ["clip"], box(150, 500, 100, 100, "endPath"), ...picture("img", 100, 500, 200, 100), ["restore"]);
  assert.deepEqual(cut.pictures[0].clip, { left: 150, top: 200, width: 100, height: 100 });
  const triangle = ["constructPath", OPS.endPath, [new Float32Array([0, 100, 500, 1, 300, 500, 1, 200, 600, 4])], new Float32Array([100, 500, 300, 600])];
  assert.equal(page(["clip"], triangle, ...picture("img", 100, 500, 200, 100)).pictures.length, 0);
});
test("lines become paragraphs, and lists and headings stay apart", () => {
  const { pieces } = page(...write("A heading", 50, 740, { size: 24 }), ...write("The first line of a paragraph", 50, 700), ...write("goes on here", 50, 686),
    ...write("1. One", 50, 650), ...write("2. Two", 50, 636), ...write("Another column", 350, 700));
  const found = paragraphs(pieces).map(({ lines }) => lines.map((line) => line.pieces.map(({ text }) => text).join("")).join("|"));
  assert.deepEqual(found, ["A heading", "The first line of a paragraph|goes on here", "1. One", "2. Two", "Another column"]);
  const breaks = (...lines) => breaksIn(paragraphs(page(...lines.flatMap((line, index) => write(line, 50, 700 - index * 14))).pieces)[0]);
  assert.deepEqual(breaks("This line is quite full", "extraordinary words here"), [" "]);
  assert.deepEqual(breaks("Short", "but then a much longer line follows it"), ["\n"], "a line someone ended early keeps its end");
});
test("font names lead to families", () => {
  const known = ["DM Sans", "Lora", "Arial", "Times New Roman"];
  for (const [name, family] of [["ABCDEF+Lora-Bold", "Lora"], ["DMSans-Regular", "DM Sans"], ["TimesNewRomanPS-BoldMT", "Times New Roman"], ["ArialMT", "Arial"]])
    assert.equal(familyOf(name, known), family, name);
});
test("page ranges", () => {
  assert.deepEqual(pageRange("1-3, 7", 9), [1, 2, 3, 7]);
  assert.deepEqual(pageRange(" 2 ", 2), [2]);
  assert.deepEqual(pageRange("8-99", 9), [8, 9], "a range may end past the last page");
  for (const text of ["", "0", "3-1", "8-x", "two", "1,,2-"]) assert.equal(pageRange(text, 9), undefined, text);
});
test("zip files follow the format", async () => {
  const text = new TextEncoder().encode("123456789"), file = Buffer.from(await zip([{ name: "a.txt", data: text }, { name: "Über 2.png", data: new Uint8Array([1, 2]) }]).arrayBuffer());
  assert.equal(file.readUInt32LE(0), 0x04034b50);
  assert.equal(file.readUInt32LE(14), 0xcbf43926, "the well-known checksum of these digits");
  const end = file.length - 22, index = file.readUInt32LE(end + 16);
  assert.deepEqual([file.readUInt32LE(end), file.readUInt16LE(end + 10), file.readUInt32LE(index)], [0x06054b50, 2, 0x02014b50]);
  const second = index + 46 + 5, at = file.readUInt32LE(second + 42), name = file.readUInt16LE(at + 26);
  assert.equal(file.subarray(at + 30, at + 30 + name).toString(), "Über 2.png");
  assert.deepEqual([...file.subarray(at + 30 + name, at + 32 + name)], [1, 2]);
});
