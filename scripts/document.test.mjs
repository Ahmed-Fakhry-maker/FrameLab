// Checks for the saved format, migration, history, and brand rules. These run in Node.
import fs from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { HISTORY_LIMIT, MERGE_WINDOW, record, startHistory, step } from "../src/history.ts";
import {
  assetsIn, migrateV1, normalizeCanvas, paletteRoles, parseAdjust, parseBundle, parseCutout, parseKit, parseProject, parseRetouch, PATCH_LIMIT, projectAssets, refreshIds, walkLayers,
} from "../src/schema.ts";
import { packProject, PROJECT_FILE_LIMIT, ProjectFileError } from "../src/bundle.ts";
import { adjustKeys, adjustPixels, isNeutral, moveCrop, photoPresets, resizeCrop, sharpenRadius, shapeCrop } from "../src/photo.ts";
import { edgeColors, findSubject, KEEP, refineSubject, REMOVE, splitGrid } from "../src/cutout.ts";
import { erase, fillHole } from "../src/erase.ts";
import { cutouts, erasures, judge } from "./photo-fixtures.mjs";
import { applyKit, contrast, markManual, replaceFonts } from "../src/brand.ts";
import { fitAxis } from "../src/layout.ts";
import { layersBelow, linkAddress, paperOf, paperSizes, POINTS, readingOrder } from "../src/paper.ts";
import { checkTemplates } from "./check-templates.mjs";

const fixtures = fs.readdirSync("fixtures/v1").filter((name) => name.endsWith(".framelab"));
const open = (name) => JSON.parse(fs.readFileSync(`fixtures/v1/${name}`, "utf8"));
const memory = () => {
  const files = new Map();
  return {
    files,
    store: async (data) => {
      const id = createHash("sha256").update(data).digest("hex");
      files.set(id, data);
      return id;
    },
  };
};
const rect = (values) => ({ type: "Rect", width: 10, height: 10, fill: "#111111", ...values });
const page = (objects, values = {}) => ({
  id: "page", name: "Page", type: "artboard", width: 100, height: 100,
  json: JSON.stringify({ objects, background: "#ffffff" }), ...values,
});
const project = (pages) => ({ version: 2, name: "Project", activeId: pages[0].id, pages });
const objects = (value) => JSON.parse(value.json).objects;
const kit = (name, color, logos = []) => ({
  id: name, name, colors: Object.fromEntries(paletteRoles.map((role, index) => [role, `#${color}${index}`])),
  fonts: { heading: `${name} Heading`, body: `${name} Body` }, logos,
});

for (const name of fixtures) test(`version 1 file ${name} upgrades without losing anything`, async () => {
  const source = open(name), before = JSON.stringify(source);
  const { files, store } = memory();
  const upgraded = await migrateV1(source, store);
  assert.equal(JSON.stringify(source), before, "the original is not modified");
  assert.equal(upgraded.version, 2);
  assert.equal(upgraded.activeId, source.activeId);
  assert.equal(upgraded.pages.length, source.pages.length);
  for (const [index, saved] of upgraded.pages.entries()) {
    const old = source.pages[index];
    assert.deepEqual([saved.id, saved.name, saved.width, saved.height], [old.id, old.name, old.width, old.height]);
    assert.ok(!("thumbnail" in saved), "previews are no longer saved");
    if (!old.json) { assert.equal(saved.json, null); continue; }
    assert.ok(!saved.json.includes("data:image"), "media moved out of the design");
    const was = [], is = [];
    walkLayers(JSON.parse(old.json).objects, (layer) => was.push(layer));
    walkLayers(JSON.parse(saved.json).objects, (layer) => is.push(layer));
    assert.equal(is.length, was.length);
    is.forEach((layer, at) => {
      const { id, src, objects: _, ...rest } = layer;
      const { id: oldId, src: oldSrc, objects: __, ...oldRest } = was[at];
      assert.deepEqual(rest, oldRest, "styling is unchanged");
      assert.ok(id && (!oldId || id === oldId || was.filter((other) => other.id === oldId).length > 1));
      if (oldSrc?.startsWith("data:")) assert.equal(files.get(src.slice(6)), oldSrc, "media is identical");
    });
    const ids = is.map(({ id }) => id);
    assert.equal(new Set(ids).size, ids.length, "IDs are unique");
  }
  assert.deepEqual(parseProject(JSON.parse(JSON.stringify(upgraded))), upgraded, "the upgraded copy reopens");
});

test("an interrupted upgrade leaves the original readable", async () => {
  const source = open("uploaded-images.framelab"), before = JSON.stringify(source);
  let calls = 0;
  await assert.rejects(migrateV1(source, async () => { if (++calls > 0) throw new Error("closed"); }));
  assert.equal(JSON.stringify(source), before);
  const { files, store } = memory();
  const upgraded = await migrateV1(source, store);
  assert.deepEqual([...projectAssets(upgraded.pages)].sort(), [...files.keys()].sort());
});

test("damaged projects are rejected", () => {
  const good = project([page([rect()])]);
  assert.ok(parseProject(good));
  for (const broken of [
    null, {}, { ...good, version: 3 }, { ...good, pages: [] }, { ...good, activeId: "none" },
    { ...good, pages: [good.pages[0], good.pages[0]] }, { ...good, pages: [{ ...good.pages[0], width: 9000 }] },
    { ...good, pages: [page([{ type: "Script" }])] }, { ...good, pages: [{ ...good.pages[0], json: "{" }] },
  ]) assert.throws(() => parseProject(broken));
});

test("layers get unique stable IDs and only valid metadata", () => {
  const source = JSON.stringify({ objects: [
    rect({ id: "a" }), rect({ id: "a" }), rect(),
    { type: "Group", id: "g", objects: [rect({ id: "a", brand: { color: "primary", manual: ["color", "junk"], x: 1 } })] },
    rect({ id: "b", brand: { color: "loud" }, layout: { h: "left", minFont: -4, focal: { x: 0.2, y: 3 } } }),
  ] });
  const first = normalizeCanvas(source);
  const ids = [];
  walkLayers(first.canvas.objects, (layer) => ids.push(layer.id));
  assert.equal(new Set(ids).size, 6);
  assert.deepEqual(first.canvas.objects[3].objects[0].brand, { color: "primary", manual: ["color"] });
  assert.equal(first.canvas.objects[4].brand, undefined);
  assert.deepEqual(first.canvas.objects[4].layout, { h: "left" });
  assert.equal(normalizeCanvas(first.json).json, first.json, "a clean canvas is not rewritten");
  const copy = refreshIds(first.json);
  assert.equal(copy.ids.size, 6);
  assert.ok(ids.every((id) => !copy.json.includes(`"id":"${id}"`)));
});

test("downloads reject media that is not an image", () => {
  const id = "a".repeat(64);
  const value = { ...project([page([{ type: "Image", src: `asset:${id}` }])]), assets: { [id]: "data:image/png;base64,AAAA" } };
  assert.deepEqual(Object.keys(parseBundle(value).assets), [id]);
  assert.deepEqual(assetsIn(value.pages[0].json), [id]);
  assert.throws(() => parseBundle({ ...value, assets: { [id]: "javascript:alert(1)" } }));
  assert.throws(() => parseBundle({ ...value, assets: { short: "data:image/png;base64,AAAA" } }));
});

test("history makes one step per action and shares unchanged artboards", () => {
  const a = page([rect()], { id: "a" }), b = page([rect()], { id: "b" });
  const snapshot = (pages, activeId = "a") => ({ name: "P", pages, activeId });
  let history = startHistory(snapshot([a, b]));
  const same = record(history, snapshot([{ ...a }, b], "b"), null, 0);
  assert.equal(same, history, "selecting another artboard is not an edit");
  const edit = (fill) => ({ ...a, json: JSON.stringify({ objects: [rect({ fill })] }) });
  history = record(history, snapshot([edit("#1"), b]), "fill", 1000);
  history = record(history, snapshot([edit("#2"), b]), "fill", 1000 + MERGE_WINDOW - 1);
  assert.equal(history.entries.length, 2, "a slider drag is one step");
  history = record(history, snapshot([edit("#3"), b]), "fill", 5000);
  assert.equal(history.entries.length, 3);
  assert.equal(history.entries[0].pages[1], history.entries[2].pages[1]);
  const back = step(history, -1, "b");
  assert.equal(back.snapshot.activeId, "b", "undo stays on the current artboard");
  assert.equal(back.snapshot.pages[0].json, edit("#2").json);
  const forked = record(back.history, snapshot([edit("#4"), b]), null, 6000);
  assert.equal(step(forked, 1, "a"), null, "a new edit clears redo");
  for (let i = 0; i < 100; i++) history = record(history, snapshot([edit(`#x${i}`), b]), null, i);
  assert.equal(history.entries.length, HISTORY_LIMIT);
});

test("switching kits restyles linked layers and keeps manual exceptions", () => {
  const start = page([
    rect({ id: "panel", brand: { color: "primary" } }),
    { type: "Textbox", id: "title", fill: "#000000", fontFamily: "Lora", brand: { color: "text", font: "heading" } },
    { type: "Group", id: "icon", objects: [{ type: "Path", id: "p", fill: null, stroke: "#000000" }], brand: { color: "accent" } },
    rect({ id: "mine", fill: "#ff00ff", brand: { color: "accent", manual: ["color"] } }),
    rect({ id: "plain" }),
  ], { meta: { background: { color: "background" } } });
  const one = kit("One", "a0000"), two = kit("Two", "b0000");
  const first = applyKit(start, one);
  const [panel, title, icon, mine, plain] = objects(first.page);
  assert.equal(panel.fill, one.colors.primary);
  assert.deepEqual([title.fill, title.fontFamily], [one.colors.text, "One Heading"]);
  assert.equal(icon.objects[0].stroke, one.colors.accent);
  assert.deepEqual([mine.fill, plain.fill], ["#ff00ff", "#111111"]);
  assert.equal(JSON.parse(first.page.json).background, one.colors.background);
  assert.equal(first.skipped, 1);
  assert.equal(applyKit(first.page, one).changed, 0, "applying the same kit twice changes nothing");
  assert.equal(applyKit(applyKit(first.page, two).page, one).page.json, first.page.json, "switching there and back is exact");
  const all = applyKit(start, two, { includeManual: true });
  assert.equal(objects(all.page)[3].fill, two.colors.accent);
  assert.equal(objects(all.page)[3].brand.manual, undefined);
  const some = applyKit(start, two, { objectIds: new Set(["title"]) });
  assert.equal(objects(some.page)[0].fill, "#111111");
  assert.equal(objects(some.page)[1].fill, two.colors.text);
  assert.equal(JSON.parse(some.page.json).background, "#ffffff", "a selection never changes the background");
});

test("logos keep their reserved space through kits with different shapes", () => {
  const logo = (assetId, width, height) => ({ assetId: assetId.repeat(64), name: "Logo", width, height });
  const start = page([{
    type: "Image", id: "logo", src: `asset:${"f".repeat(64)}`, left: 800, top: 40, width: 100, height: 100,
    scaleX: 1, scaleY: 1, angle: 0, brand: { logo: true }, layout: { h: "right", v: "top" },
  }]);
  const wide = kit("Wide", "a0000", [logo("a", 400, 100)]), square = kit("Square", "b0000", [logo("b", 50, 50)]);
  const first = applyKit(start, wide).page, [shown] = objects(first);
  assert.deepEqual([shown.width * shown.scaleX, shown.height * shown.scaleY], [100, 25]);
  assert.equal(shown.left + shown.width * shown.scaleX, 900, "stays on the right edge");
  const [back] = objects(applyKit(first, square).page);
  assert.deepEqual([back.left, back.top, back.width * back.scaleX], [800, 40, 100], "returns to full size");
  const [gone] = objects(applyKit(start, kit("None", "c0000")).page);
  assert.equal(gone.src, objects(start)[0].src, "a kit without a logo leaves the current one");
});

test("brand helpers", () => {
  assert.deepEqual(markManual({ color: "text" }, "color"), { color: "text", manual: ["color"] });
  assert.deepEqual(markManual({ color: "text" }, "font"), { color: "text" });
  assert.ok(Math.abs(contrast("#000000", "#ffffff") - 21) < 1e-9);
  const pages = replaceFonts([page([{ type: "Textbox", fontFamily: "Gone", styles: [{ style: { fontFamily: "Gone" } }] }]),
    page([rect()], { id: "other" })], { Gone: "Lora" });
  assert.ok(!pages[0].json.includes("Gone"));
  const valid = kit("Valid", "a0000");
  assert.ok(parseKit(valid));
  assert.throws(() => parseKit({ ...valid, colors: { ...valid.colors, text: "red" } }));
  assert.throws(() => parseKit({ ...valid, fonts: { heading: "Lora", body: " " } }));
});

test("growing text moves only what is under it", () => {
  const at = (left, top, width, height = 20) => ({ left, top, width, height });
  // 0 job, 1 its dates, 2 its bullets, 3 next job, 4 next dates, 5 sidebar, 6 panel behind everything, 7 above.
  const boxes = [at(300, 100, 300), at(620, 100, 100), at(300, 122, 420, 60), at(300, 195, 300), at(620, 195, 100), at(20, 195, 200), at(0, 0, 800, 1100), at(300, 60, 420)];
  assert.deepEqual(layersBelow(boxes, 2).sort(), [3, 4]);
  assert.deepEqual(layersBelow(boxes, 0).sort(), [2, 3, 4], "the next dates follow through the bullets");
  assert.deepEqual(layersBelow(boxes, 5), []);
});

test("lists and page settings are saved, and unknown values are dropped", () => {
  const clean = (value) => JSON.parse(normalizeCanvas(JSON.stringify({ objects: [{ type: "Textbox", id: "a", text: "One", list: value }] })).json).objects[0].list;
  assert.deepEqual([clean("bullet"), clean("number"), clean("<b>"), clean(4)], ["bullet", "number", undefined, undefined]);
  const meta = (flow) => parseProject(project([page([], { meta: { flow } })])).pages[0].meta;
  assert.deepEqual([meta(false), meta(true), meta("no")], [{ flow: false }, undefined, undefined]);
});

test("the template library is complete", () => {
  const { count, problems } = checkTemplates();
  assert.deepEqual(problems, []);
  assert.ok(count >= 70);
});

test("resizing keeps edges aligned and gives spare room to empty areas", () => {
  // A 100 px square becomes 100 × 200: two objects keep their size and the large gap grows most.
  const { map, fits } = fitAxis({ from: 100, to: 200, scale: 1, edges: [50],
    covers: [{ start: 10, end: 20, need: 10 }, { start: 80, end: 90, need: 10 }] });
  assert.ok(fits);
  assert.ok(Math.abs(map(20) - map(10) - 10) < 1e-9 && Math.abs(map(90) - map(80) - 10) < 1e-9);
  assert.equal(map(0), 0);
  assert.ok(Math.abs(map(100) - 200) < 1e-9);
  assert.ok(map(80) - map(20) > 110, "the middle takes most of the room");
  let last = -1;
  for (let at = 0; at <= 100; at += 0.5) { const now = map(at); assert.ok(now >= last, "order is kept"); last = now; }
  assert.equal(map(-5), -5);
  const tight = fitAxis({ from: 100, to: 40, scale: 1, edges: [], covers: [{ start: 10, end: 90, need: 80 }] });
  assert.equal(tight.fits, false);
  assert.ok(Math.abs(tight.map(100) - 40) < 1e-9, "a design that cannot fit is still contained");
});

test("project files stay within the limit and reopen, splitting only when they must", async () => {
  const media = (digit, length) => [digit.repeat(64), `data:image/png;base64,${"A".repeat(length)}`];
  const board = (id, digit, values) => page([{ type: "Image", id: `${id}-picture`, src: `asset:${digit.repeat(64)}` }], { id, name: `Board ${id}`, ...values });
  const brand = kit("k", "12345", [{ assetId: "d".repeat(64), name: "Logo", width: 10, height: 10 }]);
  const source = { name: "Größe ✓", activeId: "two", pages: [board("one", "a"), board("two", "b", { meta: { kitId: "k" } }), board("three", "c")] };
  const assets = Object.fromEntries([media("a", 4000), media("b", 4000), media("c", 4000), media("d", 400)]);
  const pack = (limit) => packProject(source, assets, [brand], limit);
  const load = async (file) => parseBundle(JSON.parse(await file.text()));

  const [whole] = pack();
  const opened = await load(whole);
  assert.deepEqual(opened.project, { version: 2, ...source });
  assert.deepEqual(opened.assets, assets);
  assert.equal(opened.brandKits.length, 1);
  assert.equal(pack(whole.size).length, 1, "exactly at the limit is one file");

  for (const limit of [whole.size - 1, 10000, 6000]) {
    const files = pack(limit);
    assert.ok(files.length > 1 && files.every((file) => file.size <= limit));
    const parts = await Promise.all(files.map(load));
    assert.deepEqual(parts.flatMap(({ project: { pages } }) => pages), source.pages, "every artboard, in order");
    for (const part of parts) for (const id of projectAssets(part.project.pages)) assert.equal(part.assets[id], assets[id]);
    const branded = parts.find(({ project: { pages } }) => pages.some(({ id }) => id === "two"));
    assert.ok(branded.assets["d".repeat(64)] && branded.project.activeId === "two", "the kit and its logo follow the artboard");
  }
  assert.throws(() => pack(3000), (error) => error instanceof ProjectFileError && error.message.includes("Board one"));
  const long = packProject({ ...source, name: "n".repeat(100) }, assets, [brand], whole.size - 1);
  for (const file of long) await load(file);
  assert.equal(PROJECT_FILE_LIMIT, 200 * 1024 * 1024);
});

test("photo recipes adjust pixels the same way in one pass or in strips", () => {
  const width = 24, height = 30, data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i++) data[i] = i % 4 === 3 ? (i % 52 === 3 ? 0 : 255) : (i * 7919) % 256;
  const visible = (pixels, check) => { for (let i = 0; i < pixels.length; i += 4) if (data[i + 3]) check(pixels.subarray(i, i + 4), i); };
  visible(adjustPixels(data, width, height, {}), (pixel, i) => assert.deepEqual([...pixel], [...data.subarray(i, i + 4)], "no recipe, no change"));
  visible(adjustPixels(data, width, height, { saturation: -100 }), ([r, g, b]) => assert.ok(Math.abs(r - g) <= 1 && Math.abs(g - b) <= 1));
  const total = (recipe) => adjustPixels(data, width, height, recipe).reduce((sum, value) => sum + value, 0);
  assert.ok(total({ exposure: 40 }) > total({}) && total({ exposure: -40 }) < total({}));
  const warm = adjustPixels(data, width, height, { warmth: 50 });
  visible(warm, ([r, , b], i) => assert.ok(r >= data[i] && b <= data[i + 2]));
  for (const { adjust } of photoPresets) for (const radius of [1, 3]) {
    const recipe = { ...adjust, sharpness: 60 }, whole = adjustPixels(data, width, height, recipe, radius);
    const strips = [];
    for (let y = 0; y < height; y += 7) {
      const top = Math.max(0, y - radius), end = Math.min(height, y + 7), bottom = Math.min(height, end + radius);
      strips.push(...adjustPixels(data.subarray(top * width * 4, bottom * width * 4), width, bottom - top, recipe, radius, y - top, end - top));
    }
    assert.deepEqual(strips, [...whole], "strips meet without seams");
    for (let i = 3; i < data.length; i += 4) assert.equal(whole[i], data[i], "transparency is kept");
  }
  const cutout = new Uint8ClampedArray([0, 0, 0, 0, 200, 200, 200, 255, 200, 200, 200, 255]);
  assert.equal(adjustPixels(cutout, 3, 1, { sharpness: 100 })[4], 200, "no halo beside transparency");
  assert.equal(sharpenRadius(4000), 3);
  assert.equal(sharpenRadius(4000, 0.32), 1);
});

test("photo recipes are cleaned when a project opens", () => {
  for (const { adjust } of photoPresets) assert.deepEqual(parseAdjust(adjust) ?? {}, adjust);
  assert.ok(isNeutral(parseAdjust({ exposure: 0, contrast: "9", warmth: NaN, other: 4 })));
  assert.deepEqual(parseAdjust({ exposure: 900, contrast: -900, sharpness: -5, warmth: 2.6 }), { exposure: 100, contrast: -100, warmth: 3 });
  const { canvas } = normalizeCanvas(JSON.stringify({ objects: [{ type: "Image", id: "a", adjust: { saturation: -500 } }, { type: "Image", id: "b", adjust: "x" }] }));
  assert.deepEqual(canvas.objects.map(({ adjust }) => adjust), [{ saturation: -100 }, undefined]);
  assert.equal(adjustKeys.length, 5);
});

test("cutouts and repairs are checked when a project opens, and their files travel with it", () => {
  const mask = `asset:${"a".repeat(64)}`, edge = `asset:${"b".repeat(64)}`, src = `asset:${"c".repeat(64)}`;
  const patch = { src, x: -2, y: 4.5, width: 10, height: 20 };
  assert.deepEqual(parseCutout({ mask, edge, extra: 1 }), { mask, edge });
  assert.deepEqual(parseCutout({ mask, edge: "https://example.com/a.png" }), { mask });
  assert.equal(parseCutout({ mask: "javascript:1", edge }), undefined);
  assert.deepEqual(parseRetouch([patch, { ...patch, width: 0 }, { ...patch, x: "1" }, { ...patch, src: "x" }, null]), [patch]);
  assert.equal(parseRetouch([]), undefined);
  assert.equal(parseRetouch(Array(PATCH_LIMIT + 5).fill(patch)).length, PATCH_LIMIT);
  const json = JSON.stringify({ objects: [{ type: "Image", id: "photo", src, cutout: { mask, edge }, retouch: [patch] }] });
  assert.equal(normalizeCanvas(json).json, json, "valid edits are left alone");
  assert.deepEqual(new Set(assetsIn(json)), new Set([mask, edge, src].map((id) => id.slice(6))));
});
test("a brand logo that replaces an edited picture drops the old picture's cutout", () => {
  const kit = { id: "kit", name: "Kit", colors: Object.fromEntries(paletteRoles.map((role) => [role, "#123456"])), fonts: { heading: "Inter", body: "Inter" },
    logos: [{ assetId: "d".repeat(64), name: "Logo", width: 100, height: 50 }] };
  const json = JSON.stringify({ objects: [{ type: "Image", id: "logo", src: `asset:${"c".repeat(64)}`, width: 10, height: 10, left: 0, top: 0, brand: { logo: true },
    cutout: { mask: `asset:${"a".repeat(64)}` }, retouch: [{ src: `asset:${"b".repeat(64)}`, x: 0, y: 0, width: 5, height: 5 }] }] });
  const [layer] = JSON.parse(applyKit({ id: "1", name: "1", type: "artboard", width: 100, height: 100, json }, kit).page.json).objects;
  assert.ok(layer.src.includes("d".repeat(64)) && !layer.cutout && !layer.retouch);
});
test("the outline takes the cheapest path between two sides", () => {
  // Compare with every possible split of small random grids.
  let state = 5;
  const next = () => (state = (state * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 40; round++) {
    const w = 4, h = 3, n = w * h, ways = [[1, 0], [0, 1], [1, 1], [-1, 1]];
    const pull = Float32Array.from({ length: n }, () => Math.round((next() - 0.5) * 20)), links = ways.map(() => Float32Array.from({ length: n }, () => Math.round(next() * 8)));
    const price = (side) => {
      let sum = 0;
      for (let i = 0; i < n; i++) {
        sum += side(i) ? Math.max(0, -pull[i]) : Math.max(0, pull[i]);
        ways.forEach(([dx, dy], d) => { const x = i % w + dx, y = (i / w | 0) + dy; if (x >= 0 && x < w && y < h && side(i) !== side(y * w + x)) sum += links[d][i]; });
      }
      return sum;
    };
    let least = Infinity;
    for (let bits = 0; bits < 1 << n; bits++) least = Math.min(least, price((i) => bits >> i & 1));
    const found = splitGrid(w, h, pull, links);
    assert.equal(price((i) => found[i]), least, `grid ${round}`);
  }
});
test("subjects are found with clean edges on hair, blur, and busy backgrounds", () => {
  // Limits sit just above the results reviewed by eye with scripts/review-photos.mjs.
  const limits = { hair: [0.97, 0.16], busy: [0.99, 0.05], soft: [0.95, 0.18] };
  for (const { name, make } of cutouts.filter((fixture) => limits[fixture.name])) {
    const { pixels, alpha } = make(), found = findSubject(pixels), { overlap, edge } = judge(found, alpha, pixels.width);
    assert.ok(overlap >= limits[name][0] && edge <= limits[name][1], `${name}: overlap ${overlap}, edge error ${edge}`);
    const tint = edgeColors(pixels, found);
    for (let i = 0; i < found.length; i++) if (!found[i] || found[i] === 255) assert.equal(tint[i * 4 + 3], 0, "solid and hidden pixels keep their color");
  }
});
test("an empty wall has no subject", () => {
  const { clean } = erasures.find(({ name }) => name === "studio").make();
  assert.ok(findSubject(clean).every((value) => value === 0));
});
test("painting corrects a cutout near the brush and leaves the rest alone", () => {
  const { pixels, alpha } = cutouts.find(({ name }) => name === "veil").make(), { width, height } = pixels;
  const line = (x0, y0, x1, y1) => {
    const stroke = new Uint8Array(width * height);
    for (let step = 0; step <= 300; step++) for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) {
      const x = Math.round((x0 + (x1 - x0) * step / 300) * width) + dx, y = Math.round((y0 + (y1 - y0) * step / 300) * height) + dy;
      if (x >= 0 && y >= 0 && x < width && y < height) stroke[y * width + x] = 1;
    }
    return stroke;
  };
  let found = findSubject(pixels);
  const start = judge(found, alpha, width).overlap, hints = new Uint8Array(width * height);
  // Sheer fabric is missed at first, so it needs two strokes.
  for (const [index, stroke] of [line(0.25, 0.9, 0.2, 0.97), line(0.75, 0.9, 0.8, 0.97)].entries()) {
    stroke.forEach((value, i) => { if (value) hints[i] = KEEP; });
    const next = refineSubject(pixels, found, hints, stroke);
    if (!index) for (let y = 0; y < height; y++) for (let x = width * 0.75 | 0; x < width; x++)
      assert.equal(next[y * width + x], found[y * width + x], "the other side is untouched");
    found = next;
  }
  const end = judge(found, alpha, width).overlap;
  assert.ok(start < 0.8 && end > 0.97, `${start} to ${end}`);
  const cut = line(0.5, 0.5, 0.5, 0.6);
  cut.forEach((value, i) => { if (value) hints[i] = REMOVE; });
  const removed = refineSubject(pixels, found, hints, cut);
  assert.ok(removed[Math.round(height * 0.55) * width + width / 2] < 10, "removed paint stays removed");
});
test("erased objects are filled with matching texture", () => {
  const limits = { studio: 4, leaves: 32, bricks: 17 };
  for (const { name, make } of erasures) {
    const { pixels, clean, hole } = make(), { width } = pixels, before = pixels.data.slice(), filled = fillHole(pixels, hole);
    let off = 0, count = 0, blue = 0;
    for (let i = 0; i < hole.length; i++) {
      if (!hole[i]) { assert.equal(filled[i * 4], before[i * 4], "pixels outside stay the same"); continue; }
      count++;
      for (let c = 0; c < 3; c++) off += Math.abs(filled[i * 4 + c] - clean.data[i * 4 + c]) / 3;
      if (filled[i * 4 + 2] > filled[i * 4] + 80 && filled[i * 4 + 2] > filled[i * 4 + 1] + 60) blue++;
    }
    assert.ok(off / count < limits[name], `${name} differs by ${off / count}`);
    assert.equal(blue, 0, `${name} shows nothing of the object`);
    assert.deepEqual(fillHole(pixels, hole), filled, "the same selection gives the same result");
    const patch = erase(pixels, hole);
    assert.ok(patch.width < 120 && patch.x > 0 && patch.data[3] === 0, "only the changed part is kept");
    const middle = ((patch.height >> 1) * patch.width + (patch.width >> 1)) * 4;
    assert.equal(patch.data[middle + 3], 255);
    assert.ok(patch.x + patch.width <= width);
  }
  const all = erasures[0].make();
  assert.equal(erase(all.pixels, all.hole.fill(1)), null, "nothing is left to copy from");
});
test("crop frames stay inside the picture and keep their shape", () => {
  const picture = { width: 1200, height: 800 };
  const inside = (box) => box.x >= -0.001 && box.y >= -0.001 && box.x + box.width <= 1200.001 && box.y + box.height <= 800.001 && box.width > 0 && box.height > 0;
  const start = { x: 300, y: 200, width: 400, height: 300 };
  assert.deepEqual(moveCrop(start, 9999, -9999, picture), { ...start, x: 800, y: 0 });
  assert.deepEqual(resizeCrop(start, "nw", 50, 20, picture), { x: 350, y: 220, width: 350, height: 280 });
  for (const ratio of [undefined, 1, 16 / 9, 9 / 16]) {
    const from = ratio ? shapeCrop(start, ratio, picture) : start;
    assert.ok(inside(from));
    for (const corner of ["nw", "ne", "sw", "se"]) for (const dx of [-5000, -60, 0, 60, 5000]) for (const dy of [-5000, -45, 45, 5000]) {
      const box = resizeCrop(from, corner, dx, dy, picture, ratio);
      assert.ok(inside(box), JSON.stringify({ ratio, corner, dx, dy, box }));
      if (ratio) assert.ok(Math.abs(box.width / box.height - ratio) < 0.001);
      const edge = (item) => [corner.endsWith("w") ? item.x + item.width : item.x, corner.startsWith("n") ? item.y + item.height : item.y];
      edge(box).forEach((value, axis) => assert.ok(Math.abs(value - edge(from)[axis]) < 0.001, "the opposite corner stays put"));
    }
  }
});

const at = (left, top, width, height = 16) => ({ left, top, width, height });
const readNames = (boxes) => readingOrder(Object.values(boxes)).map((index) => Object.keys(boxes)[index]);

test("text is read in the order a person would read it", () => {
  // Layer order is deliberately mixed up in every case.
  assert.deepEqual(readNames({ date2: at(600, 200, 90), job1: at(60, 100, 200), date1: at(600, 102, 90, 12), about1: at(60, 120, 500, 40), job2: at(60, 200, 200), name: at(60, 20, 300, 40) }),
    ["name", "job1", "date1", "about1", "job2", "date2"], "dates stay beside their jobs");
  assert.deepEqual(readNames({ main2: at(300, 260, 400, 60), side1: at(20, 130, 200), main1: at(300, 100, 400, 120), side2: at(20, 180, 200, 90), name: at(20, 20, 700, 40) }),
    ["name", "side1", "side2", "main1", "main2"], "a sidebar below a full-width name is read whole");
  assert.deepEqual(readNames({ c: at(440, 50, 100), a: at(20, 50, 100), b: at(230, 50, 100) }), ["a", "b", "c"], "a contact row reads across");
  assert.deepEqual(readNames({ shadow: at(20, 50, 100, 40), title: at(22, 52, 100, 40), above: at(20, 10, 100) }), ["shadow", "title", "above"], "stacked text keeps its layer order");
  assert.deepEqual(readingOrder([]), []);
});

test("links accept web, email, and phone addresses only", () => {
  const expected = {
    "example.com": "https://example.com/", " https://example.com/a?b=1 ": "https://example.com/a?b=1", "example.com:8080/x": "https://example.com:8080/x",
    "me@example.com": "mailto:me@example.com", "mailto:me@example.com": "mailto:me@example.com",
    "+20 (100) 123-4567": "tel:+201001234567", "tel:12345": "tel:12345",
  };
  for (const [typed, address] of Object.entries(expected)) assert.equal(linkAddress(typed), address, typed);
  for (const typed of ["", "hello", "two words.com", "javascript:alert(1)", "data:text/html,x", "file:///c:/x", "ftp://example.com", "me@", "https://"])
    assert.equal(linkAddress(typed), undefined, typed);
  const { json } = normalizeCanvas(JSON.stringify({ objects: [rect({ id: "a", link: "javascript:alert(1)" }), rect({ id: "b", link: "example.com" }), rect({ id: "c", link: 5 })] }));
  assert.deepEqual(JSON.parse(json).objects.map(({ link }) => link), [undefined, "example.com", undefined], "unsafe links are removed when a file opens");
});

test("paper sizes match real sheets in either orientation", () => {
  const [a4] = paperSizes;
  assert.ok(Math.abs(a4.width * POINTS - 595.28) < 0.5 && Math.abs(a4.height * POINTS - 841.89) < 0.5);
  assert.equal(paperOf({ width: 1123, height: 794 })?.id, "a4");
  assert.equal(paperOf({ width: 816, height: 1056 })?.id, "letter");
  assert.equal(paperOf({ width: 540, height: 700 }), undefined);
});
