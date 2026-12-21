// Checks for flowing documents and for drawing charts. These run in Node.
import test from "node:test";
import assert from "node:assert/strict";
import { chartShapes, chartSvg, parseShapes, seriesColors, ticksFor } from "../src/chart.ts";
import {
  changeBlocks, hasMark, insertBlocks, insertText, joinBackward, joinForward, lengthOf, linkAt, listNumbers, newDoc, outline, parseDoc, removeBlock, removeRange, setMarks, splitBlock, textOf,
} from "../src/doc.ts";

const asset = `asset:${"a".repeat(64)}`;
const block = (kind, ...spans) => ({ id: `${kind}-${spans[0]?.text ?? spans[0] ?? ""}`, kind, spans: spans.map((span) => typeof span === "string" ? { text: span } : span) });
const image = { id: "image", kind: "image", src: asset, width: 100, height: 50, size: 100 };
const at = (index, offset) => ({ block: index, offset }), range = (a, b, c, d) => ({ from: at(a, b), to: at(c, d) }), caret = (a, b) => range(a, b, a, b);
const look = (blocks) => blocks.map((item) => item.spans ? `${item.kind}:${textOf(item)}` : item.kind);

test("typing keeps the look of the word it continues", () => {
  const blocks = [block("text", "plain ", { text: "bold", b: true })];
  assert.deepEqual(insertText(blocks, caret(0, 10), "er").blocks[0].spans, [{ text: "plain " }, { text: "bolder", b: true }]);
  assert.deepEqual(insertText(blocks, caret(0, 6), "x").blocks[0].spans[0], { text: "plain x" });
  assert.deepEqual(insertText(blocks, caret(0, 10), "!", {}).blocks[0].spans.at(-1), { text: "!" });
  const linked = [block("text", { text: "site", link: "example.com" })];
  assert.deepEqual(insertText(linked, caret(0, 4), " x").blocks[0].spans, [{ text: "site", link: "example.com" }, { text: " x" }], "a link stops at its end");
  assert.deepEqual(insertText(linked, caret(0, 2), "x").blocks[0].spans, [{ text: "sixte", link: "example.com" }]);
  const replaced = insertText([block("h1", "One"), block("text", "Two")], range(0, 1, 1, 1), "-");
  assert.deepEqual([look(replaced.blocks), replaced.at], [["h1:O-wo"], at(0, 2)]);
});
test("removing a selection joins what is left, whichever way it was made", () => {
  const blocks = [block("h1", "Heading"), image, block("text", "Some words")];
  assert.deepEqual(look(removeRange(blocks, range(2, 5, 0, 4)).blocks), ["h1:Headwords"]);
  assert.deepEqual(look(removeRange(blocks, range(0, 0, 2, 5)).blocks), ["text:words"]);
  assert.deepEqual(look(removeRange(blocks, range(0, 0, 2, 10)).blocks), ["h1:"]);
  assert.equal(removeRange(blocks, caret(0, 3)).blocks, blocks);
});
test("Enter, Backspace, and Delete behave as in other editors", () => {
  const enter = (blocks, index, offset) => { const result = splitBlock(blocks, caret(index, offset)); return [look(result.blocks), result.at.block]; };
  assert.deepEqual(enter([block("h1", "Head")], 0, 4), [["h1:Head", "text:"], 1]);
  assert.deepEqual(enter([block("h1", "Head")], 0, 2), [["h1:He", "h1:ad"], 1]);
  assert.deepEqual(enter([block("h1", "Head")], 0, 0), [["text:", "h1:Head"], 1]);
  assert.deepEqual(enter([block("bullet", "One")], 0, 3), [["bullet:One", "bullet:"], 1]);
  assert.deepEqual(enter([block("bullet", "One"), block("bullet")], 1, 0), [["bullet:One", "text:"], 1], "an empty item ends the list");
  assert.notEqual(splitBlock([block("text", "ab")], caret(0, 1)).blocks[0].id, splitBlock([block("text", "ab")], caret(0, 1)).blocks[1].id);
  const back = (blocks, index) => { const result = joinBackward(blocks, at(index, 0)); return [look(result.blocks), result.at]; };
  assert.deepEqual(back([block("text", "a"), block("bullet", "b")], 1), [["text:a", "text:b"], at(1, 0)]);
  assert.deepEqual(back([block("text", "a"), block("text", "b")], 1), [["text:ab"], at(0, 1)]);
  assert.deepEqual(back([image, block("text", "b")], 1), [["text:b"], at(0, 0)]);
  assert.deepEqual(back([block("text", "b")], 0), [["text:b"], at(0, 0)]);
  assert.deepEqual(look(joinForward([block("h1", "a"), block("text", "b")], at(0, 1)).blocks), ["h1:ab"]);
  assert.deepEqual(look(joinForward([block("h1", "a"), image], at(0, 1)).blocks), ["h1:a"]);
  assert.deepEqual(look(removeBlock([block("text", "a"), image], 1).blocks), ["text:a"]);
});
test("Enter after a title moves to the empty paragraph under it", () => {
  const { blocks } = newDoc(), typed = insertText(blocks, caret(0, 0), "Title"), next = splitBlock(typed.blocks, caret(0, 5));
  assert.deepEqual([next.blocks.length, next.at], [2, { block: 1, offset: 0 }]);
});
test("styles reach across blocks and switch off again", () => {
  const blocks = [block("text", "one two"), image, block("text", "three")], selected = range(0, 4, 2, 2);
  assert.equal(hasMark(blocks, selected, "b"), false);
  const bold = setMarks(blocks, selected, { b: true });
  assert.ok(hasMark(bold, selected, "b") && !hasMark(bold, range(0, 0, 2, 2), "b"));
  assert.deepEqual([bold[0].spans, bold[2].spans], [[{ text: "one " }, { text: "two", b: true }], [{ text: "th", b: true }, { text: "ree" }]]);
  assert.deepEqual(setMarks(bold, selected, { b: undefined }).map(({ spans }) => spans), blocks.map(({ spans }) => spans));
  const linked = setMarks(blocks, range(0, 4, 0, 7), { link: "example.com" });
  assert.deepEqual(linkAt(linked, at(0, 5)), { link: "example.com", range: range(0, 4, 0, 7) });
  assert.equal(linkAt(linked, at(0, 1)), undefined);
  const centered = changeBlocks(blocks, selected, { kind: "h2", align: "center" });
  assert.deepEqual(centered.map(({ kind, align }) => [kind, align]), [["h2", "center"], ["image", undefined], ["h2", "center"]]);
  assert.ok(!("align" in changeBlocks(centered, selected, { align: undefined })[0]));
});
test("pasted blocks land inside the text, and typing continues after them", () => {
  const blocks = [block("text", "before after")];
  const one = insertBlocks(blocks, caret(0, 7), [block("h1", "new ")]);
  assert.deepEqual([look(one.blocks), one.at], [["text:before new after"], at(0, 11)]);
  const many = insertBlocks(blocks, caret(0, 7), [block("h1", "A"), block("bullet", "B")]);
  assert.deepEqual([look(many.blocks), many.at], [["text:before ", "h1:A", "bullet:B", "text:after"], at(2, 1)]);
  const picture = insertBlocks([block("text")], caret(0, 0), [image]);
  assert.deepEqual([look(picture.blocks), picture.at], [["image", "text:"], at(1, 0)]);
  const split = insertBlocks(blocks, caret(0, 7), [{ id: "b", kind: "break" }]);
  assert.deepEqual([look(split.blocks), split.at], [["text:before ", "break", "text:after"], at(2, 0)]);
  assert.equal(new Set(insertBlocks(blocks, caret(0, lengthOf(blocks[0])), [{ id: "b", kind: "break" }]).blocks.map(({ id }) => id)).size, insertBlocks(blocks, caret(0, lengthOf(blocks[0])), [{ id: "b", kind: "break" }]).blocks.length, "no block shares an ID");
  assert.equal(new Set(insertBlocks([image, block("text")], caret(0, 0), [image]).blocks.map(({ id }) => id)).size, 3);
});
test("numbers count each list from one, and the outline lists headings", () => {
  const blocks = ["number", "number", "text", "number"].map((kind, index) => ({ id: String(index), kind, spans: [] }));
  assert.deepEqual([...listNumbers(blocks)], [["0", 1], ["1", 2], ["3", 1]]);
  assert.deepEqual(outline([block("title", "T"), block("text", "x"), block("h1", " "), block("h2", "S")]).map(({ index }) => index), [0, 3]);
});
test("saved documents are checked", () => {
  const { look: plain } = newDoc();
  const parsed = parseDoc({ look: { heading: 5, ink: "red", size: 400, margin: "huge" }, blocks: [
    { id: "a", kind: "text", spans: [{ text: "x", link: "javascript:alert(1)", b: 1 }, { text: "y" }, 7] }, { id: "a", kind: "image", src: asset, width: 10, height: 5, size: 900, alt: "Alt" },
    { id: "c", kind: "chart", sheet: "s", chart: "c", width: 10, height: 10, shapes: [{ t: "path", d: "M 0 0 L 1 1", fill: "url(x)" }, { t: "rect", x: 0, y: 0, w: 1, h: 1, fill: "#ffffff" }] },
  ] });
  assert.deepEqual(parsed.look, { ...plain, size: 28 });
  assert.deepEqual(parsed.blocks[0].spans, [{ text: "xy" }]);
  assert.deepEqual([parsed.blocks[1].size, parsed.blocks[2].shapes.length, parsed.blocks[3].kind], [100, 1, "text"]);
  assert.notEqual(parsed.blocks[1].id, "a");
  for (const bad of [null, { blocks: 5 }, { blocks: [{ kind: "script" }] }, { blocks: [{ kind: "image", src: "https://x.test/a.png", width: 1, height: 1 }] }]) assert.throws(() => parseDoc(bad));
});

const data = (values, names = ["Visits"]) => ({ labels: values[0].map((_, index) => `L${index + 1}`), series: values.map((list, index) => ({ name: names[index] ?? `S${index}`, values: list })) });
const texts = (shapes) => shapes.filter(({ t }) => t === "text").map(({ text }) => text);
test("axes use round numbers and bars always start at zero", () => {
  assert.deepEqual(ticksFor([3, 97], true), [0, 25, 50, 75, 100]);
  assert.deepEqual(ticksFor([-12, 30], true), [-20, 0, 20, 40]);
  assert.deepEqual(ticksFor([0.1, 0.3], true), [0, 0.1, 0.2, 0.3]);
  for (const same of [[0], [5], [-5]]) { const ticks = ticksFor(same, true); assert.ok(ticks.length > 1 && ticks.includes(0) && ticks[0] <= same[0] && ticks.at(-1) >= same[0], String(ticks)); }
  const bars = chartShapes("bar", "", data([[90, 100]]));
  assert.ok(texts(bars).includes("0"));
});
test("charts say what they leave out and stay readable without color", () => {
  const long = data([Array.from({ length: 1000 }, (_, index) => index + 1)]);
  assert.ok(texts(chartShapes("bar", "Big", long)).some((text) => text === "Shows the first 60 of 1,000 rows"));
  const two = chartShapes("line", "Two", data([[1, 2], [2, null]], ["North", "South"]));
  assert.ok(["North", "South"].every((name) => texts(two).includes(name)), "a legend names each line");
  assert.ok(!texts(chartShapes("bar", "One", data([[1, 2]]))).includes("Visits"), "one series needs no legend");
  const pie = chartShapes("pie", "Share", data([[50, 20, 10, 8, 5, 4, 3]]));
  assert.ok(texts(pie).includes("Other (2)") && texts(pie).includes("50%") && texts(pie).includes("7.0%"));
  assert.equal(pie.filter(({ tip }) => tip).length, 6);
  for (const kind of ["bar", "line", "pie"]) {
    assert.deepEqual(texts(chartShapes(kind, "", undefined)), ["No numbers to show"]);
    for (const values of [[[0, 0]], [[-3, 5, null]], [[1e12, 2]], [[0.0001]], [[7]]]) {
      const shapes = chartShapes(kind, "T", data(values));
      assert.doesNotMatch(JSON.stringify(shapes), /null|NaN|Infinity/, `${kind} ${values}`);
      assert.deepEqual(parseShapes(shapes), shapes, "every shape survives saving");
    }
  }
  assert.equal(seriesColors.length, 6);
  assert.match(chartSvg(chartShapes("bar", "<b>", data([[1]])), 'a"b'), /aria-label="a&#34;b".*&#60;b&#62;/s);
});
