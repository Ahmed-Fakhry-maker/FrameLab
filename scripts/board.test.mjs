// Checks for whiteboard rules: connectors, sections, and turning a board into a page. These run in Node.
import test from "node:test";
import assert from "node:assert/strict";
import { belongs, boardBounds, boardPage, connectorPath, layerBox, printable, sectionsIn } from "../src/board.ts";
import { snapBounds } from "../src/geometry.ts";
import { normalizeCanvas, parseProject, refreshIds } from "../src/schema.ts";
import { playable } from "../src/slides.ts";

const note = (id, left, top, values = {}) => ({ type: "Textbox", id, text: id, left, top, width: 200, height: 200, panel: { kind: "note", height: 200 }, ...values });
const section = (id, left, top, width, height) => note(id, left, top, { width, height, panel: { kind: "section", height } });
const link = (id, from, to) => ({ type: "Path", id, path: [], left: 0, top: 0, width: 1, height: 1, connector: { from, to } });
const board = (objects) => ({ id: "b", name: "Board", type: "board", width: 1920, height: 1080, json: JSON.stringify({ background: "#f4f5f1", objects }) });
const objects = (page) => JSON.parse(page.json).objects;
const box = (left, top, width = 100, height = 100) => ({ left, top, width, height });

test("connectors leave the facing sides and point at the other layer", () => {
  assert.match(connectorPath(box(0, 0), box(300, 0), {}), /^M 105 50 C 200 50 200 50 295 50 M .* L 295 50 L /);
  assert.match(connectorPath(box(300, 0), box(0, 0), { ends: "none" }), /^M 295 50 C 200 50 200 50 105 50$/);
  assert.match(connectorPath(box(0, 0), box(0, 300), { ends: "none" }), /^M 50 105 C 50 200 50 200 50 295$/);
  assert.equal(connectorPath(box(0, 0), box(300, 0), { shape: "straight", ends: "none" }), "M 105 50 L 295 50");
  assert.equal(connectorPath(box(0, 0), box(300, 0), { shape: "straight", ends: "both" }).match(/M/g).length, 3);
  for (const other of [box(0, 0), box(10, 5), box(-20, 30, 400, 400)]) for (const shape of [undefined, "straight"])
    assert.doesNotMatch(connectorPath(box(0, 0), other, { shape }), /NaN|Infinity/, "overlapping layers still give a line");
});

test("a section holds what has its middle inside, and only whole sections", () => {
  assert.ok(belongs(box(0, 0, 500, 500), box(380, 0, 200, 200), false));
  assert.ok(!belongs(box(0, 0, 500, 500), box(420, 0, 200, 200), false));
  assert.ok(!belongs(box(100, 100, 300, 300), box(0, 0, 500, 500), true), "the section around it is not part of it");
});

test("a board becomes a page that fits it, wherever it is", () => {
  const far = board([note("a", -50_000, 70_000), note("b", -49_000, 70_500)]);
  const page = boardPage(far);
  assert.deepEqual([page.type, page.width, page.height], ["artboard", 1320, 820]);
  assert.deepEqual(objects(page).map(({ left, top }) => [left, top]), [[60, 60], [1060, 560]]);
  assert.deepEqual(boardBounds(far), { left: -50_000, top: 70_000, width: 1200, height: 700 });
  const huge = boardPage(board([note("a", 0, 0), note("b", 99_680, 0)]));
  assert.deepEqual([huge.width, huge.height], [8000, 26]);
  assert.ok(Math.abs(objects(huge)[1].scaleX - 0.08) < 0.001);
  assert.deepEqual([boardPage(board([])).width, boardPage(board([])).height], [2040, 1200]);
  const slide = { ...far, type: "slide" };
  assert.equal(printable(slide), slide, "other pages are left alone");
  const { left, top, width, height } = layerBox({ type: "Rect", left: 100, top: 100, width: 200, height: 100, angle: 90 });
  assert.deepEqual([left, top, width, height].map(Math.round), [0, 100, 100, 200]);
});

test("a section's page leaves out neighbors and connectors that lead away", () => {
  const source = board([
    section("outer", -100, -100, 2000, 1000), section("plan", 0, 0, 800, 400), note("in", 50, 100), { type: "Group", id: "g", left: 400, top: 100, width: 200, height: 200, objects: [note("deep", 0, 0)] },
    note("out", 1000, 0), note("edge", 750, 0), link("kept", "in", "deep"), link("gone", "in", "out"),
  ]);
  const page = boardPage(source, "plan");
  assert.deepEqual(objects(page).map(({ id }) => id), ["plan", "in", "g", "kept"]);
  assert.deepEqual([page.name, page.width, page.height], ["plan", 800, 400]);
  assert.deepEqual(sectionsIn(source).map(({ id }) => id), ["outer", "plan"]);
  assert.equal(objects(source).length, 8);
});

test("boards are saved, checked, and kept out of presentations", () => {
  const source = { ...board([note("a", 90_000, -90_000), link("l", "a", "a")]) };
  const { pages } = parseProject({ version: 2, name: "P", activeId: "b", pages: [source] });
  assert.equal(pages[0].type, "board");
  assert.equal(objects(pages[0])[0].left, 90_000, "positions past the artboard limit are kept");
  assert.equal(playable(pages).length, 0);
  const { json } = normalizeCanvas(JSON.stringify({ objects: [
    note("a", 0, 0, { panel: { kind: "poster", height: 10 } }), note("b", 0, 0, { panel: { kind: "note", height: -5 } }),
    { ...link("c", "a", "b"), connector: { from: "a", to: 7 } }, { ...link("d", "a", "b"), connector: { from: "a", to: "b", shape: "wavy", ends: "both" } },
  ] }));
  assert.deepEqual(JSON.parse(json).objects.map(({ panel, connector }) => panel ?? connector), [undefined, undefined, undefined, { from: "a", to: "b", ends: "both" }]);
});

test("copied connectors lead to the copied notes", () => {
  const { json, ids } = refreshIds(board([note("a", 0, 0), note("b", 300, 0), link("l", "a", "b")]).json);
  const copy = JSON.parse(json).objects;
  assert.deepEqual(copy[2].connector, { from: ids.get("a"), to: ids.get("b") });
  assert.deepEqual(copy[2].connector, { from: copy[0].id, to: copy[1].id });
});

test("notes snap to each other, not to edges a board does not have", () => {
  assert.equal(snapBounds(box(3, 900), [], null, 6).x, 0);
  assert.equal(snapBounds(box(3, 900), [], { width: 500, height: 2000 }, 6).x, -3);
  assert.equal(snapBounds(box(3, 900), [box(0, 0)], null, 6).x, -3);
});
