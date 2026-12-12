import assert from "node:assert/strict";
import { snapBounds, dropPoint } from "../src/geometry.ts";
const board = { width: 1000, height: 800 };
const box = (left, top, width = 60, height = 80) => ({ left, top, width, height });
const snap = (moving, others = [], tolerance = 6) => snapBounds(moving, others, board, tolerance);

assert.equal(snap(box(3, 150)).x, -3, "left artboard edge");
assert.equal(snap(box(936, 150)).x, 4, "right artboard edge");
assert.equal(snap(box(468, 150)).x, 2, "artboard center");
assert.equal(snap(box(123, 400), [box(120, 100)]).x, -3, "object left edges");
assert.equal(snap(box(144, 400, 40), [box(120, 100)]).x, -4, "object right edges");
assert.equal(snap(box(132, 400, 40), [box(120, 100)]).x, -2, "object centers");
assert.equal(snap(box(235, 400), [box(120, 100, 110)]).x, -5, "adjacent object edges");
assert.equal(snap(box(180, 397), [box(120, 200, 50, 200)]).y, 3, "vertical object edges");
assert.equal(snap(box(447, 103), [box(50, 100), box(250, 100)]).x, 3, "repeated horizontal gap");
const between = snap(box(247, 100), [box(50, 100), box(450, 100)]);
assert.equal(between.x, 3, "equal spacing between neighbors");
assert.deepEqual(between.guides.filter((g) => g.label).map((g) => g.label), ["140", "140"]);
assert.equal(snap(box(53, 100), [box(250, 100), box(450, 100)]).x, -3, "spacing before neighbors");
assert.equal(snap(box(100, 447), [box(100, 50, 80, 60), box(100, 250, 80, 60)]).y, 3, "vertical equal spacing");
assert.equal(snap(box(447, 500), [box(50, 100), box(250, 100)]).x, 0, "unrelated rows do not offer gaps");
assert.equal(snap(box(17, 150), [], 6 / 0.25).x, -17, "screen tolerance at low zoom");
assert.equal(snap(box(4, 150), [], 6 / 2).x, 0, "screen tolerance at high zoom");
assert.equal(snap(box(91, 150), [box(90, 250), box(95, 350)]).x, -1, "nearest alignment wins");

for (const scale of [0.25, 0.78, 1, 2.5]) {
  const point = dropPoint({ x: 137 + 123 * scale, y: -92 + 246 * scale },
    { left: 137, top: -92, width: 540 * scale, height: 700 * scale }, { width: 540, height: 700 });
  assert.ok(Math.abs(point.x - 123) < 1e-9 && Math.abs(point.y - 246) < 1e-9, "drop coordinates with zoom and pan");
}
console.log("20 geometry checks passed.");
