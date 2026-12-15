// Checks for what plays when in a presentation, and how slide settings are saved. These run in Node.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { normalizeCanvas, parseBundle, parseProject, parseSlide, projectAssets, refreshIds } from "../src/schema.ts";
import { packProject } from "../src/bundle.ts";
import { clock, moveItem, playable, soundOn, timeline, withSlide } from "../src/slides.ts";

const src = (text) => `asset:${createHash("sha256").update(text).digest("hex")}`;
const page = (id, slide, objects = []) => ({
  id, name: id, type: "slide", width: 1920, height: 1080, json: JSON.stringify({ objects }), ...slide && { meta: { slide } },
});
const layer = (id, entrance) => ({ id, entrance });

test("entrances are grouped by click and timed within each group", () => {
  const steps = timeline([
    layer("still"), layer("a", { effect: "fade", start: "after", seconds: 1 }), layer("b", { effect: "rise", start: "after", delay: 0.5, seconds: 2 }),
    layer("c", { effect: "grow", start: "with", seconds: 1 }), layer("d", { effect: "slide", start: "click", delay: 1 }), layer("e", { effect: "appear", start: "after" }),
  ]);
  assert.deepEqual(steps, [
    { seconds: 3.5, cues: [{ id: "a", effect: "fade", at: 0, seconds: 1 }, { id: "b", effect: "rise", at: 1.5, seconds: 2 }, { id: "c", effect: "grow", at: 1.5, seconds: 1 }] },
    { seconds: 1.6, cues: [{ id: "d", effect: "slide", at: 1, seconds: 0.6 }, { id: "e", effect: "appear", at: 1.6, seconds: 0 }] },
  ]);
  assert.deepEqual(timeline([layer("a")]), [{ cues: [], seconds: 0 }]);
  const ordered = timeline([layer("a", { effect: "fade", start: "with", order: 1 }), layer("b", { effect: "fade", start: "with", order: 0 })]);
  assert.deepEqual(ordered[0].cues.map(({ id }) => id), ["b", "a"]);
});

test("slides can be skipped, moved, and given sound that carries on", () => {
  const audio = { src: src("song"), name: "Song", keep: true }, own = { src: src("ping"), name: "Ping" };
  const pages = [page("a", { audio }), page("b"), page("c", { skip: true }), page("d", { audio: own }), page("e")];
  const slides = playable(pages);
  assert.deepEqual(slides.map(({ id }) => id), ["a", "b", "d", "e"]);
  assert.deepEqual(slides.map((_, index) => soundOn(slides, index)?.name), ["Song", "Song", "Ping", undefined]);
  assert.deepEqual(moveItem(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
  assert.deepEqual(moveItem(["a", "b", "c"], 2, 0), ["c", "a", "b"]);
  assert.equal(withSlide(pages[2], { skip: undefined }), undefined, "default settings are not stored");
  assert.deepEqual(withSlide({ ...pages[1], meta: { kitId: "kit" } }, { advance: 3 }), { kitId: "kit", slide: { advance: 3 } });
  assert.equal(clock(125), "2:05");
});

test("only sensible slide settings are read from a file", () => {
  assert.deepEqual(parseSlide({ transition: "explode", seconds: 900, advance: 0, skip: "yes", notes: 4, audio: { src: "https://example.com/a.mp3" } }), { seconds: 5, advance: 0.5 });
  const { json } = normalizeCanvas(JSON.stringify({ objects: [
    { type: "Rect", id: "a", entrance: { effect: "fade", start: "now", delay: -4 } }, { type: "Rect", id: "b", entrance: { effect: "spin" } },
    { type: "Rect", id: "c", video: { src: "javascript:alert(1)" } }, { type: "Rect", id: "d", video: { src: src("film"), loop: true } },
  ] }));
  assert.deepEqual(JSON.parse(json).objects.map(({ entrance, video }) => entrance ?? video), [
    { effect: "fade", start: "click", delay: 0 }, undefined, undefined, { src: src("film"), name: "Video", loop: true }]);
});

test("sound and video travel with a project file, and are only found where they are used", async () => {
  const files = { song: "data:audio/wav;base64,c29uZw==", film: "data:video/webm;codecs=vp8;base64,ZmlsbQ==" };
  const pages = [
    page("a", { audio: { src: src("song"), name: "Song" }, notes: "Say hello" }, [{ type: "Rect", id: "r", video: { src: src("film"), name: "Film" }, entrance: { effect: "rise", start: "click" } }]),
    page("b"),
  ];
  assert.deepEqual(projectAssets(pages), new Set([src("film").slice(6), src("song").slice(6)]));
  assert.equal(projectAssets([pages[1]]).size, 0);
  const assets = Object.fromEntries(Object.entries(files).map(([name, data]) => [src(name).slice(6), data]));
  const [file] = packProject({ name: "Deck", activeId: "a", pages }, assets, []);
  const { project, assets: stored } = parseBundle(JSON.parse(await file.text()));
  assert.deepEqual(project.pages, parseProject({ version: 2, name: "Deck", activeId: "a", pages }).pages);
  assert.deepEqual(stored, assets);
  assert.deepEqual(project.pages[0].meta.slide.notes, "Say hello");
});

test("copying an artboard keeps its entrances on the copied layers", () => {
  const { json } = refreshIds(page("a", undefined, [{ type: "Rect", id: "r", entrance: { effect: "fade", start: "click" } }]).json);
  const [copy] = JSON.parse(json).objects;
  assert.notEqual(copy.id, "r");
  assert.deepEqual(copy.entrance, { effect: "fade", start: "click" });
});
