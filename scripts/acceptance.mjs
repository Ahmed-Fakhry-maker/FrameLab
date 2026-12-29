// Acceptance checks for the roadmap's first release: saved files, templates,
// brand kits, and resizing. They run the production build in clean profiles.
// Usage: node scripts/acceptance.mjs [section ...]
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { launch, listDownloads, sleep, waitForDownload } from "./harness.mjs";
import { cutouts, erasures } from "./photo-fixtures.mjs";
import { lockedPdf, samplePdf } from "./pdf-fixtures.mjs";
import { readPdf, readPdfStructure } from "./pdf.mjs";
import { compare, decodePng } from "./pixels.mjs";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { readCv, writeCv } from "../src/cv.ts";
import { cvText, jsonResume } from "../src/cvExport.ts";
import { cvDesign } from "../src/cvDesigns.ts";
import { sampleCv } from "../src/cvSamples.ts";
import { packCv } from "../src/share.ts";
import { writeDocx } from "../src/docx.ts";
import { calculate, parseCsv, readSheet } from "../src/sheet.ts";
import { serve } from "./serve.mjs";

const V1 = "framelab-project", V2 = "framelab-project-v2";
const CTRL = 2, SHIFT = 8;
const shots = path.resolve(".taste-skill/shots/features");
const downloadsRoot = path.resolve(".taste-skill/acceptance-downloads");
fs.mkdirSync(downloadsRoot, { recursive: true });
const wanted = process.argv.slice(2);
const results = [];
const pass = (name) => { results.push(name); console.log(`PASS ${name}`); };
const fixture = (name) => path.resolve(`fixtures/v1/${name}.framelab`);
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const layersOf = (page) => JSON.parse(page.json ?? '{"objects":[]}').objects;
const sameLook = (a, b, label, limit = { mean: 1, clear: 0.005 }) => {
  const difference = compare(a, b);
  assert.ok(difference.mean <= limit.mean && difference.clear <= limit.clear, `${label} differs: ${JSON.stringify(difference)}`);
  return difference;
};

/** The pixels of a JPG or PNG file. */
const decodePicture = async (file) => {
  const image = await loadImage(file), canvas = createCanvas(image.width, image.height), context = canvas.getContext("2d");
  context.drawImage(image, 0, 0);
  return { width: image.width, height: image.height, channels: 4, data: context.getImageData(0, 0, image.width, image.height).data };
};
/** A downloaded picture looks like the PDF page it stands for. */
const pictureLooksLikePdf = (picture, page, label) => {
  const wide = Math.min(picture.width, page.width), tall = Math.min(picture.height, page.height);
  assert.ok(Math.abs(picture.width - page.width) <= 2 && Math.abs(picture.height - page.height) <= 2, `${label}: ${picture.width}×${picture.height}, PDF ${page.width}×${page.height}`);
  return sameLook(crop(picture, wide, tall), crop(page, wide, tall), label, { mean: 2, clear: 0.02 });
};
/** The top left of a picture. Viewers round odd paper sizes differently by one pixel. */
const crop = ({ width, channels, data }, wide, tall) => ({ width: wide, height: tall, channels,
  data: Buffer.concat(Array.from({ length: tall }, (_, row) => Buffer.from(data.subarray(row * width * channels, (row * width + wide) * channels)))) });

/** One clean browser profile with helpers for the editor. */
async function session(url) {
  const downloads = fs.mkdtempSync(path.join(downloadsRoot, "run-"));
  const browser = await launch({ downloads });
  const page = await browser.openPage();
  const { evaluate, until, click, clickText, fill, setFiles, key, reload } = page;
  await page.viewport(1440, 900);
  const saved = () => evaluate(`JSON.parse(localStorage.getItem('${V2}'))`);
  const ready = (saves = true) => until(
    `!!document.querySelector('.upper-canvas') && !document.querySelector('.canvas-loading') && (${!saves} || !!localStorage.getItem('${V2}'))`, "editor");
  const active = async () => { const project = await saved(); return project.pages.find(({ id }) => id === project.activeId); };
  const undo = async () => { await evaluate("document.activeElement?.blur()"); await key("z", CTRL); await sleep(250); };
  const redo = async () => { await evaluate("document.activeElement?.blur()"); await key("z", CTRL | SHIFT); await sleep(250); };
  const waitPages = (count) => until(`JSON.parse(localStorage.getItem('${V2}')).pages.length === ${count}`, `${count} artboards`);
  const download = async (extension, start, limit) => {
    // Moving a download can leave an empty file behind. While Windows holds it, Chrome cannot save under that name again.
    for (const name of fs.readdirSync(downloads)) for (let tries = 0; tries < 100; tries++) {
      try { if (!fs.statSync(path.join(downloads, name)).size) fs.rmSync(path.join(downloads, name)); break; }
      catch (error) { if (error.code === "ENOENT") break; await sleep(100); }
    }
    const before = listDownloads(downloads);
    await start();
    const file = await waitForDownload(downloads, before, extension, limit);
    // Keep every download, even when two share a name.
    const kept = path.join(downloads, `kept-${fs.readdirSync(downloads).length}-${path.basename(file)}`);
    for (let tries = 0; ; tries++) {
      try { fs.renameSync(file, kept); break; } catch (error) { if (tries > 20) throw error; await sleep(100); }
    }
    return kept;
  };
  const self = {
    ...page, browser, downloads, download, saved, ready, active, undo, redo, waitPages,
    visit: async () => { await page.goto(url); await ready(); },
    /** Forget everything saved, as if nobody had been here. */
    newcomer: async () => { await page.goto(new URL("/privacy.html", url).href); await evaluate("localStorage.clear()"); },
    reopen: async (saves) => { await reload(); await ready(saves); },
    /**
     * Start from the botanical poster, which new visitors saw before FrameLab opened on a CV.
     * Checks written around a 540 × 700 first page use it, since A4 pages share PDF exports.
     */
    poster: async () => {
      await self.existingUser(fixture("botanical-poster"));
      await self.reopen();
      await until(`JSON.parse(localStorage.getItem('${V2}')).pages[0].width === 540`, "the poster");
    },
    /** Start again with only a version 1 save, like an existing user updating the app. */
    existingUser: async (file) => {
      await evaluate(`(async () => {
        localStorage.clear();
        await new Promise((resolve) => { const request = indexedDB.deleteDatabase('framelab'); request.onsuccess = request.onerror = request.onblocked = resolve; });
        localStorage.setItem('${V1}', ${JSON.stringify(JSON.stringify(read(file)))});
      })()`);
    },
    menu: async (text) => { await click('[aria-label="Project menu"]'); await sleep(150); await clickText(text, "document.querySelector('#project-menu')"); },
    saveProject: (limit) => download(".framelab", () => self.menu("Download project"), limit),
    /** A CV has no canvas to wait for. */
    openProject: async (file, canvas = true) => { await setFiles('input[accept=".framelab,.json"]', [file]);
      await until(`!!document.querySelector('[data-replace-project]')`, "question before replacing", 900);
      await click("[data-replace-project]");
      const { version, name, pages } = read(file);
      // A new profile's starter project can share the file's name and page, so compare its media too.
      // Version 1 files embed their media, so they have no references to compare yet.
      const media = [...new Set(JSON.stringify(pages).match(/asset:[a-f0-9]{64}/g) ?? [])].sort().join();
      await until(`(() => { const project = JSON.parse(localStorage.getItem('${V2}')); return project.name === ${JSON.stringify(name)} && project.pages.map(({ id }) => id).join() === ${JSON.stringify(pages.map(({ id }) => id).join())}
        && (${version === 1} || [...new Set(JSON.stringify(project.pages).match(/asset:[a-f0-9]{64}/g) ?? [])].sort().join() === '${media}'); })()`, "project opens", 900);
      await sleep(300); if (canvas) await ready(); },
    exportAs: async (format, scale = 1) => {
      await clickText("Export");
      await fill(".modal-field:nth-of-type(1) select", format);
      await evaluate(`(() => { const select = [...document.querySelectorAll('.modal-field select')].at(-1);
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, '${scale}');
        select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await sleep(80);
      const file = fs.readFileSync(await download(`.${format.toLowerCase()}`, () => clickText(`Download ${format}`)));
      await until(`!document.querySelector('.modal')`, "export dialog closes");
      return file;
    },
    selectPage: async (id) => {
      await evaluate(`document.querySelector('[data-artboard-id="${id}"] .artboard-label').click()`);
      await until(`JSON.parse(localStorage.getItem('${V2}')).activeId === '${id}' && !!document.querySelector('.active-artboard .upper-canvas')`, "artboard opens");
      await ready();
    },
    selectLayer: async (id) => {
      const layers = layersOf(await active()), index = layers.findIndex((layer) => layer.id === id);
      assert.ok(index >= 0, `Layer ${id} exists`);
      await clickText(`Layers ${layers.length}`, "document.querySelector('.panel-tabs')").catch(() => click(".panel-tabs > button:nth-child(2)"));
      await click(`.layer-row:nth-child(${layers.length - index}) .layer-select`);
    },
    /** Double-click text on the canvas, replace it, and leave the text box. */
    typeInto: async (id, text) => {
      await click('[aria-label="Fit artboard to screen"]');
      await self.selectLayer(id);
      const point = await evaluate(`(() => {
        const page = JSON.parse(localStorage.getItem('${V2}')), board = page.pages.find(({ id }) => id === page.activeId);
        const layer = JSON.parse(board.json).objects.find(({ id }) => id === ${JSON.stringify(id)});
        const box = document.querySelector('.active-artboard .upper-canvas').getBoundingClientRect(), zoom = box.width / board.width;
        return { x: box.left + (layer.left + Math.min(layer.width * layer.scaleX, 900) / 2) * zoom, y: box.top + (layer.top + layer.height * layer.scaleY / 2) * zoom };
      })()`);
      for (const clickCount of [1, 2]) for (const type of ["mousePressed", "mouseReleased"])
        await page.S("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount });
      await sleep(120);
      await page.S("Input.dispatchKeyEvent", { type: "keyDown", key: "a", code: "KeyA", modifiers: CTRL, windowsVirtualKeyCode: 65, commands: ["selectAll"] });
      await page.S("Input.dispatchKeyEvent", { type: "keyUp", key: "a", modifiers: CTRL });
      await page.S("Input.insertText", { text });
      await key("Escape");
      await sleep(150);
    },
    openPanel: (label) => click(`.tool-rail [aria-label="${label}"]`),
    addTemplate: async (id) => {
      const count = (await saved()).pages.length;
      await self.openPanel("Templates");
      await until(`!!document.querySelector('[aria-label="Template category"]')`, "template library");
      // The library opens on CVs, so show every category.
      await evaluate(`(() => { const select = document.querySelector('[aria-label="Template category"]'); if (select.value === 'All') return;
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'All'); select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await until(`!!document.querySelector('[data-template="${id}"]:not(:disabled)')`, `template ${id}`);
      await click(`[data-template="${id}"]`);
      await waitPages(count + 1);
      await sleep(150);
      await ready();
      return active();
    },
    /** Draw an SVG or saved artboard picture and read its pixels. */
    rasterize: async (source, width, height) => {
      const data = await evaluate(`(async () => {
        const image = new Image(); image.src = ${JSON.stringify(source)}; await image.decode();
        await new Promise((resolve) => setTimeout(resolve, 200));
        const canvas = document.createElement('canvas'); canvas.width = ${width}; canvas.height = ${height};
        canvas.getContext('2d').drawImage(image, 0, 0, ${width}, ${height}); return canvas.toDataURL('image/png');
      })()`);
      return decodePng(Buffer.from(data.split(",")[1], "base64"));
    },
    look: async (name) => page.screenshot(path.join(shots, `${name}.png`)),
    end: async () => { const { errors } = browser; await browser.close(); assert.deepEqual(errors, [], "no uncaught errors"); },
  };
  await self.visit();
  return self;
}
const svgUrl = (text) => `data:image/svg+xml;base64,${Buffer.from(text).toString("base64")}`;
const storedAssets = `(async () => { const db = await new Promise((resolve) => { const request = indexedDB.open('framelab'); request.onsuccess = () => resolve(request.result); });
  const keys = await new Promise((resolve) => { const request = db.transaction('assets').objectStore('assets').getAllKeys(); request.onsuccess = () => resolve(request.result); }); db.close(); return keys; })()`;
const backups = storedAssets.replace("'assets').objectStore('assets').getAllKeys", "'backups').objectStore('backups').getAll");

const sections = {
  async files(url) {
    const s = await session(url);
    for (const name of ["botanical-poster", "grouped-icons", "uploaded-images"]) {
      await s.existingUser(fixture(name));
      await s.reopen();
      const { pages: [{ width, height }] } = await s.saved();
      const png = decodePng(await s.exportAs("PNG")), svg = (await s.exportAs("SVG")).toString(), [pdf] = await readPdf(await s.exportAs("PDF"));
      const old = decodePng(fs.readFileSync(`fixtures/v1/baseline/${name}.png`));
      sameLook(png, old, `${name} PNG`);
      sameLook(await s.rasterize(svgUrl(svg), width, height),
        await s.rasterize(svgUrl(fs.readFileSync(`fixtures/v1/baseline/${name}.svg`, "utf8")), width, height), `${name} SVG`);
      assert.ok(!/blob:|asset:/.test(svg), "the SVG is self-contained");
      sameLook(pdf, old, `${name} PDF`);
      assert.ok(Math.abs(pdf.box[2] / pdf.box[3] - width / height) < 0.002);
      pass(`Version 1 ${name} exports the same PNG, SVG, and PDF as before`);
    }
    await s.existingUser(fixture("multiple-artboards"));
    const original = await s.evaluate(`localStorage.getItem('${V1}')`);
    await s.reopen();
    assert.equal(await s.evaluate(`localStorage.getItem('${V1}')`), original, "the original save is untouched");
    assert.equal(await s.evaluate(`document.querySelector('[aria-label="Undo (Ctrl Z)"]').disabled`), true, "opening is not an edit");
    const before = await s.saved();
    assert.equal(before.pages.length, 4);
    const heading = layersOf(before.pages[0]).find((layer) => layer.text?.startsWith("Let good"));
    await s.typeInto(heading.id, "Changed offline");
    const text = async () => layersOf((await s.saved()).pages[0]).find(({ id }) => id === heading.id).text;
    assert.equal(await text(), "Changed offline");
    await s.undo();
    assert.deepEqual((await s.saved()).pages, before.pages, "undo is exact");
    await s.redo();
    assert.equal(await text(), "Changed offline");
    const file = await s.saveProject(), bundle = read(file);
    assert.equal(bundle.version, 2);
    assert.ok(Object.keys(bundle.assets).length >= 3);
    const exported = decodePng(await s.exportAs("PNG"));
    await s.reopen();
    await s.until(`localStorage.getItem('${V1}') === null`, "the original is archived after the copy reopens");
    assert.ok((await s.evaluate(backups)).some(({ label, raw }) => label === "version-1" && raw === original), "the archive is complete");
    await s.click('[aria-label="Project menu"]');
    await s.until(`document.querySelector('#project-menu').textContent.includes('Download backup')`, "backup menu item");
    const recovered = read(await s.download(".framelab", () => s.clickText("Download backup")));
    assert.equal(JSON.stringify(recovered), original);
    pass("An existing project opens, changes, undoes, redoes, and keeps a recoverable original");
    await s.end();

    const clean = await session(url);
    await clean.until(`document.fonts.size >= 18 && [...document.fonts].every((font) => font.status !== 'loading')`, "fonts for offline use", 300);
    await sleep(800);
    await clean.S("Network.enable");
    await clean.S("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await clean.openProject(file);
    const reopened = await clean.saved();
    assert.deepEqual(reopened.pages, bundle.pages);
    sameLook(decodePng(await clean.exportAs("PNG")), exported, "offline PNG");
    assert.equal((await clean.exportAs("PDF")).subarray(0, 4).toString(), "%PDF");
    assert.ok((await clean.exportAs("SVG")).toString().includes("data:image/"));
    pass("The download reopens offline in a clean browser and exports the same picture");
    await clean.end();
  },

  async recovery(url) {
    const s = await session(url);
    await s.existingUser(fixture("multiple-artboards"));
    const original = await s.evaluate(`localStorage.getItem('${V1}')`);
    const { identifier } = await s.S("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
      const digest = crypto.subtle.digest.bind(crypto.subtle); let calls = 0;
      crypto.subtle.digest = (...args) => ++calls > 1 ? new Promise(() => {}) : digest(...args);
    })()` });
    await s.reload();
    await s.until(`document.body.textContent.includes('Opening your project')`, "migration starts");
    await sleep(800);
    assert.equal(await s.evaluate(`localStorage.getItem('${V2}')`), null, "no partial project is saved");
    assert.equal(await s.evaluate(`localStorage.getItem('${V1}')`), original);
    await s.S("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    await s.reopen();
    assert.equal((await s.saved()).pages.length, 4);
    pass("Closing the page during migration loses nothing, and the next visit finishes it");
    await s.evaluate(`new Promise((resolve) => { const request = indexedDB.open('framelab'); request.onsuccess = () => {
      const transaction = request.result.transaction('assets', 'readwrite'); transaction.objectStore('assets').clear(); transaction.oncomplete = () => { request.result.close(); resolve(); }; }; })`);
    await s.evaluate(`localStorage.setItem('${V1}', ${JSON.stringify(original)})`);
    await s.reopen();
    const wantedMedia = (await s.saved()).pages.flatMap(({ json }) => [...(json ?? "").matchAll(/asset:([a-f0-9]{64})/g)].map(([, id]) => id));
    const stored = await s.evaluate(storedAssets);
    assert.ok(wantedMedia.length && wantedMedia.every((id) => stored.includes(id)));
    assert.equal(await s.evaluate(`document.querySelector('.toast')?.textContent.includes('no longer') ?? false`), false);
    pass("Media missing after an interrupted migration is recovered from the original");
    await s.evaluate(`localStorage.removeItem('${V1}'); localStorage.setItem('${V2}', '{"version":2,"broken')`);
    await s.reopen();
    assert.ok((await s.evaluate(backups)).some(({ label, raw }) => label === "damaged" && raw === '{"version":2,"broken'));
    assert.ok(await s.evaluate(`document.querySelector('.toast').textContent.includes('damaged')`));
    pass("A damaged save is kept as a backup and reported");

    // Windows reports no type for extensions it does not know. The picture still opens.
    const untyped = path.join(s.downloads, "photo.unknown");
    fs.copyFileSync(path.resolve("fixtures/v1/baseline/grouped-icons.png"), untyped);
    const others = await s.evaluate(storedAssets);
    await s.setFiles('input[accept="image/*"]', [untyped]);
    await s.until(`document.querySelector('.toast')?.textContent.includes('Image added')`, "untyped picture");
    const [id] = (await s.evaluate(storedAssets)).filter((item) => !others.includes(item));
    const file = await s.saveProject();
    assert.match(read(file).assets[id], /^data:image\//);
    const clean = await session(url);
    await clean.openProject(file);
    assert.ok((await clean.evaluate(storedAssets)).includes(id));
    await clean.end();
    pass("A picture without a file type survives a download and reopens");

    await s.evaluate(`new Promise((resolve) => { const request = indexedDB.open('framelab'); request.onsuccess = () => {
      const transaction = request.result.transaction('assets', 'readwrite'); transaction.objectStore('assets').delete('${id}'); transaction.oncomplete = () => { request.result.close(); resolve(); }; }; })`);
    await s.reopen();
    const partial = read(await s.saveProject());
    await s.until(`document.querySelector('.toast')?.textContent.includes('1 image is no longer in this browser and could not be included')`, "incomplete download is reported");
    assert.ok(!partial.assets[id] && partial.pages[0].json.includes(id), "the reference is kept for later recovery");
    await s.openProject(file);
    await s.until(`document.querySelector('.toast')?.textContent === 'Project opened'`, "the complete file restores the picture");
    pass("A download says when a picture is missing, and an older file restores it");
    await s.end();
  },

  async storage(url) {
    const s = await session(url);
    const banner = `!!document.querySelector('.recovery-banner')`;
    await s.existingUser(fixture("uploaded-images"));
    const original = await s.evaluate(`localStorage.getItem('${V1}')`);
    // Really fill the browser's local storage, leaving no room for the upgraded copy.
    await s.evaluate(`(() => { let size = 1 << 20, filler = ''; while (size >= 64) { try { localStorage.setItem('filler', filler + 'x'.repeat(size)); filler += 'x'.repeat(size); } catch { size >>= 1; } } })()`);
    await s.reopen(false);
    assert.equal(await s.evaluate(`localStorage.getItem('${V2}')`), null);
    assert.equal(await s.evaluate(`localStorage.getItem('${V1}')`), original);
    assert.ok(await s.evaluate(banner), "the recovery message is visible");
    await s.look("storage-full");
    await s.click('[aria-label="Add circle"]');
    const rescued = read(await s.download(".framelab", () => s.clickText("Download project", "document.querySelector('.recovery-banner')")));
    assert.equal(layersOf(rescued.pages[0]).length, 3);
    assert.ok(Object.keys(rescued.assets).length >= 2);
    await s.evaluate(`localStorage.removeItem('filler')`);
    await s.clickText("Try again");
    await s.until(`!${banner} && !!localStorage.getItem('${V2}')`, "saving resumes");
    pass("A full browser keeps the original, offers a download, and can save again later");

    // Chrome ignores quota overrides here, so the media store refuses writes the way a full disk does.
    await s.evaluate(`(() => { const put = IDBObjectStore.prototype.put; window.mediaFull = true;
      IDBObjectStore.prototype.put = function (...args) {
        if (window.mediaFull && this.name === 'assets') throw new DOMException('No space left', 'QuotaExceededError');
        return put.apply(this, args);
      }; })()`);
    await s.setFiles('input[accept="image/*"]', [path.resolve("fixtures/v1/baseline/grouped-icons.png")]);
    await s.until(banner, "media that cannot be stored is reported");
    const file = read(await s.saveProject());
    const ids = [...file.pages[0].json.matchAll(/asset:([a-f0-9]{64})/g)].map(([, id]) => id);
    assert.ok(ids.length === 3 && ids.every((id) => file.assets[id]), "the download has every picture");
    await s.evaluate(`window.mediaFull = false`);
    await s.clickText("Try again");
    await s.until(`!${banner}`, "media saving resumes");
    await s.reopen();
    const stored = await s.evaluate(storedAssets);
    assert.ok(ids.every((id) => stored.includes(id)));
    pass("Exhausted media storage is reported, stays downloadable, and recovers");

    // A slow media retry must not announce success after a newer project save has failed.
    await s.evaluate(`(() => { const put = IDBObjectStore.prototype.put; window.mediaFull = true;
      IDBObjectStore.prototype.put = function (...args) {
        if (window.mediaFull && this.name === 'assets') throw new DOMException('No space left', 'QuotaExceededError');
        return put.apply(this, args);
      }; })()`);
    await s.setFiles('input[accept="image/*"]', [path.resolve("fixtures/v1/baseline/uploaded-images.png")]);
    await s.until(banner, "unsaved media is reported again");
    await s.click('[aria-label="Hide this message"]');
    await s.until(`!${banner}`, "the message can be hidden");
    // Hold the media store busy, so the retry that starts now finishes late.
    await s.evaluate(`new Promise((resolve) => { const request = indexedDB.open('framelab'); request.onsuccess = () => {
      const store = request.result.transaction('assets', 'readwrite').objectStore('assets');
      window.holdMedia = true; window.mediaFull = false;
      const spin = () => { if (window.holdMedia) store.count().onsuccess = spin; else request.result.close(); };
      spin(); resolve(); }; })`);
    await s.click('[aria-label="Add circle"]');
    await s.evaluate(`window.realSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function () { throw new DOMException('No space left', 'QuotaExceededError'); }; true`);
    await s.click('[aria-label="Add circle"]');
    await s.evaluate(`window.holdMedia = false`);
    await sleep(800);
    const status = () => s.evaluate(`document.querySelector('.header-save').textContent`);
    assert.match(await status(), /Not saved/, "a late media retry does not hide the failed save");
    await s.evaluate(`Storage.prototype.setItem = window.realSetItem; true`);
    await s.click('[aria-label="Add circle"]');
    await s.until(`document.querySelector('.header-save').textContent.includes('All changes saved')`, "the next save clears the warning");
    await s.evaluate(`Storage.prototype.setItem = function () { throw new DOMException('No space left', 'QuotaExceededError'); }; true`);
    await s.click('[aria-label="Add circle"]');
    await s.until(banner, "a later failure is shown even after hiding an earlier one");
    pass("Only the newest successful save clears the warning, and hiding it covers one failure");
    await s.end();
  },

  async tabs(url) {
    const s = await session(url);
    const other = await s.browser.openPage();
    await other.viewport(1440, 900);
    await other.goto(url);
    await other.until(`!!document.querySelector('.upper-canvas') && !document.querySelector('.canvas-loading')`, "second tab");
    const banner = `!!document.querySelector('.recovery-banner')?.textContent.includes('another tab')`;
    const layers = (page) => page.evaluate(`document.querySelectorAll('.panel-tabs > button')[1].textContent.match(/\\d+/)[0]`).then(Number);
    const start = await layers(s);
    assert.ok(!await s.evaluate(banner) && !await other.evaluate(banner), "opening a second tab is not a conflict");
    await other.click('[aria-label="Add circle"]');
    await s.until(banner, "the first tab notices");
    await s.look("other-tab");
    const theirs = await s.evaluate(`localStorage.getItem('${V2}')`);
    await s.click('[aria-label="Add circle"]');
    await s.click('[aria-label="Add circle"]');
    assert.equal(await s.evaluate(`localStorage.getItem('${V2}')`), theirs, "the other version is not overwritten");
    assert.equal(await layers(s), start + 2, "editing still works while undecided");
    await s.clickText("Keep this version");
    await s.until(`!${banner}`, "decision is accepted");
    assert.equal(layersOf(await s.active()).length, start + 2);
    await other.until(banner, "the second tab is asked in turn");
    await other.clickText("Open other version");
    await other.until(`!${banner}`, "the other version opens");
    await sleep(400);
    assert.equal(await layers(other), start + 2);
    assert.match(await other.evaluate(`document.querySelector('.header-save').textContent`), /All changes saved/);
    assert.equal(await s.evaluate(banner), false, "both tabs agree");
    pass("Two tabs never overwrite each other silently, and either version can be kept");
    await s.end();
  },

  async large(url) {
    // Real pictures padded with trailing bytes, which decoders ignore. Each has its own hash.
    const limit = 200 * 1024 * 1024, picture = fs.readFileSync("fixtures/v1/baseline/grouped-icons.png");
    const { width, height } = decodePng(picture);
    const padded = (bytes, seed) => {
      const data = Buffer.concat([picture, Buffer.alloc(bytes - picture.length, seed)]);
      return { id: createHash("sha256").update(data).digest("hex"), url: `data:image/png;base64,${data.toString("base64")}` };
    };
    const files = fs.mkdtempSync(path.join(downloadsRoot, "large-"));
    const projectFile = (name, media, total) => {
      const pages = media.map(({ id }, index) => ({ id: `${name}-${index}`, name: `Board ${index + 1}`, type: "artboard", width: 540, height: 700,
        json: JSON.stringify({ objects: [{ type: "Image", id: `${name}-picture-${index}`, left: 0, top: 0, width, height, scaleX: 0.5, scaleY: 0.5, src: `asset:${id}` }], background: "#ffffff" }) }));
      const text = JSON.stringify({ version: 2, name, activeId: pages[0].id, pages, assets: Object.fromEntries(media.map(({ id, url }) => [id, url])) });
      const file = path.join(files, `${name}.framelab`);
      fs.writeFileSync(file, total ? text.padEnd(total, " ") : text);
      return file;
    };
    // Written as text, media grows by a third. Leave 8 KB for the rest of the file.
    const near = padded(Math.floor((limit - 8192) / 4) * 3, 1);

    const s = await session(url);
    const atLimit = projectFile("At the limit", [near], limit);
    assert.equal(fs.statSync(atLimit).size, limit);
    await s.openProject(atLimit);
    const before = await s.saved();
    const over = projectFile("Over the limit", [near], limit + 1);
    await s.setFiles('input[accept=".framelab,.json"]', [over]);
    await s.until(`document.querySelector('.toast')?.textContent.includes('up to 200 MB')`, "size message", 300);
    assert.deepEqual(await s.saved(), before, "a refused file changes nothing");
    pass("A file at exactly 200 MB opens, and one byte more is refused with the reason");
    // Saving 200 MB once ran past the usual two minutes on GitHub's Windows servers.
    const again = await s.saveProject(300000);
    const size = fs.statSync(again).size;
    assert.ok(size > limit - 16384 && size <= limit, `just below the limit: ${size}`);
    const second = await session(url);
    await second.openProject(again);
    assert.deepEqual((await second.saved()).pages, (await s.saved()).pages);
    assert.ok((await second.evaluate(storedAssets)).includes(near.id));
    await second.end();
    pass("A download just below 200 MB stays one file and reopens in a clean browser");

    // Build a project over the limit the way a user does: by adding pictures.
    const raw = path.join(files, "second.png");
    fs.writeFileSync(raw, Buffer.from(padded(1024 * 1024, 2).url.split(",")[1], "base64"));
    await s.click('[aria-label="Add artboard"]');
    await s.waitPages(2);
    await s.ready();
    await s.setFiles('input[accept="image/*"]', [raw]);
    await s.until(`JSON.parse(localStorage.getItem('${V2}')).pages[1].json?.includes('asset:')`, "second large picture", 600);
    const whole = await s.saved();
    const known = new Set(fs.readdirSync(s.downloads));
    await s.menu("Download project");
    const parts = [];
    for (let tries = 0; parts.length < 2; tries++) {
      assert.ok(tries < 1800, "both parts download");
      await sleep(100);
      parts.splice(0, parts.length, ...fs.readdirSync(s.downloads).filter((name) => !known.has(name) && name.endsWith(".framelab")));
    }
    await sleep(3000);
    parts.sort();
    assert.ok(parts.every((name) => fs.statSync(path.join(s.downloads, name)).size <= limit), "every part can be opened");
    await s.end();

    const clean = await session(url);
    for (const [index, name] of parts.entries()) {
      await clean.openProject(path.join(s.downloads, name));
      const opened = await clean.saved();
      assert.deepEqual(opened.pages, [whole.pages[index]], "the artboard is unchanged");
      assert.equal(await clean.evaluate(`document.querySelector('.toast')?.textContent.includes('missing') ?? false`), false);
      const [id] = opened.pages[0].json.match(/[a-f0-9]{64}/);
      assert.ok((await clean.evaluate(storedAssets)).includes(id), "its picture came along");
    }
    pass("A project over 200 MB downloads as parts that each open in a clean browser");
    await clean.end();
    fs.rmSync(files, { recursive: true, force: true });
    fs.rmSync(s.downloads, { recursive: true, force: true });
  },

  async photo(url) {
    const s = await session(url);
    await s.poster();
    const picture = async () => layersOf(await s.active()).at(-1);
    const photo = path.resolve("public/templates/media/mountains.jpg");
    await s.click('[aria-label="Add artboard"]');
    await s.waitPages(2);
    await s.ready();
    await s.setFiles('input[accept="image/*"]', [photo]);
    await s.until(`document.querySelector('.toast')?.textContent.includes('Image added')`, "photo added");
    await s.until(`document.querySelectorAll('.photo-presets canvas').length === 8`, "filter previews");
    const plain = await s.active(), original = await picture();
    const png = async () => decodePng(await s.exportAs("PNG"));
    const preview = async () => {
      await s.clickText("Preview");
      const src = await s.until(`document.querySelector('.preview-modal img')?.complete`, "preview").then(() => s.evaluate(`document.querySelector('.preview-modal img').src`));
      const { width, height } = await s.active();
      const drawn = await s.rasterize(src, width, height);
      await s.key("Escape");
      return drawn;
    };
    const before = await png();

    await s.click('[aria-label="Mono filter"]');
    await sleep(300);
    const mono = await png();
    const visible = await s.evaluate(`document.querySelector('[aria-label="Mono filter"]').getAttribute('aria-pressed')`);
    assert.equal(visible, "true");
    assert.ok(compare(before, mono).mean > 3, "the picture changed");
    assert.equal((await picture()).src, original.src, "the original file is kept");
    assert.deepEqual((await picture()).adjust, { contrast: 8, saturation: -100 });
    sameLook(await preview(), mono, "mono preview", { mean: 1.5, clear: 0.01 });
    await s.undo();
    assert.equal((await s.active()).json, plain.json, "undo is exact");
    sameLook(await png(), before, "undone filter");
    await s.redo();
    sameLook(await png(), mono, "redone filter");
    pass("Filters change the preview and export alike, keep the original, and undo exactly");

    await s.undo();
    await s.selectLayer(original.id);
    for (const value of [10, 20, 30, 40]) await s.fill('[aria-label="Exposure"]', value);
    await sleep(1000);
    await s.fill('[aria-label="Sharpness"]', 70);
    await sleep(1000);
    await s.fill('[aria-label="Warmth"]', 30);
    await sleep(400);
    assert.deepEqual((await picture()).adjust, { exposure: 40, warmth: 30, sharpness: 70 });
    await s.look("photo-edit");
    const edited = await png();
    sameLook(await preview(), edited, "edited preview", { mean: 2, clear: 0.02 });
    const { width, height } = plain;
    const svg = (await s.exportAs("SVG")).toString();
    sameLook(await s.rasterize(svgUrl(svg), width, height), edited, "edited SVG", { mean: 1.5, clear: 0.01 });
    sameLook((await readPdf(await s.exportAs("PDF")))[0], edited, "edited PDF");
    const steps = [];
    for (let i = 0; i < 3; i++) { await s.undo(); steps.push((await picture()).adjust); }
    assert.deepEqual(steps, [{ exposure: 40, sharpness: 70 }, { exposure: 40 }, undefined], "each slider is one step");
    for (let i = 0; i < 3; i++) await s.redo();
    await s.reopen();
    sameLook(await png(), edited, "reloaded edit");
    const file = await s.saveProject();
    const clean = await session(url);
    await clean.openProject(file);
    sameLook(decodePng(await clean.exportAs("PNG")), edited, "reopened edit");
    await clean.end();
    pass("Sliders undo one at a time, and edits match in PNG, SVG, PDF, after a reload, and in a clean browser");

    await s.selectLayer(original.id);
    await s.clickText("Crop picture");
    await s.until(`!!document.querySelector('.crop-frame')`, "crop dialog");
    await s.clickText("1:1");
    await s.look("photo-crop");
    const corner = await s.evaluate(`(() => { const box = document.querySelector('.crop-corner.se').getBoundingClientRect(); return { x: box.right - 8, y: box.bottom - 8 }; })()`);
    for (const [type, offset] of [["mousePressed", 0], ["mouseMoved", -20], ["mouseMoved", -50], ["mouseReleased", -50]])
      await s.S("Input.dispatchMouseEvent", { type, x: corner.x + offset, y: corner.y + offset, button: "left", buttons: 1, clickCount: 1 });
    await s.evaluate(`document.querySelector('.crop-frame').focus()`);
    await s.key("ArrowRight");
    await s.clickText("Apply crop");
    await sleep(400);
    const cropped = await picture();
    assert.ok(Math.abs(cropped.width - cropped.height) < 0.01 && cropped.width < original.height && cropped.cropX > 0, JSON.stringify(cropped));
    assert.equal(cropped.src, original.src);
    const stays = (after, reference, label) => {
      // Every pixel still shows either the same part of the photo or the bare artboard.
      let wrong = 0, kept = 0;
      for (let i = 0; i < after.data.length; i += 4) {
        const apart = (other) => Math.max(...[0, 1, 2].map((c) => Math.abs(after.data[i + c] - other[c])));
        const same = apart(reference.data.subarray(i, i + 3)) < 24, bare = apart([246, 243, 233]) < 6;
        if (!same && !bare) wrong++; else if (same && !bare) kept++;
      }
      assert.ok(wrong < after.data.length / 4 * 0.01 && kept > 5000, `${label}: ${wrong} moved, ${kept} kept`);
    };
    stays(await png(), edited, "crop");
    await s.undo();
    sameLook(await png(), edited, "undone crop");
    await s.selectLayer(original.id);
    const turned = await s.saved();
    const layers = JSON.parse(turned.pages[1].json);
    Object.assign(layers.objects.at(-1), { angle: 25, flipX: true, left: 200, top: 200 });
    turned.pages[1].json = JSON.stringify(layers);
    turned.name = "Turned";
    const bundle = path.join(s.downloads, "turned.framelab");
    fs.writeFileSync(bundle, JSON.stringify({ ...read(file), ...turned }));
    await s.openProject(bundle);
    const rotated = await png();
    await s.selectLayer(original.id);
    await s.clickText("Crop picture");
    await s.until(`!!document.querySelector('.crop-frame')`, "crop dialog");
    await s.clickText("9:16");
    for (let i = 0; i < 6; i++) { await s.evaluate(`document.querySelector('.crop-frame').focus()`); await s.key("ArrowLeft"); }
    await s.clickText("Apply crop");
    await sleep(400);
    stays(await png(), rotated, "rotated and flipped crop");
    pass("Cropping keeps the visible part in place, also when rotated and flipped, and undoes");

    const look = (await picture()).adjust;
    await s.key("Escape");
    await s.until(`!!document.querySelector('.page-actions')`, "artboard settings");
    await s.clickText("Duplicate", "document.querySelector('.page-actions')");
    await s.waitPages(3);
    await s.ready();
    assert.deepEqual((await picture()).adjust, look);
    await s.selectLayer((await picture()).id);
    await s.setFiles("[data-replace-image]", [path.resolve("public/templates/media/citrus.jpg")]);
    await s.until(`document.querySelector('.toast')?.textContent.includes('Image replaced')`, "replace");
    const swapped = await picture();
    assert.ok(swapped.src !== original.src && Math.abs(swapped.scaleX - swapped.scaleY) < 0.001);
    assert.deepEqual(swapped.adjust, look, "a replacement keeps the edits");
    sameLook(await preview(), await png(), "replaced preview", { mean: 2.5, clear: 0.03 });
    pass("Copies and replacement pictures keep their edits");

    // Wider than a common graphics limit of 4,096 pixels, and larger than one strip.
    const huge = await s.evaluate(`(() => { const canvas = document.createElement('canvas'); canvas.width = 5200; canvas.height = 3400;
      const c = canvas.getContext('2d'), sky = c.createLinearGradient(0, 0, 5200, 3400); sky.addColorStop(0, '#2266aa'); sky.addColorStop(1, '#ddaa44');
      c.fillStyle = sky; c.fillRect(0, 0, 5200, 3400); for (let i = 0; i < 60; i++) { c.fillStyle = 'hsl(' + i * 37 + ' 60% 50%)'; c.fillRect(i * 397 % 5000, i * 733 % 3200, 260, 190); }
      return canvas.toDataURL('image/jpeg', 0.9); })()`);
    const hugeFile = path.join(s.downloads, "huge.jpg");
    fs.writeFileSync(hugeFile, Buffer.from(huge.split(",")[1], "base64"));
    await s.click('[aria-label="Add artboard"]');
    await s.waitPages(4);
    await s.ready();
    await s.setFiles('input[accept="image/*"]', [hugeFile]);
    await s.until(`JSON.parse(localStorage.getItem('${V2}')).pages[3].json?.includes('5200')`, "huge photo");
    await s.until(`document.querySelectorAll('.photo-presets canvas').length === 8`, "huge filter previews");
    await s.evaluate(`window.freezes = []; new PerformanceObserver((list) => window.freezes.push(...list.getEntries().map(({ duration }) => duration))).observe({ type: 'longtask' }); true`);
    for (let value = 5; value <= 50; value += 5) await s.fill('[aria-label="Contrast"]', value);
    await sleep(500);
    const longest = await s.evaluate(`Math.max(0, ...window.freezes)`);
    await s.fill('[aria-label="Sharpness"]', 60);
    await sleep(500);
    sameLook(await preview(), await png(), "huge photo", { mean: 2.5, clear: 0.03 });
    console.log(`     longest freeze while sliding on a 17.7 megapixel photo: ${Math.round(longest)} ms`);
    assert.ok(longest < 500, `slider freeze ${longest}`);
    pass("A 5,200-pixel photo can be edited and exports as previewed");

    await s.selectLayer((await picture()).id);
    for (const [width, height, theme] of [[390, 844, "light"], [320, 568, "dark"]]) {
      await s.viewport(width, height);
      await s.evaluate(`document.documentElement.dataset.theme = '${theme}'`);
      await sleep(300);
      await s.click('[aria-label="Open properties"]');
      await sleep(300);
      const fits = (selector) => s.evaluate(`[...document.querySelectorAll('${selector}')].every((el) => { const box = el.getBoundingClientRect(); return box.width > 0 && box.left >= 0 && box.right <= innerWidth; })`);
      await s.evaluate(`document.querySelector('.photo-presets').scrollIntoView({ block: 'start' })`);
      assert.ok(await fits(".photo-presets button, .photo-slider input"), `controls fit at ${width}`);
      await s.look(`photo-edit-${width}`);
      await s.clickText("Crop picture");
      await s.until(`!!document.querySelector('.crop-frame')`, "crop dialog");
      assert.ok(await fits(".modal, .crop-stage, .crop-shapes button"), `crop fits at ${width}`);
      await s.look(`photo-crop-${width}`);
      await s.key("Escape");
      await s.key("Escape");
    }
    pass("Photo tools fit phones in both themes");
    await s.end();
  },

  async cutout(url) {
    const s = await session(url);
    await s.poster();
    const PAPER = [246, 243, 233];
    const picture = async () => layersOf(await s.active()).at(-1);
    const png = async () => decodePng(await s.exportAs("PNG"));
    const at = ({ data, width, channels }, x, y) => [...data.subarray((Math.round(y) * width + Math.round(x)) * channels, (Math.round(y) * width + Math.round(x)) * channels + 3)];
    const apart = (a, b) => Math.max(...a.map((value, c) => Math.abs(value - b[c])));
    const toast = (text) => s.until(`document.querySelector('.toast')?.textContent.includes(${JSON.stringify(text)})`, text);
    const idle = (label) => s.until(`document.querySelector('.brush-stage')?.getAttribute('aria-busy') === 'false'`, label, 600);
    const addPhoto = async (name, canvas, boards) => {
      const file = path.join(s.downloads, `${name}.png`);
      fs.writeFileSync(file, canvas.toBuffer("image/png"));
      await s.click('[aria-label="Add artboard"]');
      await s.waitPages(boards);
      await s.ready();
      await s.setFiles('input[accept="image/*"]', [file]);
      await s.until(`(() => { const project = JSON.parse(localStorage.getItem('${V2}')); return !!project.pages.find(({ id }) => id === project.activeId).json?.includes('asset:'); })()`, "photo added");
      await s.until(`!!document.querySelector('.photo-presets')`, "photo tools");
      return picture();
    };
    /** Drag across the photo in the dialog. Points are fractions of its size. */
    const drag = async (points) => {
      const box = await s.evaluate(`(() => { const { left, top, width, height } = document.querySelector('.brush-stage').getBoundingClientRect(); return { left, top, width, height }; })()`);
      const path = points.map(([x, y]) => ({ x: box.left + x * box.width, y: box.top + y * box.height }));
      await s.S("Input.dispatchMouseEvent", { type: "mousePressed", ...path[0], button: "left", buttons: 1, clickCount: 1 });
      for (const point of path) await s.S("Input.dispatchMouseEvent", { type: "mouseMoved", ...point, button: "left", buttons: 1 });
      await s.S("Input.dispatchMouseEvent", { type: "mouseReleased", ...path.at(-1), button: "left", clickCount: 1 });
      await sleep(150);
    };
    const everywhere = async (expected, label) => {
      const { width, height } = await s.active();
      await s.clickText("Preview");
      await s.until(`document.querySelector('.preview-modal img')?.complete`, "preview");
      const shown = await s.rasterize(await s.evaluate(`document.querySelector('.preview-modal img').src`), width, height);
      await s.key("Escape");
      sameLook(shown, expected, `${label} preview`, { mean: 1.5, clear: 0.01 });
      sameLook(await s.rasterize(svgUrl((await s.exportAs("SVG")).toString()), width, height), expected, `${label} SVG`, { mean: 1.5, clear: 0.01 });
      sameLook((await readPdf(await s.exportAs("PDF")))[0], expected, `${label} PDF`);
    };

    const hair = cutouts.find(({ name }) => name === "hair").make();
    const original = await addPhoto("hair", hair.canvas, 2), scale = original.scaleX;
    const spot = (image, x, y) => at(image, original.left + x * hair.pixels.width * scale, original.top + y * hair.pixels.height * scale);
    const before = await png(), plain = await s.active();
    await s.clickText("Remove background");
    await idle("subject found");
    await s.look("cutout");
    await s.clickText("Apply cutout");
    await toast("Background removed");
    const layer = await picture();
    assert.equal(layer.src, original.src, "the original file is kept");
    assert.match(layer.cutout.mask, /^asset:/);
    await sleep(400);
    const cut = await png();
    for (const [x, y] of [[0.04, 0.04], [0.95, 0.05], [0.05, 0.6], [0.95, 0.6]]) assert.ok(apart(spot(cut, x, y), PAPER) < 4, `background at ${x}, ${y}: ${spot(cut, x, y)}`);
    for (const [x, y] of [[0.5, 0.45], [0.5, 0.9], [0.5, 0.2]]) assert.ok(apart(spot(cut, x, y), spot(before, x, y)) < 6, `subject at ${x}, ${y}`);
    await everywhere(cut, "cutout");
    pass("A background is removed, and the result matches in the editor, PNG, SVG, and PDF");

    await s.undo();
    assert.equal((await s.active()).json, plain.json, "undo is exact");
    sameLook(await png(), before, "undone cutout");
    await s.redo();
    sameLook(await png(), cut, "redone cutout");
    await s.reopen();
    sameLook(await png(), cut, "reloaded cutout");
    const file = await s.saveProject();
    const clean = await session(url);
    await clean.openProject(file);
    sameLook(decodePng(await clean.exportAs("PNG")), cut, "cutout in a clean browser");
    await clean.end();
    pass("A cutout undoes exactly and survives a reload and a project file");

    await s.selectLayer(original.id);
    await s.clickText("Edit cutout");
    await idle("saved cutout opens");
    await s.clickText("Remove");
    await s.evaluate(`[...document.querySelectorAll('.photo-tool input[type=checkbox]')][0].click()`);
    await drag([[0.3, 0.95], [0.5, 0.95], [0.7, 0.95]]);
    await s.clickText("Keep");
    // Paint with the keyboard: move from the middle of the photo to its top, then dab.
    await s.evaluate(`document.querySelector('.brush-stage').focus()`);
    await drag([[0.5, 0.45]]);
    await s.evaluate(`document.querySelector('.brush-stage').focus()`);
    for (let i = 0; i < 4; i++) await s.key("ArrowUp", SHIFT);
    await s.key(" ");
    await s.look("cutout-brush");
    await s.clickText("Apply cutout");
    await toast("Background removed");
    await sleep(400);
    const painted = await png();
    assert.ok(apart(spot(painted, 0.5, 0.95), PAPER) < 4, "painted with Remove");
    assert.ok(apart(spot(painted, 0.5, 0.05), spot(before, 0.5, 0.05)) < 6, "painted with Keep from the keyboard");
    assert.ok(apart(spot(painted, 0.5, 0.45), spot(before, 0.5, 0.45)) < 6, "the rest stays");
    await s.undo();
    sameLook(await png(), cut, "undone brush");
    await s.selectLayer(original.id);
    await s.clickText("Edit cutout");
    await idle("cutout opens again");
    await s.clickText("Remove");
    await drag([[0.5, 0.45], [0.5, 0.5]]);
    await s.until(`document.querySelector('.tool-status').textContent.includes('Finding') || ![...document.querySelectorAll('.photo-tool button')].find((button) => button.textContent.trim() === 'Undo stroke').disabled`, "edges follow");
    await idle("edges found");
    await s.key("z", CTRL);
    assert.ok(await s.evaluate(`[...document.querySelectorAll('.photo-tool button')].find((button) => button.textContent.trim() === 'Undo stroke').disabled`), "a stroke undoes in the dialog");
    await s.key("Escape");
    sameLook(await png(), cut, "closing changes nothing");
    await s.selectLayer(original.id);
    await s.clickText("Edit cutout");
    await idle("cutout opens a third time");
    await s.clickText("Bring the background back");
    await sleep(400);
    assert.equal((await picture()).cutout, undefined);
    sameLook(await png(), before, "restored background");
    pass("The brush keeps and removes by mouse and keyboard, undoes strokes, and the background can come back");

    const boards = { leaves: 3, studio: 4 };
    for (const [name, count] of Object.entries(boards)) {
      const fixture = erasures.find((item) => item.name === name).make(), { width, height } = fixture.pixels;
      const photo = await addPhoto(name, fixture.canvas, count), untouched = await png();
      await s.clickText("Erase an object");
      await idle("eraser opens");
      await s.fill('[aria-label="Brush size"]', 10);
      const loop = Array.from({ length: 13 }, (_, i) => [0.45 + Math.cos(i * Math.PI / 6) * 22 / width, 0.5 + Math.sin(i * Math.PI / 6) * 22 / height]);
      await drag([[0.45, 0.5], ...loop]);
      await s.look(`erase-${name}`);
      await s.click("[data-erase]");
      await s.until(`document.querySelector('.tool-status').textContent.includes('Erased')`, "object erased", 900);
      await s.look(`erased-${name}`);
      await s.clickText("Apply");
      await toast("Object erased");
      await sleep(400);
      const result = await png(), saved = await picture();
      assert.equal(saved.src, photo.src);
      assert.equal(saved.retouch.length, 1);
      const x = photo.left + 0.45 * width * photo.scaleX, y = photo.top + 0.5 * height * photo.scaleY;
      let blue = 0;
      for (let dy = -30; dy <= 30; dy++) for (let dx = -30; dx <= 30; dx++) { const [r, g, b] = at(result, x + dx, y + dy); if (b > r + 80 && b > g + 60) blue++; }
      assert.equal(blue, 0, `${name}: nothing of the object is left`);
      if (name === "studio") assert.ok(apart(at(result, x, y), [...fixture.clean.data.subarray((225 * width + 270) * 4, (225 * width + 270) * 4 + 3)]) < 14, "the wall continues");
      await everywhere(result, name);
      await s.undo();
      sameLook(await png(), untouched, `undone ${name}`);
      await s.redo();
      await s.reopen();
      sameLook(await png(), result, `reloaded ${name}`);
      await s.selectLayer(photo.id);
    }
    pass("Painted objects are erased over texture and plain walls, match in every export, undo, and survive a reload");

    const edited = await picture();
    await s.click('[aria-label="Mono filter"]');
    await s.clickText("Remove background");
    await s.until(`!!document.querySelector('.brush-stage')`, "dialog opens");
    await idle("nothing stands out");
    assert.match(await s.evaluate(`document.querySelector('.tool-status').textContent`), /No clear subject/, "an empty wall has no subject");
    await s.evaluate(`[...document.querySelectorAll('.photo-tool input[type=checkbox]')][0].click()`);
    await s.fill('[aria-label="Brush size"]', 30);
    await drag([[0.5, 0.5]]);
    await s.clickText("Apply cutout");
    await toast("Background removed");
    await sleep(400);
    const all = await picture();
    assert.ok(all.adjust && all.cutout && all.retouch.length === 1, "edits add up");
    await everywhere(await png(), "combined");
    await s.selectLayer(edited.id);
    await s.clickText("Bring back erased objects");
    await sleep(300);
    assert.equal((await picture()).retouch, undefined);
    await s.setFiles("[data-replace-image]", [path.resolve("public/templates/media/citrus.jpg")]);
    await toast("Image replaced");
    const swapped = await picture();
    assert.ok(swapped.src !== edited.src && !swapped.cutout && !swapped.retouch, "a new picture starts without the old cutout");
    pass("Filters, cutouts, and erased areas combine, and a replacement picture starts clean");

    // A 12 megapixel photo, with the longest time the page could not respond.
    const big = await s.evaluate(`(() => { const canvas = document.createElement('canvas'); canvas.width = 4000; canvas.height = 3000; const c = canvas.getContext('2d');
      const sky = c.createLinearGradient(0, 0, 0, 3000); sky.addColorStop(0, '#9ec5dd'); sky.addColorStop(1, '#dfe9ec'); c.fillStyle = sky; c.fillRect(0, 0, 4000, 3000);
      c.fillStyle = '#a03c28'; c.beginPath(); c.arc(2000, 1600, 800, 0, 7); c.fill(); c.fillStyle = '#222'; c.fillRect(400, 500, 260, 200); return canvas.toDataURL('image/jpeg', 0.92); })()`);
    const bigFile = path.join(s.downloads, "big.jpg");
    fs.writeFileSync(bigFile, Buffer.from(big.split(",")[1], "base64"));
    await s.setFiles("[data-replace-image]", [bigFile]);
    await s.until(`JSON.parse(localStorage.getItem('${V2}')).pages.some(({ json }) => json?.includes('"width":4000') || json?.includes('3000'))`, "large photo", 600);
    await sleep(1500);
    await s.evaluate(`window.freezes = []; new PerformanceObserver((list) => window.freezes.push(...list.getEntries().map(({ duration }) => duration))).observe({ type: 'longtask' }); true`);
    let start = Date.now();
    await s.clickText("Remove background");
    await s.until(`!!document.querySelector('.brush-stage')`, "dialog opens");
    await idle("large subject");
    const found = Date.now() - start;
    await s.clickText("Apply cutout");
    await toast("Background removed");
    await s.clickText("Erase an object");
    await s.until(`!!document.querySelector('.brush-stage')`, "eraser opens");
    await idle("large eraser");
    await s.fill('[aria-label="Brush size"]', 12);
    await drag([[0.11, 0.19], [0.13, 0.2], [0.15, 0.21]]);
    start = Date.now();
    await s.click("[data-erase]");
    await s.until(`document.querySelector('.tool-status').textContent.includes('Erased')`, "large erase", 1200);
    const erased = Date.now() - start;
    await s.clickText("Apply");
    await toast("Object erased");
    await sleep(800);
    const longest = await s.evaluate(`Math.max(0, ...window.freezes)`);
    await everywhere(await png(), "large photo");
    await s.selectLayer(edited.id);
    console.log(`     12 megapixels: subject in ${found} ms, object erased in ${erased} ms, longest freeze ${Math.round(longest)} ms`);
    assert.ok(longest < 1500, `freeze ${longest}`);
    pass("A 12 megapixel photo can be cut out and repaired while the page keeps responding");

    for (const [width, height, theme] of [[390, 844, "light"], [320, 568, "dark"]]) {
      await s.viewport(width, height);
      await s.evaluate(`document.documentElement.dataset.theme = '${theme}'`);
      await sleep(300);
      await s.click('[aria-label="Open properties"]');
      await sleep(300);
      for (const [button, name] of [["Edit cutout", "cutout"], ["Erase an object", "erase"]]) {
        await s.clickText(button);
        await s.until(`!!document.querySelector('.brush-stage')`, `${name} opens`);
        await idle(name);
        assert.ok(await s.evaluate(`[...document.querySelectorAll('.modal, .brush-stage, .photo-tool button, .photo-tool input')].every((el) => { const box = el.getBoundingClientRect(); return box.width > 0 && box.left >= 0 && box.right <= innerWidth; })`), `${name} fits at ${width}`);
        const scrolls = await s.evaluate(`(() => { const modal = document.querySelector('.modal'); modal.scrollTop = 9999; const button = modal.querySelector('.modal-primary').getBoundingClientRect(); modal.scrollTop = 0; return button.bottom <= innerHeight && button.top >= 0; })()`);
        assert.ok(scrolls, `${name} can be applied at ${width}`);
        await s.look(`${name}-${width}`);
        await s.key("Escape");
      }
      await s.key("Escape");
    }
    pass("Cutout and erase tools fit phones in both themes");
    await s.end();
  },

  async templates(url) {
    const s = await session(url);
    const { templates } = read("public/templates/catalog.json");
    await s.openPanel("Templates");
    // The library opens on CVs. Industry, career stage, and ATS narrow them down.
    const cvs = templates.filter(({ category }) => category === "CVs"), cards = () => s.evaluate(`[...document.querySelectorAll('.template-card')].map(({ dataset }) => dataset.template)`);
    await s.until(`document.querySelectorAll('.template-card').length === ${cvs.length}`, "CVs listed first");
    await s.look("templates-cvs");
    assert.ok(cvs.every(({ cv }) => cv), "every CV says who it is for");
    await s.fill('[aria-label="Industry"]', "Healthcare");
    await s.until(`document.querySelectorAll('.template-card').length === ${cvs.filter(({ cv }) => cv.industry === "Healthcare").length}`, "industry filter");
    await s.fill('[aria-label="Industry"]', "");
    await s.fill('[aria-label="Career stage"]', "Executive");
    await s.until(`document.querySelectorAll('.template-card').length === ${cvs.filter(({ cv }) => cv.level === "Executive").length}`, "career stage filter");
    await s.fill('[aria-label="Career stage"]', "");
    await s.click('.cv-filters input[type="checkbox"]');
    await s.until(`document.querySelectorAll('.template-card').length === ${cvs.filter(({ cv }) => cv.ats).length}`, "ATS filter");
    assert.ok((await cards()).every((id) => cvs.find((entry) => entry.id === id).cv.ats));
    assert.equal(await s.evaluate(`document.querySelectorAll('.template-badge').length`), cvs.filter(({ cv }) => cv.ats).length, "ATS-friendly CVs are marked");
    await s.click('.cv-filters input[type="checkbox"]');
    await s.fill('[aria-label="Template category"]', "Cover letters");
    await s.until(`document.querySelectorAll('.template-card').length === ${cvs.length} && document.querySelectorAll('[data-pair]').length === ${cvs.length}`, "a letter for every CV");
    pass("CVs come first, and filter by industry, career stage, and ATS");
    const start = await s.saved();
    await s.fill('[aria-label="Template category"]', "CVs");
    await s.until(`!!document.querySelector('[data-pair="letter-nurse"]:not(:disabled)')`, "matching letter button");
    await s.click('[data-pair="letter-nurse"]');
    await s.waitPages(start.pages.length + 1);
    const letter = await s.active();
    assert.equal(letter.meta.templateId, "letter-nurse");
    assert.ok(layersOf(letter).some(({ layerName, text }) => layerName === "Name" && text === "Hannah Mbeki"), "the letter carries the CV's name");
    await s.undo();
    await s.waitPages(start.pages.length);
    pass("Each CV adds its matching cover letter in one step");
    await s.fill('[aria-label="Template category"]', "All");
    await s.until(`document.querySelectorAll('.template-card').length === ${templates.length}`, "all templates listed");
    await s.look("templates");
    await s.fill('[aria-label="Search templates"]', "citrus");
    await s.until(`document.querySelectorAll('.template-card').length < 5 && !!document.querySelector('[data-template="post-recipe"]')`, "search");
    await s.fill('[aria-label="Search templates"]', "nothing-like-this");
    await s.until(`!document.querySelector('.template-card') && /No (matching )?templates/i.test(document.querySelector('.template-library').textContent)`, "empty search");
    await s.fill('[aria-label="Search templates"]', "");
    await s.fill('[aria-label="Template category"]', "Slides");
    await s.until(`document.querySelectorAll('.template-card').length === ${templates.filter(({ category }) => category === "Slides").length}`, "category filter");
    await s.fill('[aria-label="Template category"]', "All");
    pass("Templates can be searched and filtered");
    const seen = new Set();
    const replacement = path.resolve("fixtures/v1/baseline/uploaded-images.png");
    let replaced = 0;
    for (const entry of templates) {
      const page = await s.addTemplate(entry.id);
      assert.deepEqual([page.width, page.height, page.type, page.meta.templateId], [entry.width, entry.height, entry.type, entry.id]);
      const layers = layersOf(page);
      for (const { id } of layers) { assert.ok(!seen.has(id), "layer IDs are new"); seen.add(id); }
      const media = await s.evaluate(storedAssets);
      assert.ok(entry.media.every(({ id }) => media.includes(id)), `${entry.id} media is stored`);
      const preview = await s.rasterize(`/${entry.preview}`, 160, Math.round(160 * entry.height / entry.width));
      const drawn = await s.evaluate(`(() => { const canvas = document.querySelector('.active-artboard .lower-canvas'); const out = document.createElement('canvas');
        out.width = ${preview.width}; out.height = ${preview.height}; const c = out.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(canvas, 0, 0, out.width, out.height); return out.toDataURL('image/png'); })()`);
      sameLook(decodePng(Buffer.from(drawn.split(",")[1], "base64")), preview, `${entry.id} preview`, { mean: 8, clear: 0.12 });
      const center = (layer) => [layer.left + (layer.width * layer.scaleX) / 2, layer.top + (layer.height * layer.scaleY) / 2];
      const editable = layers.filter((layer, index) => layer.type === "Textbox" && !layer.angle && !layers.slice(index + 1).some((above) => {
        const [x, y] = center(layer);
        return x > above.left && y > above.top && x < above.left + above.width * above.scaleX && y < above.top + above.height * above.scaleY;
      }));
      const target = editable.sort((a, b) => b.fontSize - a.fontSize)[0];
      await s.typeInto(target.id, "Made mine");
      assert.equal(layersOf(await s.active()).find(({ id }) => id === target.id).text, "Made mine", `${entry.id} text can be edited`);
      await s.undo();
      assert.equal((await s.active()).json, page.json, `${entry.id} text edit undoes`);
      const picture = layers.find((layer) => layer.type === "Image");
      if (picture) {
        await s.selectLayer(picture.id);
        await s.setFiles("[data-replace-image]", [replacement]);
        await s.until(`JSON.parse(JSON.parse(localStorage.getItem('${V2}')).pages.at(-1).json).objects.find(({ id }) => id === '${picture.id}').src !== '${picture.src}'`, "image replaced");
        const next = layersOf(await s.active()).find(({ id }) => id === picture.id);
        if (!picture.brand?.logo) {
          assert.ok(Math.abs(next.width * next.scaleX - picture.width * picture.scaleX) < 0.1 && Math.abs(next.height * next.scaleY - picture.height * picture.scaleY) < 0.1);
          assert.ok(Math.abs(next.scaleX - next.scaleY) < 0.001, "the new picture is not distorted");
        }
        assert.equal(next.left.toFixed(1) === picture.left.toFixed(1) || !!picture.brand?.logo, true);
        replaced++;
        await s.undo();
        assert.equal((await s.active()).json, page.json);
      }
      await s.undo();
      const now = await s.saved();
      assert.deepEqual(now.pages, start.pages, `${entry.id} is removed by one undo`);
    }
    pass(`All ${templates.length} templates open with their media, match their preview, take new text, and undo in one step`);
    assert.ok(replaced >= 30);
    pass(`Images can be replaced in the ${replaced} templates that have one`);
    await s.end();
  },

  async brand(url) {
    const s = await session(url);
    const logos = ["sunny", "harbour"].map((name, index) => {
      const file = path.join(s.downloads, `${name}.svg`);
      fs.writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" width="${index ? 300 : 120}" height="120"><rect width="100%" height="100%" rx="20" fill="${index ? "#0b3954" : "#e4572e"}"/></svg>`);
      return file;
    });
    const kits = [
      { name: "Sunny", colors: ["#c1440e", "#f2a541", "#f3ca40", "#fff8e7", "#3d1f0d"], heading: "DM Serif Display", body: "Lora", logo: logos[0] },
      { name: "Harbour", colors: ["#0b3954", "#087e8b", "#ff5a5f", "#f4fbfc", "#10212b"], heading: "Missing Grotesk", body: "Inter", logo: logos[1] },
    ];
    await s.openPanel("Brand");
    for (const kit of kits) {
      await s.clickText("New brand kit");
      await s.fill('[aria-label="Brand kit name"]', kit.name);
      for (const [index, role] of ["Primary", "Secondary", "Accent", "Background", "Text"].entries())
        await s.fill(`[aria-label="${role} color"]`, kit.colors[index]);
      await s.fill('[aria-label="Heading font"]', kit.heading);
      await s.fill('[aria-label="Body font"]', kit.body);
      await s.setFiles("[data-kit-logo]", [kit.logo]);
      await s.until(`!!document.querySelector('.kit-logo')`, "logo added");
      if (kit.name === "Sunny") await s.look("brand-editor");
      await s.clickText("Save brand kit");
      await s.until(`!!document.querySelector('[data-kit="${kit.name}"]')`, "kit saved");
    }
    pass("Two brand kits can be created with colors, fonts, and logos");
    await s.addTemplate("post-launch");
    const second = await s.addTemplate("card-studio");
    // Style one layer by hand, so it becomes an exception.
    const title = layersOf(second).filter((layer) => layer.brand?.font === "heading")[0];
    await s.selectLayer(title.id);
    await s.fill('[aria-label="Fill color"]', "#c77b59");
    await s.evaluate("document.activeElement.blur()");
    assert.deepEqual(layersOf(await s.active()).find(({ id }) => id === title.id).brand.manual, ["color"]);
    const before = await s.saved();
    const apply = async (name, { scope = "project", manual = false, look } = {}) => {
      await s.openPanel("Brand");
      await s.until(`!!document.querySelector('[aria-label="Apply ${name}"]')`, "brand panel");
      await s.click(`[aria-label="Apply ${name}"]`);
      await s.evaluate(`document.querySelector('input[name="brand-scope"][value="${scope}"]').click()`);
      if (manual) await s.evaluate(`document.querySelector('.modal .check-field input').click()`);
      await sleep(100);
      const ready = `!!document.querySelector('.modal-primary') && document.querySelector('.brand-preview')?.getAttribute('aria-busy') === 'false'`;
      await s.until(ready, "brand preview", 300);
      if (look) await s.look(look);
      return s.evaluate(`document.querySelectorAll('[data-brand-preview]').length`);
    };
    const confirm = async () => { await s.evaluate(`document.querySelector('.modal-primary').click()`); await s.until(`!document.querySelector('.modal')`, "brand applied"); await sleep(400); };
    const check = (project, kit, heading) => {
      for (const page of project.pages) for (const layer of layersOf(page)) {
        if (!layer.brand) continue;
        if (layer.brand.font === "heading") assert.equal(layer.fontFamily, heading);
        if (layer.brand.font === "body") assert.equal(layer.fontFamily, kit.body);
        if (layer.brand.color && layer.id !== title.id && typeof layer.fill === "string" && layer.type === "Textbox")
          assert.equal(layer.fill, kit.colors[["primary", "secondary", "accent", "background", "text"].indexOf(layer.brand.color)]);
      }
    };
    assert.equal(await apply("Sunny", { look: "brand-apply" }), 3, "every artboard is previewed");
    await confirm();
    const sunny = await s.saved();
    check(sunny, kits[0], "DM Serif Display");
    assert.equal(layersOf(sunny.pages[2]).find(({ id }) => id === title.id).fill, "#c77b59", "manual styling is kept");
    assert.ok(sunny.pages.every((page) => page.meta.kitId));
    await apply("Harbour", { look: "brand-missing-font" });
    assert.ok(await s.evaluate(`!!document.querySelector('[aria-label="Replacement for Missing Grotesk"]')`), "a missing font asks for a choice");
    await s.fill('[aria-label="Replacement for Missing Grotesk"]', "Space Grotesk");
    await s.until(`document.querySelector('.brand-preview').getAttribute('aria-busy') === 'false'`, "preview again", 300);
    await confirm();
    const harbour = await s.saved();
    check(harbour, kits[1], "Space Grotesk");
    const logo = (project) => layersOf(project.pages[2]).find((layer) => layer.brand?.logo);
    assert.notEqual(logo(harbour).src, logo(sunny).src);
    const shown = (layer) => [layer.width * layer.scaleX, layer.height * layer.scaleY];
    assert.ok(shown(logo(harbour))[0] <= shown(logo(sunny))[0] + 0.1, "a wide logo stays inside the same space");
    pass("Switching kits restyles three artboards, asks about a missing font, and keeps manual styling");
    await s.undo();
    assert.deepEqual((await s.saved()).pages, sunny.pages);
    await s.undo();
    assert.deepEqual((await s.saved()).pages, before.pages);
    await s.redo();
    await s.redo();
    assert.deepEqual((await s.saved()).pages, harbour.pages);
    pass("Each brand change is one undo step");
    await apply("Harbour", { manual: true });
    assert.equal(await s.evaluate(`document.querySelector('[aria-label="Replacement for Missing Grotesk"]').value`), "Space Grotesk", "the earlier choice is remembered");
    await confirm();
    const included = layersOf((await s.saved()).pages[2]).find(({ id }) => id === title.id);
    assert.notEqual(included.fill, "#c77b59");
    assert.equal(included.brand.manual, undefined);
    pass("Manual styling can be included on request");
    await s.selectLayer(title.id);
    await apply("Sunny", { scope: "selection" });
    await confirm();
    const selected = await s.saved();
    assert.notEqual(layersOf(selected.pages[2]).find(({ id }) => id === title.id).fill, included.fill);
    assert.deepEqual(selected.pages.slice(0, 2), harbour.pages.slice(0, 2), "other artboards are untouched");
    pass("A kit can be applied to the selection only");
    const file = await s.saveProject();
    await s.reopen();
    assert.deepEqual((await s.saved()).pages, selected.pages);
    await s.openPanel("Brand");
    await s.until(`document.querySelectorAll('.kit-card').length === 2`, "kits survive reload");
    pass("Brand kits and branded artboards survive a reload");
    await s.end();
    const clean = await session(url);
    await clean.openProject(file);
    await clean.openPanel("Brand");
    await clean.until(`document.querySelectorAll('.kit-card').length >= 1`, "kits travel with the project file");
    pass("The project file carries the brand kits it uses");
    await clean.end();
  },

  async fonts(url) {
    const s = await session(url);
    const project = read(fixture("botanical-poster"));
    project.pages[0].json = project.pages[0].json.replaceAll('"fontFamily":"Georgia"', '"fontFamily":"Nonexistent Serif"');
    const file = path.join(s.downloads, "missing.framelab");
    fs.writeFileSync(file, JSON.stringify(project));
    await s.openProject(file);
    await s.until(`document.querySelector('.modal')?.textContent.includes('Some fonts are missing')`, "missing font choice");
    await s.look("missing-fonts");
    await s.fill('[aria-label="Replacement for Nonexistent Serif"]', "Playfair Display");
    await s.clickText("Use these fonts");
    await s.until(`localStorage.getItem('${V2}').includes('Playfair Display')`, "font replaced");
    assert.ok(!(await s.saved()).pages[0].json.includes("Nonexistent"));
    await s.undo();
    assert.ok((await s.saved()).pages[0].json.includes("Nonexistent"));
    pass("Opening a project with a missing font asks for a replacement, and the change can be undone");
    await s.end();
  },

  async resize(url) {
    const s = await session(url);
    const id = (name) => ({ id: name, layerName: name, originX: "left", originY: "top", scaleX: 1, scaleY: 1 });
    const garden = `data:image/jpeg;base64,${fs.readFileSync("public/images/garden.jpg").toString("base64")}`;
    const botanical = read(fixture("botanical-poster"));
    const photo = layersOf(botanical.pages[0]).find((layer) => layer.type === "Image");
    const text = (name, value, rest) => ({ type: "Textbox", ...id(name), text: value, fontFamily: "Arial", fontSize: 40, fill: "#1d2a22", lineHeight: 1.16, styles: [], ...rest });
    const square = (objects, name = "Square") => ({ version: 1, name: `Resize ${name}`, activeId: "one", pages: [{ id: "one", name, width: 1080, height: 1080, json: JSON.stringify({ version: "7.4.0", objects, background: "#ffffff" }) }] });
    const load = async (project) => { const file = path.join(s.downloads, `case-${Date.now()}.framelab`); fs.writeFileSync(file, JSON.stringify(project)); await s.openProject(file);
      // Handwritten files gain Fabric's default values the first time they are saved.
      await s.evaluate("document.activeElement?.blur()"); await s.key("s", CTRL); };
    const resize = async (presets, look) => {
      const count = (await s.saved()).pages.length;
      await s.evaluate(`(() => { const button = [...document.querySelectorAll('button')].find((item) => item.textContent.trim() === 'Resize and copy'); if (!button) throw Error('Missing Resize and copy'); button.click(); })()`);
      await s.until(`!!document.querySelector('.size-list')`, "resize dialog");
      for (const name of presets) await s.evaluate(`[...document.querySelectorAll('.size-option')].find((item) => item.querySelector('strong')?.textContent === '${name}').querySelector('input').click()`);
      await sleep(120);
      if (look) await s.look(look);
      await s.evaluate(`document.querySelector('.modal-primary').click()`);
      await s.waitPages(count + presets.length);
      await s.until(`!document.querySelector('.modal')`, "dialog closes");
      await s.ready();
      await sleep(300);
      return (await s.saved()).pages;
    };
    const box = (layer) => ({ left: layer.left, top: layer.top, right: layer.left + layer.width * layer.scaleX, bottom: layer.top + layer.height * layer.scaleY });
    await load(square([
      { type: "Image", ...id("bleed"), src: photo.src, left: 0, top: 0, width: 750, height: 750, scaleX: 1.44, scaleY: 1.44, cropX: 120, cropY: 0, layout: { focal: { x: 0.5, y: 0.2 } } },
      { type: "Rect", ...id("panel"), left: 0, top: 700, width: 1080, height: 380, fill: "#f6f3e9", strokeWidth: 0 },
      text("heading", "A surprisingly long heading that has to wrap over several lines before it ends", { left: 72, top: 740, width: 900, fontSize: 56 }),
      { type: "Group", ...id("tilted"), left: 830, top: 80, width: 150, height: 150, angle: 18, objects: [
        { type: "Rect", ...id("tile"), left: -75, top: -75, width: 150, height: 150, fill: "#c77b59", strokeWidth: 0 },
        { type: "Circle", ...id("dot"), left: -40, top: -40, radius: 40, fill: "#ffffff", strokeWidth: 0 }] },
      { type: "Image", ...id("logo"), src: garden, left: 972, top: 990, width: 400, height: 400, cropX: 0, cropY: 0, scaleX: 0.18, scaleY: 0.18, brand: { logo: true } },
    ]));
    const [original] = (await s.saved()).pages;
    const [kept, ...copies] = await resize(["Story", "Landscape post"], "resize-dialog");
    assert.deepEqual(kept, original, "the original is intact");
    assert.deepEqual(copies.map(({ width, height }) => [width, height]), [[1080, 1920], [1200, 630]]);
    for (const copy of copies) {
      const layers = layersOf(copy), at = Object.fromEntries(layers.map((layer) => [layer.layerName, layer]));
      assert.equal(layers.length, 5);
      assert.ok(layers.every((layer) => !["bleed", "panel", "heading", "tilted", "logo"].includes(layer.id)), "copies have their own layer IDs");
      const bleed = box(at.bleed);
      assert.ok(Math.abs(bleed.left) < 0.5 && Math.abs(bleed.top) < 0.5 && Math.abs(bleed.right - copy.width) < 1 && Math.abs(bleed.bottom - copy.height) < 1, "the photo still covers the artboard");
      assert.ok(Math.abs(at.bleed.scaleX - at.bleed.scaleY) < 0.001, "the photo is cropped, not stretched");
      assert.ok(Math.abs(at.heading.scaleX - at.heading.scaleY) < 0.001);
      const heading = box(at.heading), panel = box(at.panel);
      assert.ok(heading.left >= 0 && heading.right <= copy.width + 1 && heading.top >= panel.top - 1 && heading.bottom <= copy.height + 1, "the heading fits in its panel");
      assert.equal(at.tilted.angle, 18);
      assert.ok(Math.abs(at.tilted.scaleX - at.tilted.scaleY) < 0.001);
      const logo = box(at.logo), margins = [copy.width - logo.right, copy.height - logo.bottom];
      assert.ok(margins.every((margin) => margin >= 5 && margin <= 60), `the logo stays in its corner: ${margins}`);
      assert.equal(copy.meta.sourceId, original.id);
      assert.equal(copy.meta.review, undefined, "nothing needs review");
    }
    await s.click('[aria-label="Fit all artboards"]');
    await sleep(500);
    await s.look("resize-result");
    const heading = layersOf(copies[0]).find(({ layerName }) => layerName === "heading");
    await s.typeInto(heading.id, "Still editable");
    assert.equal(layersOf(await s.active()).find(({ id }) => id === heading.id).text, "Still editable");
    await s.undo();
    await s.undo();
    assert.deepEqual((await s.saved()).pages, [original]);
    pass("A square becomes an editable story and landscape in one step, and one undo removes both");

    const words = Array.from({ length: 48 }, (_, index) => `word${index}`).join(" ");
    await load(square([
      text("story", words, { left: 60, top: 20, width: 960, fontSize: 64, layout: { minFont: 64 } }),
      text("fine", "Tiny print", { left: 60, top: 1000, width: 400, fontSize: 24, layout: { maxFont: 8 } }),
    ], "Long text"));
    const [, squeezed] = await resize(["Landscape post"]);
    const kinds = squeezed.meta.review.map(({ kind }) => kind);
    assert.ok(kinds.includes("overflow"), `overflow is flagged: ${kinds}`);
    assert.ok(kinds.includes("small-text"), `small text is flagged: ${kinds}`);
    assert.ok(await s.evaluate(`!!document.querySelector('.review-list')`));
    await s.look("resize-review");
    await s.click(".review-item");
    const reviewed = await s.evaluate(`document.querySelectorAll('.review-list li').length`);
    await s.click(".review-list li .icon-button");
    await s.until(`document.querySelectorAll('.review-list li').length === ${reviewed - 1}`, "flag resolved");
    await s.undo();
    assert.equal(await s.evaluate(`document.querySelectorAll('.review-list li').length`), reviewed);
    pass("Text that cannot fit, or becomes too small, is flagged for review");

    await load(square([
      { type: "Rect", ...id("left"), left: 100, top: 400, width: 120, height: 120, fill: "#234b37", strokeWidth: 0, layout: { h: "right", v: "bottom" } },
      text("note", "Pinned", { left: 100, top: 100, width: 300, layout: { h: "center" } }),
    ], "Anchors"));
    const [, pinned] = await resize(["Story"]);
    const at = Object.fromEntries(layersOf(pinned).map((layer) => [layer.layerName, layer]));
    assert.ok(box(at.left).right > 1080 * 0.1 && Math.abs((box(at.note).left + box(at.note).right) / 2 - 540) < 2, "a chosen anchor is used");
    assert.ok(box(at.left).bottom > 1100);
    await s.evaluate(`[...document.querySelectorAll('button')].find((item) => item.textContent.trim() === 'Resize and copy').click()`);
    await s.until(`!!document.querySelector('.size-custom input')`, "dialog");
    await s.click(".size-custom input");
    await s.fill(".custom-size label:nth-child(1) input", 9000);
    assert.equal(await s.evaluate(`document.querySelector('.modal-primary').disabled`), true, "sizes are limited");
    await s.fill(".custom-size label:nth-child(1) input", 300);
    await s.fill(".custom-size label:nth-child(2) input", 250);
    await s.evaluate(`document.querySelector('.modal-primary').click()`);
    await s.waitPages(3);
    assert.deepEqual((({ width, height }) => [width, height])(await s.active()), [300, 250]);
    pass("Chosen anchors and custom sizes are respected");
    await s.end();
  },

  async demo(url) {
    const s = await session(url);
    await s.openPanel("Brand");
    await s.clickText("New brand kit");
    await s.fill('[aria-label="Brand kit name"]', "Release");
    await s.fill('[aria-label="Primary color"]', "#6b2d5c");
    await s.fill('[aria-label="Background color"]', "#fdf3e7");
    await s.clickText("Save brand kit");
    const poster = await s.addTemplate("poster-garden");
    await s.openPanel("Brand");
    await s.until(`!!document.querySelector('[aria-label="Apply Release"]')`, "saved kit");
    await s.click('[aria-label="Apply Release"]');
    await s.evaluate(`document.querySelector('input[name="brand-scope"][value="artboard"]').click()`);
    await s.until(`document.querySelector('.brand-preview').getAttribute('aria-busy') === 'false' && !!document.querySelector('[data-brand-preview]')`, "preview", 300);
    await s.evaluate(`document.querySelector('.modal-primary').click()`);
    await s.until(`!document.querySelector('.modal')`, "applied");
    assert.notEqual((await s.active()).json, poster.json);
    await s.evaluate(`[...document.querySelectorAll('button')].find((item) => item.textContent.trim() === 'Resize and copy').click()`);
    await s.until(`!!document.querySelector('.size-list')`, "sizes");
    for (const name of ["Square post", "Story"]) await s.evaluate(`[...document.querySelectorAll('.size-option')].find((item) => item.querySelector('strong')?.textContent === '${name}').querySelector('input').click()`);
    await sleep(100);
    await s.evaluate(`document.querySelector('.modal-primary').click()`);
    await s.waitPages(4);
    await s.ready();
    for (const page of (await s.saved()).pages.slice(1)) {
      await s.selectPage(page.id);
      const png = decodePng(await s.exportAs("PNG"));
      assert.deepEqual([png.width, png.height], [page.width, page.height]);
      const svg = (await s.exportAs("SVG")).toString();
      sameLook(await s.rasterize(svgUrl(svg), page.width, page.height), png, `${page.name} SVG and PNG`, { mean: 2.5, clear: 0.02 });
      sameLook((await readPdf(await s.exportAs("PDF")))[0], png, `${page.name} PDF and PNG`);
    }
    await s.click('[aria-label="Fit all artboards"]');
    await sleep(500);
    await s.look("release-demo");
    pass("A poster takes a saved brand, becomes two social sizes, and every size exports");
    await s.end();
  },

  async pdf(url) {
    const s = await session(url);
    let next = 0;
    const text = (value, left, top, width, rest = {}) => ({ type: "Textbox", id: `words-${next++}`, text: value, left, top, width, fontFamily: "Inter", fontSize: 13, fill: "#1d2a22", lineHeight: 1.3, styles: [], ...rest });
    const box = (left, top, width, height, fill, rest = {}) => ({ type: "Rect", id: `shape-${next++}`, left, top, width, height, fill, strokeWidth: 0, ...rest });
    const heading = { fontFamily: "Lora", fontWeight: "700", fontSize: 18, fill: "#234b37" };
    // The sidebar is added last and the name in the middle, so layer order is not reading order.
    const first = [
      box(0, 0, 250, 1123, "#e5e6d6"),
      text("Experience", 290, 190, 440, heading),
      { type: "Line", id: "rule", x1: -220, y1: 0, x2: 220, y2: 0, left: 290, top: 218, stroke: "#c77b59", fill: "#c77b59", strokeWidth: 2 },
      text("Senior Engineer, AV Tooling", 290, 232, 300, { fontWeight: "700" }),
      text("2021 – 2024", 640, 232, 110, { textAlign: "right" }),
      text("Cut build times by 40% and led the move to typed interfaces across To, Wa, and Ty teams without stopping releases.", 290, 254, 460, { textAlign: "justify" }),
      text("Engineer, Wave Labs", 290, 320, 300, { fontWeight: "bold" }),
      text("2018 – 2021", 640, 320, 110, { textAlign: "right" }),
      text("Built the billing service and its tests.", 290, 342, 460, { styles: [{ start: 0, end: 5, style: { fontWeight: "bold", fill: "#c77b59" } }] }),
      text("AMINA VALE", 290, 60, 460, { ...heading, fontFamily: "Playfair Display", fontSize: 44 }),
      text("PLATFORM ENGINEER", 290, 124, 460, { charSpacing: 180, fontFamily: "DM Sans" }),
      text("Skills", 30, 300, 190, heading),
      text("TypeScript\nPostgreSQL\nObservability", 30, 330, 190, { underline: true }),
      text("Contact", 30, 60, 190, heading),
      text("amina@example.com", 30, 92, 190, { link: "amina@example.com", fontFamily: "Arial" }),
      text("example.com/amina", 30, 114, 190, { link: "example.com/amina", fontStyle: "italic" }),
    ];
    const second = [
      text("Words in Georgia stay readable", 60, 60, 500, { fontFamily: "Georgia", fontSize: 24 }),
      text("مهندسة برمجيات", 60, 110, 500, { fontFamily: "Arial", fontSize: 24 }),
      { type: "Group", id: "badge", left: 500, top: 300, width: 200, height: 80, angle: 12, link: "javascript:alert(1)", objects: [
        box(-100, -40, 200, 80, "#234b37", { rx: 16, ry: 16 }), text("Open to work", -80, -12, 160, { fill: "#ffffff", textAlign: "center", fontFamily: "Oswald", fontSize: 18 })] },
      text("Half faded", 60, 400, 300, { opacity: 0.5, fontSize: 40, fontFamily: "Montserrat" }),
      text("Covered words", 60, 500, 300, { fontSize: 30 }),
      box(60, 515, 120, 60, "#c77b59"),
      text("مرحبا وأهلا", 60, 600, 400, { fontFamily: "Arial", fontSize: 24, direction: "rtl", textAlign: "right" }),
    ];
    const page = (id, objects) => ({ id, name: id, type: "artboard", width: 794, height: 1123, json: JSON.stringify({ version: "7.4.0", objects, background: "#ffffff" }) });
    const file = path.join(s.downloads, "cv.framelab");
    fs.writeFileSync(file, JSON.stringify({ version: 2, name: "Amina CV", activeId: "one", pages: [page("one", first), page("two", second), { ...page("other", []), width: 540, height: 700 }] }));
    await s.openProject(file);
    const raw = await s.exportAs("PDF");
    const pages = await readPdf(raw);
    pages.forEach((item, index) => fs.writeFileSync(path.join(shots, `cv-pdf-${index + 1}.png`), item.png()));
    assert.equal(pages.length, 2, "both A4 pages export together, without the artboard of another size");
    for (const { box: [, , width, height] } of pages)
      assert.ok(Math.abs(width - 595.28) < 0.5 && Math.abs(height - 841.89) < 0.5, `A4 in points, not ${width} × ${height}`);
    const order = ["Contact", "amina@example.com", "example.com/amina", "Skills", "TypeScript", "PostgreSQL", "AMINA VALE", "PLATFORM ENGINEER",
      "Experience", "Senior Engineer, AV Tooling", "2021 – 2024", "Cut build times", "Engineer, Wave Labs", "2018 – 2021", "Built the billing service"];
    const places = order.map((words) => pages[0].text.indexOf(words));
    assert.ok(places.every((place, index) => place > (index ? places[index - 1] : -1)), `reading order: ${places}\n${pages[0].text}`);
    assert.ok(pages[0].text.replace(/\s+/g, " ").includes("led the move to typed interfaces across To, Wa, and Ty teams"), "wrapped lines stay whole sentences");
    for (const words of ["Words in Georgia stay readable", "Open to work", "Half faded", "Covered words"]) assert.ok(pages[1].text.includes(words), `${words} can be selected: ${pages[1].text}`);
    assert.ok(/مهندسة/.test(pages[1].text) || /مهندسة/.test([...pages[1].text].reverse().join("")), `Arabic can be found: ${pages[1].text}`);
    assert.deepEqual(pages[0].links.map(({ url }) => url), ["mailto:amina@example.com", "https://example.com/amina"]);
    assert.deepEqual(pages[1].links, [], "unsafe addresses are dropped");
    const [left, bottom, right, top] = pages[0].links[0].rect;
    assert.ok(Math.abs(left - 30 * 0.75) < 1 && right > left + 60 && right < 190 && top > bottom && Math.abs(841.9 - top - 92 * 0.75) < 6, `the link covers its words: ${pages[0].links[0].rect}`);
    assert.ok(raw.length < 400_000, `a CV stays small: ${raw.length}`);
    pass("A two-page CV exports as one A4 PDF with selectable text in reading order and working links");

    const looks = [sameLook(pages[0], decodePng(await s.exportAs("PNG")), "CV page 1", { mean: 0.6, clear: 0.006 })];
    await s.selectPage("two");
    looks.push(sameLook(pages[1], decodePng(await s.exportAs("PNG")), "CV page 2", { mean: 0.6, clear: 0.006 }));
    console.log(JSON.stringify(looks));
    pass("PDF pages match the canvas, including kerning, justified lines, opacity, groups, and covered words");

    await s.openPanel("Templates");
    await s.until(`!!document.querySelector('.paper-options button')`, "paper sizes");
    await s.look("paper-options");
    await s.clickText("A4 page");
    await s.waitPages(4);
    await s.ready();
    const sheet = await s.active();
    assert.deepEqual([sheet.width, sheet.height, JSON.parse(sheet.json).background], [794, 1123, "#ffffff"]);
    await s.openPanel("Text");
    await s.clickText("Add a headingH1");
    await s.until(`!!document.querySelector('[aria-label="Font family"]')`, "new text");
    const layer = async (index = -1) => layersOf(await s.active()).at(index);
    assert.equal((await layer()).fontFamily, "Lora", "document text uses a font the PDF can include");
    const before = await layer();
    await s.fill('[aria-label="Width"]', 200);
    const narrow = await layer();
    assert.equal(narrow.scaleX, 1, "letters are not stretched");
    assert.ok(Math.abs(narrow.width - 200) < 60 && narrow.height > before.height, "the text wraps onto more lines");
    assert.equal(await s.evaluate(`document.querySelector('[aria-label="Height"]').disabled`), true);
    await s.fill('[aria-label="Link address"]', "not an address");
    assert.equal((await layer()).link, undefined);
    assert.ok(await s.evaluate(`!!document.querySelector('#link-note.field-error')`));
    await s.fill('[aria-label="Link address"]', "example.org/work");
    assert.equal((await layer()).link, "example.org/work");
    await s.evaluate(`document.querySelector('[aria-label="Link address"]').scrollIntoView({ block: "center" })`);
    await s.look("link-field");
    await s.reopen();
    assert.equal((await layer()).link, "example.org/work", "links survive a reload");
    await s.openPanel("Shapes");
    await s.click('[aria-label="Add line"]');
    await s.fill('[aria-label="Fill color"]', "#c77b59");
    assert.equal((await layer()).stroke, "#c77b59", "lines take the chosen color");
    await s.click('[aria-label="Add artboard"]');
    await s.waitPages(5);
    await s.ready();
    const after = (await s.saved()).pages;
    assert.deepEqual(after.map(({ width }) => width), [794, 794, 540, 794, 794]);
    await s.evaluate("document.activeElement?.blur()");
    await s.fill('[aria-label="Page size"]', "letter");
    assert.deepEqual((({ width, height }) => [width, height])(await s.active()), [816, 1056]);
    pass("A4 and Letter pages, text width, links, and line color work from the editor");

    await s.addTemplate("card-tech");
    const bold = layersOf(await s.active()).find((item) => item.fontWeight === "700");
    await s.selectLayer(bold.id);
    assert.equal(await s.evaluate(`document.querySelector('[aria-label="Bold text"]').getAttribute('aria-pressed')`), "true");
    await s.click('[aria-label="Bold text"]');
    assert.equal(layersOf(await s.active()).find(({ id }) => id === bold.id).fontWeight, "normal", "one click removes bold");
    const kept = await s.saved();
    await s.setFiles('input[accept=".framelab,.json"]', [file]);
    await s.until(`!!document.querySelector('[data-replace-project]')`, "question before replacing");
    await s.look("replace-project");
    await s.click('[aria-label="Close dialog"]');
    assert.deepEqual((await s.saved()).pages, kept.pages, "closing the question keeps the project");
    await s.clickText("Export");
    await s.fill(".modal-field:nth-of-type(1) select", "PDF");
    await s.look("export-pdf");
    pass("Bold turns off in one click, and opening a project asks before replacing the current one");
    await s.end();
  },

  /** Every template, exported as PDF and compared with its PNG. */
  async pdftemplates(url) {
    const s = await session(url);
    await s.poster();
    const { templates } = JSON.parse(fs.readFileSync("public/templates/catalog.json", "utf8"));
    const misses = [];
    for (const { id } of templates.filter((entry, index) => process.env.ALL_TEMPLATES || index % 6 === 0)) {
      await s.addTemplate(id);
      const scale = id.startsWith("cv-") ? 2 : 1;
      const [pdf] = await readPdf(await s.exportAs("PDF"), scale), png = decodePng(await s.exportAs("PNG", scale));
      const { mean, clear } = compare(pdf, png);
      if (mean > 1.2 || clear > 0.012) { misses.push(`${id} ${mean.toFixed(2)} ${clear.toFixed(4)}`); fs.writeFileSync(path.join(shots, `pdf-${id}.png`), pdf.png()); }
      const words = layersOf(await s.active()).filter((item) => item.type === "Textbox").flatMap(({ text }) => text.split(/\s+/));
      const found = pdf.text.replace(/\s+/g, "");
      if (words.some((word) => !found.includes(word))) misses.push(`${id} lost ${words.filter((word) => !found.includes(word))}`);
      await s.evaluate(`document.querySelector('[aria-label="Delete artboard"]').click()`);
      await s.waitPages(1);
    }
    assert.deepEqual(misses, []);
    pass("Templates look the same in PDF and PNG, and keep every word");
    await s.end();
  },

  async boards(url) {
    const s = await session(url);
    for (const id of ["post-grow", "post-quote", "post-sale", "post-launch", "post-recipe", "post-hiring", "post-tips", "post-event", "slide-title"]) await s.addTemplate(id);
    const project = await s.saved();
    assert.equal(project.pages.length, 10);
    assert.equal(await s.evaluate(`document.querySelectorAll('.upper-canvas').length`), 6, "only six canvases stay live");
    await s.until(`document.querySelectorAll('.artboard-resting').length === 4 && [...document.querySelectorAll('.artboard-resting img')].length === 4`, "the rest are pictures");
    await s.click('[aria-label="Fit all artboards"]');
    await sleep(400);
    await s.look("many-artboards");
    const resting = await s.evaluate(`document.querySelector('.artboard-resting').dataset.artboardId`);
    await s.selectPage(resting);
    assert.equal(await s.evaluate(`document.querySelectorAll('.upper-canvas').length`), 6);
    assert.deepEqual((await s.saved()).pages, project.pages, "opening an artboard is not an edit");
    await s.click('[aria-label="Add circle"]').catch(async () => { await s.click('.tool-rail [aria-label="Shapes"]'); await s.click('[aria-label="Add circle"]'); });
    const edited = (await s.saved()).pages.find(({ id }) => id === resting);
    await s.selectPage(project.pages.at(-1).id);
    for (let index = 1; index < 8; index++) await s.selectPage(project.pages[index].id);
    await s.undo();
    const undone = (await s.saved()).pages.find(({ id }) => id === resting);
    assert.notEqual(undone.json, edited.json);
    assert.equal(undone.json, project.pages.find(({ id }) => id === resting).json, "undo reaches an artboard that is not live");
    pass("Ten artboards keep six live canvases, and edits and undo reach all of them");
    await s.selectPage(project.pages[1].id);
    await s.clickText("Duplicate");
    await s.waitPages(11);
    await s.evaluate(`document.querySelector('[aria-label="Delete artboard"]').click()`);
    await s.waitPages(10);
    await s.undo();
    await s.undo();
    assert.deepEqual((await s.saved()).pages, project.pages);
    pass("Artboards can be duplicated and deleted, one undo step each");
    await s.end();
  },

  async present(url) {
    const s = await session(url), files = fs.mkdtempSync(path.join(downloadsRoot, "media-"));
    /** Four seconds of a quiet tone, and a one-second recording of a moving red square. */
    const tone = path.join(files, "tone.wav"), film = path.join(files, "film.webm");
    const rate = 8000, samples = Buffer.alloc(rate * 4 * 2), head = Buffer.alloc(44);
    for (let i = 0; i < rate * 4; i++) samples.writeInt16LE(Math.round(Math.sin(i / 6) * 4000), i * 2);
    head.write("RIFF", 0); head.writeUInt32LE(36 + samples.length, 4); head.write("WAVEfmt ", 8);
    head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(rate, 24);
    head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(samples.length, 40);
    fs.writeFileSync(tone, Buffer.concat([head, samples]));
    fs.writeFileSync(film, Buffer.from(await s.evaluate(`(async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }), context = canvas.getContext('2d');
      const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: 'video/webm' }), parts = [];
      recorder.ondataavailable = ({ data }) => parts.push(data);
      let frame = 0;
      const timer = setInterval(() => { context.fillStyle = '#d02020'; context.fillRect(0, 0, 320, 180); context.fillStyle = '#ffffff'; context.fillRect(frame++ * 4 % 300, 80, 20, 20); }, 33);
      recorder.start(); await new Promise((resolve) => setTimeout(resolve, 1500)); recorder.stop();
      await new Promise((resolve) => { recorder.onstop = resolve; }); clearInterval(timer);
      const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
      return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
    })()`), "base64"));

    const names = ["title", "agenda", "section", "big-number", "comparison", "photo-text", "quote", "three-points", "timeline", "thanks"];
    for (const name of names) await s.addTemplate(`slide-${name}`);
    const tab = (name) => s.clickText(name, "document.querySelector('.properties-tabs')");
    const slide = async () => (await s.active()).meta?.slide;
    await tab("Slide");
    // The starter artboard stays in the project but is not part of the deck.
    const [starter, ...deck] = (await s.saved()).pages;
    const check = (text) => s.evaluate(`[...document.querySelectorAll('.slide-panel .check-field')].find((item) => item.textContent.startsWith(${JSON.stringify(text)})).querySelector('input').click()`);
    await s.selectPage(starter.id);
    await check("Skip when presenting");
    assert.deepEqual(await slide(), { skip: true });

    await s.selectPage(deck[0].id);
    await s.fill('textarea[aria-label="Speaker notes"]', "Welcome everyone.\nThen introduce the team.");
    await s.setFiles("[data-add-sound]", [tone]);
    await s.until(`JSON.parse(localStorage.getItem('${V2}')).pages[1].meta?.slide?.audio?.name === 'tone.wav'`, "sound added");
    await check("Repeat");
    await check("Keep playing on the next slides");
    assert.equal((await slide()).audio.keep, true);
    const words = layersOf(await s.active()).filter(({ type }) => type === "Textbox").slice(0, 2);
    for (const [index, { id }] of words.entries()) {
      await s.selectLayer(id);
      await s.fill('[aria-label="Entrance effect"]', index ? "wipe" : "rise");
      if (index) await s.fill('[aria-label="Entrance start"]', "after");
      await s.fill('[aria-label="Length (seconds)"]', 1.5);
    }
    const entrances = async () => layersOf(await s.active()).filter(({ entrance }) => entrance).map(({ id, entrance }) => [id, entrance]);
    assert.deepEqual(await entrances(), [[words[0].id, { effect: "rise", start: "click", seconds: 1.5 }], [words[1].id, { effect: "wipe", start: "after", seconds: 1.5 }]]);
    await s.look("slide-panel");
    await s.click('.entrance-list li:nth-child(2) [aria-label$="earlier"]');
    assert.deepEqual((await entrances()).map(([, { order }]) => order), [1, 0]);
    await s.undo();
    assert.deepEqual((await entrances()).map(([, { order }]) => order), [undefined, undefined], "reordering is one undo step");

    await s.selectPage(deck[1].id);
    await s.fill('[aria-label="Transition"]', "push");
    await s.fill('[aria-label="Transition length (seconds)"]', 0.8);
    await check("Move on by itself");
    await s.fill('[aria-label="Show for (seconds)"]', 2);
    assert.deepEqual(await slide(), { transition: "push", seconds: 0.8, advance: 2 });
    await s.selectPage(deck[2].id);
    await s.fill('[aria-label="Transition"]', "fade");
    await s.setFiles("[data-add-video]", [film]);
    await s.until(`JSON.parse(localStorage.getItem('${V2}')).pages[3].json.includes('film.webm')`, "video added");
    for (const [index, kind] of [[3, "wipe"], [4, "zoom"]]) { await s.selectPage(deck[index].id); await s.fill('[aria-label="Transition"]', kind); }
    pass("Notes, transitions, timing, entrances, sound, and video are set from the Slide tab");

    await s.click('[aria-label="Sort slides"]');
    await s.until(`document.querySelectorAll('.slide-grid li').length === 11 && document.querySelectorAll('.slide-grid img').length === 11`, "sorter");
    await s.look("slide-sorter");
    const order = async () => (await s.saved()).pages.map(({ id }) => id), first = await order();
    await s.click('.slide-grid li:nth-child(11) [aria-label$="earlier"]');
    assert.deepEqual((await order()).slice(-2), [first[10], first[9]]);
    await s.evaluate(`(() => { const [from, to] = [11, 3].map((at) => document.querySelector('.slide-grid li:nth-child(' + at + ')')), dataTransfer = new DataTransfer();
      window.dropOn = () => { for (const type of ['dragover', 'drop']) to.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer })); };
      from.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer })); })()`);
    await sleep(80);
    await s.evaluate(`window.dropOn()`);
    await sleep(150);
    assert.equal((await order())[2], first[9], "dragging puts a slide in the chosen place");
    await s.key("Escape");
    await s.undo();
    await s.undo();
    assert.deepEqual(await order(), first);
    pass("Slides are sorted by dragging or buttons, one undo step each");

    const before = await s.saved(), undoable = await s.evaluate(`document.querySelector('[aria-label="Undo (Ctrl Z)"]').disabled`);
    const pictures = {};
    for (const index of [0, 5]) { await s.selectPage(deck[index].id); const file = await s.exportAs("PNG"); fs.writeFileSync(path.join(shots, `present-export-${index}.png`), file); pictures[index] = decodePng(file); }
    // Count what is heard, since the sound has no element on the page.
    await s.evaluate(`(() => { window.heard = new Set(); const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () { window.heard.add(this); return play.call(this); }; })()`);
    const show = `document.querySelector('.presenter')`;
    const at = (index) => s.until(`${show}?.dataset.slide === '${index}' && ${show}.dataset.ready === 'true' && document.querySelectorAll('.show-frame').length === 1`, `slide ${index + 1}`);
    const press = async (selector) => {
      const point = await s.evaluate(`(() => { const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; })()`);
      for (const type of ["mousePressed", "mouseReleased"]) await s.S("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
      await sleep(150);
    };
    const bar = (label) => press(`.presenter-bar [aria-label="${label}"]`);
    const sound = `[...window.heard].find((item) => item instanceof HTMLAudioElement)`;
    const motion = () => s.evaluate(`${show}.getAnimations({ subtree: true }).filter(({ effect, playState }) => effect.target.closest('.show-slide, .show-frame') && playState !== 'finished').map(({ currentTime, playState }) => [playState, currentTime])`);
    const shown = (index) => s.evaluate(`[...document.querySelectorAll('.show-layer')].filter((layer) => getComputedStyle(layer).visibility === 'hidden').length`).then((hidden) => assert.equal(hidden, index));

    // Windows servers often turn animations off, and browsers then ask pages for less motion. These checks
    // need motion, so they ask for it whatever the computer is set to.
    const fullMotion = { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] };
    await s.S("Emulation.setEmulatedMedia", fullMotion);
    await s.S("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, screenWidth: 1920, screenHeight: 1080, deviceScaleFactor: 1, mobile: false });
    await s.selectPage(deck[0].id);
    await press('[aria-label="Present from the first slide"]');
    await at(0);
    assert.equal(await s.evaluate(`document.fullscreenElement === ${show}`), true, "it opens fullscreen");
    await s.until(`${sound}?.currentTime > 0.2`, "sound plays");
    await shown(2);
    await s.key("ArrowRight");
    await sleep(300);
    const [[running]] = await motion();
    assert.equal(running, "running");
    await s.key("p");
    const held = await motion(), heldSound = await s.evaluate(`${sound}.currentTime`);
    await sleep(600);
    assert.deepEqual(await motion(), held, "pausing holds the entrance where it is");
    assert.ok(held.every(([state]) => state === "paused"));
    assert.equal(await s.evaluate(`${sound}.currentTime`), heldSound, "pausing holds the sound");
    await s.look("present-paused");
    await s.key("p");
    await s.until(`document.querySelectorAll('.show-layer').length && !${show}.getAnimations({ subtree: true }).some(({ effect }) => effect.target.closest('.show-slide'))`, "entrances finish");
    await shown(0);
    await s.S("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 5 });
    await s.until(`getComputedStyle(document.querySelector('.presenter-bar')).opacity === '0'`, "controls fade away");
    const screenshot = async () => decodePng(Buffer.from((await s.S("Page.captureScreenshot", { format: "png" })).data, "base64"));
    await s.look("present-finished");
    sameLook(await screenshot(), pictures[0], "a slide after its entrances and its export", { mean: 1, clear: 0.005 });
    pass("Entrances play in order, pause exactly, and end on the saved design");

    // Watch from before the key, so a busy computer cannot miss the moment both slides are on screen.
    await s.evaluate(`(() => { window.pushed = false; const observer = new MutationObserver(() => {
      if (document.querySelectorAll('.show-frame').length === 2) { window.pushed = true; observer.disconnect(); } });
      observer.observe(${show}, { childList: true, subtree: true }); })()`);
    await s.key("ArrowRight");
    await s.until(`window.pushed`, "both slides are on screen during a push").catch(async (error) => {
      await s.look("present-stuck");
      throw new Error(`${error.message}, with ${await s.evaluate(`JSON.stringify({ slide: ${show}?.dataset.slide, ready: ${show}?.dataset.ready,
        frames: document.querySelectorAll('.show-frame').length, calm: matchMedia('(prefers-reduced-motion: reduce)').matches })`)}`);
    });
    await at(1);
    await bar("Pause");
    await sleep(2600);
    assert.equal(await s.evaluate(`${show}.dataset.slide`), "1", "a paused timed slide does not move on");
    await bar("Resume");
    await at(2);
    await s.until(`document.querySelector('.show-video video')?.currentTime > 0.2`, "video plays");
    assert.ok(await s.evaluate(`!${sound}.paused`), "sound carries on across slides");
    await s.look("present-video");
    await s.key("ArrowLeft");
    await at(1);
    await s.key("ArrowLeft");
    await at(0);
    await shown(0);
    await s.key("ArrowLeft");
    await at(0);
    await shown(2);
    for (let index = 0; index < 2; index++) await s.key("ArrowRight");
    await at(1);
    await at(2);
    for (let index = 3; index < 10; index++) { await s.key(" "); await at(index); }
    await s.key("ArrowRight");
    await s.until(`${show}.textContent.includes('End of the presentation')`, "the end");
    assert.ok(await s.evaluate(`${sound}.paused`), "sound stops at the end");
    await s.key("ArrowLeft");
    await at(9);
    // Editing keys must not reach the design behind the slides.
    for (const key of ["Delete", "t", "v"]) await s.key(key);
    await s.key("z", CTRL);
    await s.key("n");
    assert.equal(await s.evaluate(`document.querySelector('.presenter-notes').textContent`), "No notes for this slide.");
    await s.key("Home");
    await at(0);
    assert.match(await s.evaluate(`document.querySelector('.presenter-notes').textContent`), /^Welcome everyone/);
    await s.look("present-notes");
    await s.evaluate(`(() => { const open = window.open; window.open = (...args) => (window.notesWindow = open.apply(window, args)); })()`);
    await s.S("Input.dispatchMouseEvent", { type: "mouseMoved", x: 900, y: 500 });
    await press(".presenter-wide");
    const aside = `window.notesWindow?.document.body.textContent`;
    await s.until(`${aside}?.includes('Welcome everyone') && ${aside}.includes('Next: ')`, "notes window");
    assert.equal(await s.evaluate(`!!document.querySelector('.presenter-notes')`), false);
    await s.evaluate(`[...window.notesWindow.document.querySelectorAll('button')].find((item) => item.textContent === 'Next').click()`);
    await s.until(`!document.querySelector('.show-layer[style*="hidden"]')`, "the notes window moves the show on");
    await s.evaluate(`window.notesWindow.dispatchEvent(new window.notesWindow.KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }))`);
    await at(1);
    await s.until(`${aside}.includes('Slide 2 / 10')`, "notes follow the slides");
    await s.key("Home");
    await at(0);
    await s.key("Escape");
    if (await s.evaluate(`!!${show}`)) await s.key("Escape");
    await s.until(`!${show} && !document.fullscreenElement`, "the show closes");
    await s.until(`window.notesWindow.closed`, "the notes window closes too");
    const after = await s.saved();
    assert.deepEqual(after.pages, before.pages, "presenting does not change the design");
    assert.equal(await s.evaluate(`document.querySelector('[aria-label="Undo (Ctrl Z)"]').disabled`), undoable);
    assert.equal(await s.evaluate(`document.activeElement.getAttribute('aria-label')`), "Present from the first slide", "focus returns");
    assert.ok(await s.evaluate(`[...window.heard].every((item) => item.paused)`), "nothing keeps playing");
    pass("A ten-slide deck plays with transitions, timing, sound, and video, goes back, and exits without changing the design");

    await s.S("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await press('[aria-label="Present from the first slide"]');
    await at(0);
    await s.key("ArrowRight");
    const moves = await s.evaluate(`${show}.getAnimations({ subtree: true }).flatMap(({ effect }) => effect.getKeyframes()).filter(({ transform, clipPath }) => transform || clipPath).length`);
    assert.equal(moves, 0);
    await s.until(`![...document.querySelectorAll('.show-layer')].some((layer) => getComputedStyle(layer).visibility === 'hidden')`, "layers appear");
    await sleep(1800);
    await s.key("ArrowRight");
    await at(1);
    await s.key("Escape");
    await s.S("Emulation.setEmulatedMedia", fullMotion);
    pass("Reduced motion shows every slide and layer without movement");

    const handout = async (layout) => {
      await s.clickText("Export");
      await s.fill(".modal-field:nth-of-type(1) select", "PDF");
      await s.fill('.modal [aria-label="Pages"]', "all");
      await s.fill('.modal [aria-label="Layout"]', layout);
      const pdf = await readPdf(fs.readFileSync(await s.download(".pdf", () => s.clickText("Download PDF"))));
      await s.until(`!document.querySelector('.modal')`, "export dialog closes");
      return pdf;
    };
    const notes = await handout("notes"), three = await handout("three"), six = await handout("six");
    assert.deepEqual([notes, three, six].map(({ length }) => length), [10, 4, 2], "skipped slides are left out");
    assert.match(notes[0].text, /Welcome everyone[\s\S]*Then introduce the team/);
    const title = words[0].text.split(/\s+/)[0];
    for (const pdf of [notes, three, six]) assert.ok(pdf[0].text.includes(title), "slide words stay searchable");
    fs.writeFileSync(path.join(shots, "handout-notes.png"), notes[0].png());
    fs.writeFileSync(path.join(shots, "handout-three.png"), three[0].png());
    fs.writeFileSync(path.join(shots, "handout-six.png"), six[0].png());
    pass("Handouts print with notes, writing lines, or six to a page, and keep searchable text");

    const file = await s.saveProject(), other = await session(url);
    await other.openProject(file);
    assert.deepEqual((await other.saved()).pages, before.pages);
    const used = [...new Set(JSON.stringify(before.pages).match(/asset:[a-f0-9]{64}/g))].map((item) => item.slice(6)).sort();
    assert.deepEqual((await other.evaluate(storedAssets)).filter((id) => used.includes(id)).sort(), used, "sound and video arrive with the file");
    await other.reopen();

    await other.viewport(390, 844, true);
    await other.S("Emulation.setTouchEmulationEnabled", { enabled: true });
    await other.menu("Present");
    await other.until(`${show}?.dataset.slide === '0' && ${show}.dataset.ready === 'true'`, "plays on a phone");
    const swipe = async (from, to) => {
      await other.S("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from, y: 300 }] });
      for (let step = 1; step <= 5; step++) await other.S("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from + (to - from) * step / 5, y: 302 }] });
      await other.S("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await sleep(250);
    };
    await swipe(320, 80);
    await swipe(320, 80);
    await other.until(`${show}.dataset.slide === '1'`, "swiping goes on");
    await other.until(`${show}.dataset.slide === '2'`, "the timed slide moves on");
    await swipe(80, 320);
    await other.until(`${show}.dataset.slide === '1'`, "swiping goes back");
    assert.ok(await other.evaluate(`(() => { const box = document.querySelector('.presenter-bar').getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight; })()`), "controls fit");
    await other.look("present-phone");
    await other.evaluate(`document.querySelector('[aria-label="End presentation"]').click()`);
    await other.menu("Sort slides");
    await sleep(200);
    await other.look("slide-sorter-phone");
    assert.ok(await other.evaluate(`document.documentElement.scrollWidth <= innerWidth`));
    assert.deepEqual((await other.saved()).pages, before.pages);
    await other.end();
    pass("A deck travels in a project file with its sound and video, and swipes on a phone");
    await s.end();
  },

  async release(url) {
    const get = async (file) => { const response = await fetch(new URL(file, url)); return { status: response.status, headers: response.headers, body: Buffer.from(await response.arrayBuffer()) }; };
    const home = await get("/"), html = home.body.toString();
    assert.match(home.headers.get("content-security-policy"), /script-src 'self';/);
    assert.equal(home.headers.get("x-content-type-options"), "nosniff");
    for (const [, file] of html.matchAll(/(?:href|src)="(\/[^"]+)"/g)) assert.equal((await get(file)).status, 200, `${file} exists`);
    const { icons } = JSON.parse((await get("/site.webmanifest")).body);
    for (const { src, sizes } of icons) { const { width, height } = decodePng((await get(src)).body); assert.equal(`${width}x${height}`, sizes); }
    const share = decodePng((await get("/share.png")).body);
    assert.deepEqual([share.width, share.height], [1200, 630]);
    const missing = await get("/no-such-page");
    assert.equal(missing.status, 404);
    assert.match(missing.body.toString(), /This page does not exist/);
    const { dependencies } = read("package.json"), licenses = (await get("/licenses.txt")).body.toString();
    for (const name of Object.keys(dependencies).filter((item) => /fontsource|^(react|fabric|pdf-lib|zustand|idb|lucide-react)$/.test(item))) assert.ok(licenses.includes(`\n${name} `), `${name} is credited`);
    pass("The site sends its security rules, and its icons, sharing picture, licenses, and missing-page message exist");

    const s = await session(url);
    await s.visit();
    const { version } = read("package.json");
    assert.ok(!await s.evaluate(`/\\bJD\\b|Personal project/.test(document.body.innerText)`), "no placeholder profile");
    await s.click('[aria-label="About FrameLab"]');
    assert.match(await s.evaluate(`document.querySelector('.modal').innerText`), new RegExp(`Version ${version.replaceAll(".", "\\.")}[\\s\\S]*only in this browser`));
    await s.look("about");
    const local = await s.evaluate(`[...document.querySelectorAll('.about-links a')].map((link) => link.getAttribute('href')).filter((href) => href.startsWith('/'))`);
    assert.equal(local.length, 2);
    const copy = read(await s.download(".framelab", () => s.clickText("Download project")));
    assert.equal(copy.version, 2);
    await s.clickText("Keyboard shortcuts", "document.querySelector('.modal')");
    assert.equal(await s.evaluate(`document.querySelector('.modal').getAttribute('aria-label')`), "Keyboard shortcuts");
    await s.key("Escape");
    await s.viewport(390, 844, true);
    await s.menu("About FrameLab");
    assert.ok(await s.evaluate(`document.querySelector('.modal').scrollWidth <= document.querySelector('.modal').clientWidth`), "fits a phone");
    await s.look("about-phone");
    for (const scheme of ["light", "dark"]) for (const file of [...local, "/no-such-page"]) {
      await s.S("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
      await s.goto(new URL(file, url).href);
      assert.ok(await s.evaluate(`document.documentElement.scrollWidth <= innerWidth && !!document.querySelector('h1')`), `${file} fits a phone`);
      await s.look(`page${file.replace(/\W+/g, "-")}-${scheme}`);
    }
    await s.viewport(1440, 900);
    await s.goto(new URL("/privacy.html", url).href);
    await s.look("page-privacy-wide");
    pass("About, privacy, and credits open on a computer and a phone, in both themes");
    await s.end();
  },

  async website(url) {
    const s = await session(url), at = (address) => new URL(address, url).href, path = () => s.evaluate("location.pathname");
    const go = async (address) => { await s.goto(at(address)); await sleep(150); };
    const follow = async (selector, to) => { await s.click(selector); await s.until(`location.pathname === ${JSON.stringify(to)} && document.readyState === 'complete'`, to, 300); };
    const editorReady = () => s.until(`!!document.querySelector('.cv-form') && !!localStorage.getItem('${V2}')`, "CV editor");
    const loaded = () => s.evaluate(`performance.getEntriesByType('resource').map(({ name }) => new URL(name).pathname)`);

    await s.newcomer();
    await go("/");
    assert.equal(await path(), "/", "a new visitor sees the landing page");
    const scripts = (await loaded()).filter((file) => file.endsWith(".js")), sizes = await Promise.all(scripts.map(async (file) => (await (await fetch(at(file))).arrayBuffer()).byteLength));
    assert.ok(!scripts.some((file) => /editor|react|canvas/.test(file)) && sizes.reduce((sum, size) => sum + size, 0) < 20_000, `the landing page loads only its own script: ${scripts}`);
    await s.look("website-home");
    await s.click('[data-look="cv-consultant"]');
    assert.match(await s.evaluate("document.querySelector('#same').src"), /same\/cv-consultant\.webp$/);
    assert.equal(await s.evaluate("document.querySelector('[data-look=\"cv-consultant\"]').getAttribute('aria-pressed')"), "true");
    pass("The landing page opens without the editor's code, and shows one CV in several templates");

    await follow(".hero .button", "/start/");
    await follow(".card:not([hidden]) a", "/editor/");
    await editorReady();
    // A template opens filled in, as its picture shows.
    const [opened, ...more] = (await s.saved()).pages;
    assert.deepEqual([opened.type, more.length], ["cv", 0]);
    assert.match(opened.name, / example$/);
    assert.ok(readCv(opened.json).person.name.length > 3, "the CV has the example's words");
    assert.equal(await s.evaluate("location.search"), "");
    await s.reload(); await editorReady();
    assert.equal((await s.saved()).pages.length, 1, "reloading does not add the CV again");
    pass("A new visitor reaches a filled-in, editable CV in two clicks");

    await s.fill('[data-field="name"]', "Robin Test");
    await sleep(700);
    await s.goto(at("/"));
    await s.until("location.pathname === '/editor/'", "back to saved work"); await editorReady();
    assert.equal(await s.evaluate(`document.querySelector('[data-field="name"]').value`), "Robin Test");
    await follow(".brand", "/");
    assert.equal(await s.evaluate("document.querySelector('[data-saved]').hidden"), false, "the website links back to saved work");
    pass("Returning visitors land on their work, and can still open the landing page");

    await go("/start/");
    await s.evaluate("(() => { const list = document.querySelector('#answers [name=language]'); list.value = 'ar'; list.dispatchEvent(new Event('change', { bubbles: true })); })()");
    assert.ok(await s.evaluate("location.search.includes('language=ar') && document.querySelector('#suggestions .card:not([hidden]) a').href.includes('language=ar')"), "Arabic reaches the address and the links");
    await go("/start/?industry=Healthcare&level=Mid-career&country=GB");
    const shown = () => s.evaluate("[...document.querySelectorAll('#suggestions .card:not([hidden])')].map(({ dataset }) => dataset.id)");
    assert.equal((await shown()).length, 3);
    assert.equal((await shown())[0], "cv-nurse");
    await s.fill('[name="industry"]', "Technology");
    await s.fill('[name="country"]', "US");
    await s.click('[name="words"][value="example"]');
    assert.match(await s.evaluate("location.search"), /industry=Technology.*country=US.*words=example/);
    assert.match(await s.evaluate("document.querySelector('#advice').textContent"), /US Letter/);
    const [best] = await shown();
    await s.look("website-start");
    await follow(".card:not([hidden]) a", "/editor/");
    await s.until(`JSON.parse(localStorage.getItem('${V2}')).pages.length === 2`, "the example is added");
    const example = await s.active();
    assert.deepEqual([example.type, example.width, JSON.parse(example.json).look.template], ["cv", 816, best]);
    assert.ok(JSON.parse(example.json).person.name.length > 3, "the example has words");
    assert.match((await s.saved()).pages[0].json, /Robin Test/);
    pass("Answers change the suggestions, and an example is added beside saved work");

    await go("/cv-templates/");
    const cards = () => s.evaluate("[...document.querySelectorAll('#gallery .card:not([hidden])')].map(({ dataset }) => [dataset.industry, dataset.level, dataset.ats])");
    const all = (await cards()).length;
    assert.equal(await s.evaluate("document.querySelector('#count').textContent"), `${all} templates`);
    await s.click('[name="ats"]');
    assert.ok((await cards()).every(([, , ats]) => ats === "true") && (await cards()).length < all);
    await s.fill('[name="industry"]', "Technology");
    assert.ok((await cards()).every(([industry]) => industry === "Technology"));
    await s.reload();
    assert.ok((await cards()).length && (await cards()).every(([industry, , ats]) => industry === "Technology" && ats === "true"), "filters survive a reload");
    await s.fill('[name="level"]', "Executive");
    assert.equal((await cards()).length, 0);
    await s.look("website-none");
    await s.click("#clear");
    assert.equal((await cards()).length, all);
    await follow('[data-id="cv-graduate"] a', "/cv-templates/graduate/");
    await s.look("website-template");
    const before = (await s.saved()).pages.length;
    await follow(".pair a", "/editor/");
    await s.until(`JSON.parse(localStorage.getItem('${V2}')).pages.length === ${before + 1}`, "CV and letter");
    const paired = (await s.saved()).pages.at(-1);
    assert.equal(paired.type, "cv");
    assert.equal(readCv(paired.json).letters.length, 1, "the letter is part of the CV");
    assert.ok(readCv(paired.json).person.name.length > 3, "the template opens filled in, as its picture shows");
    pass("The gallery filters by job, stage, and ATS, and a template opens filled in, with its matching letter");

    for (const kind of ["board", "doc", "sheet", "artboard"]) {
      const count = (await s.saved()).pages.length;
      await s.goto(at(`/editor/?new=${kind}`));
      await s.until(`JSON.parse(localStorage.getItem('${V2}')).pages.length === ${count + 1}`, kind);
      assert.equal((await s.active()).type, kind);
    }
    pass("The website's More tools links open a whiteboard, document, spreadsheet, and design");

    for (const [width, height] of [[1440, 900], [390, 844]]) for (const theme of ["light", "dark"]) {
      await s.viewport(width, height, width < 500);
      await s.S("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] });
      for (const file of ["/?home", "/start/", "/cv-templates/", "/cv-templates/classic/", "/cv-templates/for/finance/"]) {
        await go(file);
        const wide = await s.evaluate("document.documentElement.scrollWidth - innerWidth");
        assert.ok(wide <= 0, `${file} is ${wide}px too wide at ${width}`);
        await s.evaluate("Promise.all([...document.images].map((image) => { image.loading = 'eager'; return image.decode(); })).then(() => true)");
        if (width < 500) await s.look(`website${file.replace(/\W+/g, "-")}${theme}`);
      }
    }
    pass("Every kind of website page fits a computer and a phone in both themes, with all its pictures");
    await s.end();
  },

  async mycvs(url) {
    const s = await session(url), names = () => s.saved().then(({ pages }) => pages.map(({ name }) => name));
    await s.newcomer();
    await s.goto(new URL("?new=cv&template=cv-classic&words=example", url).href);
    await s.until(`!!document.querySelector('.cv-form') && !!localStorage.getItem('${V2}')`, "example");
    for (const label of ["Present from the first slide", "Add artboard", "Add whiteboard", "Sort slides", "Snapping"]) assert.equal(await s.evaluate(`!!document.querySelector('[aria-label="${label}"]')`), false, `${label} is not on a CV's screen`);
    assert.equal(await s.evaluate("!!document.querySelector('.tool-rail')?.offsetParent"), false, "nor are the drawing tools");
    await s.click('[aria-label="Project menu"]');
    assert.equal(await s.evaluate("document.querySelector('.more-tools').open"), false);
    await s.evaluate("document.querySelector('.more-tools summary').click()");
    await s.look("more-tools");
    await s.clickText("New document", "document.querySelector('.more-tools')");
    await s.waitPages(2);
    assert.equal(await s.evaluate("!!document.querySelector('[aria-label=\"Add whiteboard\"]')"), true, "other pages keep their buttons");
    pass("CV screens leave out the general tools, which are under More tools");

    await s.clickText("My CVs");
    const modal = (expression) => s.evaluate(`document.querySelector('.cvs')${expression}`);
    assert.match(await modal(".innerText"), /only in this browser/);
    await s.click('[aria-label="Duplicate Classic example"]');
    await s.waitPages(3);
    await s.fill('[aria-label="Name of Classic example copy"]', "For the bakery");
    assert.deepEqual(await names(), ["Classic example", "For the bakery", "Document"]);
    await s.look("my-cvs");
    await s.click('.cvs [aria-label="Delete Classic example"]');
    assert.deepEqual(await names(), ["For the bakery", "Document"]);
    assert.equal(await s.evaluate("document.activeElement.textContent"), "Undo", "the keyboard moves to Undo");
    await s.clickText("Undo", "document.querySelector('.cvs')");
    assert.deepEqual(await names(), ["Classic example", "For the bakery", "Document"]);
    const file = await s.download(".framelab", () => s.clickText("Download a backup"));
    assert.equal(read(file).pages.length, 3);
    await s.until("/is up to date/.test(document.querySelector('.cvs').innerText)", "backup noted");
    await s.fill('[aria-label="Name of For the bakery"]', "For the cafe");
    assert.match(await modal(".innerText"), /changes since your last backup/);
    await s.click('[aria-label="Open For the cafe"]');
    assert.equal((await s.active()).name, "For the cafe");
    pass("My CVs lists, renames, copies, deletes, restores, and opens CVs, and says when a backup is out of date");

    await s.clickText("My CVs");
    for (const name of ["Classic example", "Document", "For the cafe"]) await s.click(`.cvs [aria-label="Delete ${name}"]`);
    assert.deepEqual(await names(), ["My CV"]);
    assert.ok(!(await s.saved()).pages[0].json.includes("Holloway"));
    await s.clickText("Undo", "document.querySelector('.cvs')");
    assert.deepEqual(await names(), ["For the cafe"]);
    await s.key("Escape");
    // The editor's own Delete works on the only page too, and an empty CV takes its place.
    await s.click("#cv-tab-finish");
    await s.click('[aria-label="Delete CV"]');
    const named = async (list) => { for (let tries = 0; tries < 40 && (await names()).join() !== list.join(); tries++) await sleep(250); assert.deepEqual(await names(), list); };
    await named(["My CV"]);
    assert.ok(!(await s.saved()).pages[0].json.includes("Holloway"));
    assert.equal(await s.evaluate("document.querySelector('#cv-tab-content').ariaSelected"), "true", "the empty CV opens at its first step");
    await s.click('[aria-label="Undo (Ctrl Z)"]');
    await named(["For the cafe"]);
    pass("Delete in the CV editor works on someone's only CV, and Undo brings it back");

    // Every page in the bar of pages has its own delete button, so a page nobody needs goes in one click.
    await s.click('[aria-label="Add CV"]');
    await s.waitPages(2);
    const [, added] = await names();
    await s.click('.page-delete[aria-label="Delete For the cafe"]');
    await named([added]);
    assert.match(await s.evaluate("document.body.innerText"), /For the cafe deleted\. Undo brings it back\./);
    await s.until("document.activeElement?.matches('.page-tab.selected .page-open')", "the keyboard moves to the page that is open now");
    await s.click('[aria-label="Undo (Ctrl Z)"]');
    await named(["For the cafe", added]);
    // The Delete key works on a page in the bar too, and the last page makes way for an empty CV, as everywhere.
    await s.evaluate(`document.querySelector('.page-delete[aria-label="Delete ${added}"]').previousElementSibling.focus()`);
    await s.key("Delete");
    await named(["For the cafe"]);
    await s.click('.page-delete[aria-label="Delete For the cafe"]');
    await named(["My CV"]);
    await s.click('[aria-label="Undo (Ctrl Z)"]');
    await named(["For the cafe"]);
    pass("Each page in the pages bar deletes with its own button or the Delete key, and Undo brings it back");
    await s.viewport(390, 844, true);
    await s.menu("My CVs");
    assert.ok(await s.evaluate("document.querySelector('.modal').scrollWidth <= document.querySelector('.modal').clientWidth"), "fits a phone");
    await s.look("my-cvs-phone");
    pass("Deleting the last CV leaves an empty one, undo brings it back, and the list fits a phone");
    await s.end();
  },

  async whiteboard(url) {
    const s = await session(url);
    const board = async () => (await s.saved()).pages.find(({ type }) => type === "board");
    const all = async () => layersOf(await board());
    const kinds = async (kind) => (await all()).filter((layer) => kind === "connector" ? layer.connector : layer.panel?.kind === kind);
    const by = async (text) => { const found = []; const look = (list) => list.forEach((layer) => { if (layer.text === text) found.push(layer); if (layer.objects) look(layer.objects); }); look(await all()); return found[0]; };
    const box = () => s.evaluate(`(() => { const { left, top, width, height } = document.querySelector('.board .upper-canvas').getBoundingClientRect(); return { left, top, width, height }; })()`);
    const mouse = (type, x, y, more = {}) => s.S("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, ...more });
    const drag = async (from, to, more) => {
      await s.S("Input.dispatchMouseEvent", { type: "mouseMoved", ...from });
      await mouse("mousePressed", from.x, from.y, more);
      for (let i = 1; i <= 8; i++) await mouse("mouseMoved", from.x + (to.x - from.x) * i / 8, from.y + (to.y - from.y) * i / 8, more);
      await mouse("mouseReleased", to.x, to.y, more);
      await sleep(250);
    };
    const tap = async (at, more) => { await s.S("Input.dispatchMouseEvent", { type: "mouseMoved", ...at }); await mouse("mousePressed", at.x, at.y, more); await mouse("mouseReleased", at.x, at.y, more); await sleep(200); };
    /** Work out where a board point is on screen by finding a layer in its picture of the board. */
    const view = async () => { const { left, top, width, height } = await box(); const zoom = Number((await s.evaluate(`document.querySelector('.zoom-value').textContent`)).replace("%", "")) / 100; return { left, top, width, height, zoom }; };

    await s.click('[aria-label="Add whiteboard"]');
    await s.until(`!!document.querySelector('.board .upper-canvas') && !document.querySelector('.canvas-loading')`, "board opens");
    // A new board shows its origin in the middle at 100%.
    const at = async (x, y) => { const { left, top, width, height } = await box(); return { x: left + width / 2 + x, y: top + height / 2 + y }; };
    const note = async (text) => {
      await s.evaluate(`document.activeElement?.blur()`);
      await s.key("n");
      await s.until(`document.activeElement?.tagName === 'TEXTAREA'`, "note is ready for typing");
      await s.S("Input.insertText", { text });
      await s.key("Escape");
      await sleep(150);
    };
    await note("Alpha");
    await note("Beta");
    await note("Gamma");
    assert.deepEqual((await kinds("note")).map(({ text }) => text), ["Alpha", "Beta", "Gamma"]);
    const [alpha, beta, gamma] = await kinds("note");
    assert.ok(beta.left >= alpha.left + alpha.width && gamma.left >= beta.left + beta.width, "notes are placed beside each other");
    const centerOf = async (text) => { const layer = await by(text); return at(layer.left + layer.width / 2, layer.top + layer.height / 2); };
    await s.key("Escape");
    await s.click('.board-bar [aria-label="Connect"]');
    await tap(await centerOf("Alpha"));
    await s.look("board-connecting");
    await tap(await centerOf("Beta"));
    let [line] = await kinds("connector");
    assert.deepEqual(line.connector, { from: alpha.id, to: beta.id });
    const from = await centerOf("Beta");
    await drag(from, { x: from.x + 60, y: from.y + 210 });
    const moved = await by("Beta"), [rerouted] = await kinds("connector");
    assert.ok(moved.top > beta.top + 150, "the note moved");
    assert.notDeepEqual(rerouted.path, line.path, "its connector followed");
    const ending = rerouted.path.find(([command]) => command === "C").slice(-2), target = { left: moved.left, right: moved.left + moved.width, top: moved.top, bottom: moved.top + moved.height };
    assert.ok(ending[0] >= target.left - 8 && ending[0] <= target.right + 8 && ending[1] >= target.top - 8 && ending[1] <= target.bottom + 8, "the arrow ends at the note");
    await s.undo();
    assert.deepEqual((await kinds("connector"))[0].path, line.path, "one undo puts both back");
    await s.redo();
    await s.reopen();
    assert.deepEqual((await kinds("connector"))[0].path, rerouted.path);
    pass("Notes are added by keyboard, connected by clicking, and connectors follow in one undo step");

    // Reopening fits the board, so points need its zoom and middle.
    const onScreen = async (x, y) => {
      const { left, top, width, height, zoom } = await view(), layers = (await all()).filter((layer) => layer.visible !== false);
      const l = Math.min(...layers.map((layer) => layer.left)), r = Math.max(...layers.map((layer) => layer.left + layer.width * layer.scaleX));
      const t = Math.min(...layers.map((layer) => layer.top)), b = Math.max(...layers.map((layer) => layer.top + layer.height * layer.scaleY));
      return { x: left + width / 2 + (x - (l + r) / 2) * zoom, y: top + height / 2 + 32 + (y - (t + b) / 2) * zoom };
    };
    const spot = async (text) => { const layer = await by(text); return onScreen(layer.left + layer.width / 2, layer.top + layer.height / 2); };
    await s.click('[aria-label="Show the whole whiteboard"]');
    await tap(await spot("Alpha"));
    await tap(await spot("Gamma"), { modifiers: SHIFT });
    await s.click('[aria-label="Group or ungroup"]').catch(async () => { await s.clickText("Arrange", "document.querySelector('.properties-tabs')"); await s.clickText("Group / ungroup"); await s.clickText("Design", "document.querySelector('.properties-tabs')"); });
    const grouped = (await all()).find(({ type }) => type === "Group");
    assert.deepEqual(grouped?.objects.map(({ text, panel }) => [text, panel.kind]), [["Alpha", "note"], ["Gamma", "note"]]);
    const beforeMove = (await kinds("connector"))[0];
    assert.deepEqual(beforeMove.connector, { from: alpha.id, to: beta.id }, "grouping keeps the connector");
    for (let i = 0; i < 3; i++) await s.key("ArrowUp", SHIFT);
    assert.notDeepEqual((await kinds("connector"))[0].path, beforeMove.path, "connectors follow a note inside a group");
    const kept = await all();
    await s.reopen();
    await s.until(`!!document.querySelector('.board .upper-canvas')`, "board reopens");
    assert.deepEqual(await all(), kept, "grouped notes survive a reload");
    const file = await s.saveProject(), other = await session(url);
    await other.openProject(file);
    assert.deepEqual(layersOf((await other.saved()).pages.find(({ type }) => type === "board")), kept, "and a project file");
    await other.end();
    await tap(await spot("Beta"));
    await s.key("Delete");
    assert.equal((await kinds("connector")).length, 0, "a connector goes with its note");
    await s.undo();
    assert.equal((await kinds("connector")).length, 1);
    pass("Grouped notes keep their connectors, and survive a reload and a project file");

    await s.key("Escape");
    await s.key("a", CTRL);
    await s.key("d", CTRL);
    await sleep(300);
    const copies = await kinds("connector"), ids = (list) => list.flatMap((layer) => [layer.id, ...ids(layer.objects ?? [])]);
    assert.equal(copies.length, 2, "copying connected notes copies their connector");
    const everyId = ids(await all());
    assert.equal(new Set(everyId).size, everyId.length, "copies get their own ids");
    for (const end of ["from", "to"]) {
      assert.ok(everyId.includes(copies[1].connector[end]));
      assert.notEqual(copies[1].connector[end], copies[0].connector[end], "the copy connects the copies");
    }
    await s.undo();
    assert.equal((await kinds("connector")).length, 1, "one undo removes the copies");

    await s.key("Escape");
    await s.click('[aria-label="Show the whole whiteboard"]');
    await tap(await spot("Beta"));
    await s.click('.board-bar [role="group"] .board-swatch:nth-of-type(3)');
    const tinted = await by("Beta");
    assert.notEqual(tinted.backgroundColor, beta.backgroundColor);
    await drag(await onScreen(tinted.left + tinted.width, tinted.top + tinted.height), await onScreen(tinted.left + tinted.width + 90, tinted.top + tinted.height + 60));
    const grown = await by("Beta");
    assert.ok(grown.width > tinted.width + 40 && grown.panel.height > tinted.panel.height + 25, `a corner resizes the note: ${grown.width} × ${grown.panel.height}`);
    assert.deepEqual([grown.scaleX, grown.scaleY, grown.fontSize], [1, 1, beta.fontSize], "without stretching its text");
    const [bent] = await kinds("connector");
    await s.selectLayer(bent.id);
    await s.fill('[aria-label="Connector shape"]', "straight");
    await s.fill('[aria-label="Arrowheads"]', "both");
    const [straight] = await kinds("connector");
    assert.deepEqual(straight.connector, { ...bent.connector, shape: "straight", ends: "both" });
    assert.ok(!straight.path.some(([command]) => command === "C"), "a straight connector has no curve");
    await s.look("board-styled");
    await s.clickText("Preview");
    await s.until(`document.querySelector('.modal img')?.naturalWidth > 100`, "preview shows the board");
    await s.look("board-preview");
    await s.key("Escape");
    pass("Copies, colors, corner resizing, connector styles, and the preview work");

    await s.key("Escape");
    await s.key("d");
    const { left, top, width, height } = await box();
    await drag({ x: left + width / 2 - 200, y: top + height - 140 }, { x: left + width / 2 + 200, y: top + height - 120 });
    await s.key("Escape");
    const drawing = (await all()).find(({ layerName }) => layerName === "Drawing");
    assert.ok(drawing && drawing.width > 100 && !drawing.fill, "drawing is saved as a line");
    await s.undo();
    assert.ok(!(await all()).some(({ layerName }) => layerName === "Drawing"));
    pass("Freehand drawing saves one stroke per undo step");

    // A second board, opened from a file, with a section, 200 notes, and things outside the section.
    const textbox = (id, text, left, top, values = {}) => ({ type: "Textbox", version: "7.4.0", id, text, left, top, width: 200, height: 200, fontFamily: "DM Sans", fontSize: 20, lineHeight: 1.2,
      fill: "#26302b", textAlign: "center", backgroundColor: "#bfe3c5", strokeWidth: 1, scaleX: 1, scaleY: 1, panel: { kind: "note", height: 200 }, layerName: "Note", ...values });
    const section = textbox("plan", "Launch plan", -12_000, 9_000, { width: 900, height: 560, fontSize: 24, textAlign: "left", backgroundColor: "#e1e8e2", panel: { kind: "section", height: 560 }, layerName: "Section" });
    const link = (id, from, to) => ({ type: "Path", version: "7.4.0", id, path: [["M", 0, 0], ["L", 1, 1]], fill: null, stroke: "#4d5b53", strokeWidth: 3, left: 0, top: 0, connector: { from, to }, layerName: "Connector" });
    const many = Array.from({ length: 200 }, (_, index) => textbox(`note-${index}`, `Idea ${index + 1}`, (index % 20) * 240, Math.floor(index / 20) * 240));
    const large = { version: 2, name: "Big board", activeId: "big", pages: [
      { id: "big", name: "Planning", type: "board", width: 1920, height: 1080, json: JSON.stringify({ version: "7.4.0", background: "#f4f5f1", objects: [
        section, ...many, textbox("in-1", "Inside one", -11_900, 9_200), textbox("in-2", "Inside two", -11_500, 9_200),
        textbox("edge", "Stranger", -11_180, 9_200, { backgroundColor: "#ff0000" }), link("l-in", "in-1", "in-2"), link("l-out", "in-2", "note-0"), ...Array.from({ length: 40 }, (_, i) => link(`l-${i}`, `note-${i}`, `note-${i + 20}`)),
      ] }) }, { id: "poster", name: "Poster", type: "artboard", width: 540, height: 700, json: null }] };
    const bigFile = path.join(s.downloads, "big.framelab");
    fs.writeFileSync(bigFile, JSON.stringify({ ...large, assets: {}, brandKits: [] }));
    await s.openProject(bigFile);
    await s.until(`!!document.querySelector('.board .upper-canvas') && !document.querySelector('.canvas-loading')`, "big board", 300);
    await s.until(`document.querySelectorAll('.page-thumbnail img').length === 2`, "thumbnail of a board far from its origin");
    await s.look("board-200");

    /** Longest wait between frames while something moves. */
    const frames = async (page, move) => {
      await page.evaluate(`(() => { window.gaps = []; let last = performance.now(); window.counting = true; const tick = (now) => { window.gaps.push(now - last); last = now; if (window.counting) requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`);
      await move();
      const gaps = await page.evaluate(`(() => { window.counting = false; return window.gaps.slice(1); })()`);
      return { middle: Math.round([...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)]), longest: Math.round(Math.max(...gaps)) };
    };
    const before = (await s.saved()).pages, middle = { x: left + width / 2, y: top + height / 2 };
    const zoomAt = async () => Number((await s.evaluate(`document.querySelector('.zoom-value').textContent`)).replace("%", ""));
    const whole = await zoomAt();
    const wheel = (deltaX, deltaY, modifiers = 0) => s.S("Input.dispatchMouseEvent", { type: "mouseWheel", ...middle, deltaX, deltaY, modifiers });
    const desktop = await frames(s, async () => {
      for (let i = 0; i < 12; i++) await wheel(0, -20, CTRL);
      for (let i = 0; i < 30; i++) await wheel(40, 25);
    });
    assert.ok(await zoomAt() > whole, "the wheel zooms");
    await s.click('[aria-label="Show the whole whiteboard"]');
    assert.equal(await zoomAt(), whole);
    assert.deepEqual((await s.saved()).pages, before, "looking around changes nothing");
    assert.ok(desktop.longest < 500, `moving around stays responsive: ${JSON.stringify(desktop)}`);

    await s.evaluate(`document.activeElement?.blur()`);
    const exportArea = async (format, area) => {
      await s.clickText("Export");
      await s.fill('.modal [aria-label="Area"]', area);
      await s.fill(".modal-field:nth-of-type(1) select", format);
      await s.evaluate(`(() => { const select = [...document.querySelectorAll('.modal-field select')].at(-1); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, '1'); select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      const data = fs.readFileSync(await s.download(`.${format.toLowerCase()}`, () => s.clickText(`Download ${format}`)));
      await s.until(`!document.querySelector('.modal')`, "export dialog closes");
      return data;
    };
    const png = decodePng(await exportArea("PNG", "plan")), svg = (await exportArea("SVG", "plan")).toString(), [pdf] = await readPdf(await exportArea("PDF", "plan"));
    fs.writeFileSync(path.join(shots, "board-section.png"), pdf.png());
    assert.deepEqual([png.width, png.height], [900, 560], "the export is the size of its section");
    sameLook(await s.rasterize(svgUrl(svg), 900, 560), png, "section SVG");
    sameLook(pdf, png, "section PDF", { mean: 1.5, clear: 0.01 });
    let red = 0;
    for (let i = 0; i < png.data.length; i += png.channels) if (png.data[i] > 200 && png.data[i + 1] < 60 && png.data[i + 2] < 60) red++;
    assert.equal(red, 0, "a note that only touches the section is left out");
    assert.match(pdf.text, /Launch plan/);
    assert.match(pdf.text, /Inside one[\s\S]*Inside two/);
    assert.doesNotMatch(pdf.text, /Stranger|Idea/);
    assert.equal((svg.match(/<path/g) ?? []).length, 1, "only the connector between its notes comes along");
    const everything = decodePng(await exportArea("PNG", ""));
    assert.ok(Math.max(everything.width, everything.height) <= 8000, "a huge board still exports");
    pass("A section exports alone in PNG, SVG, and PDF, without its neighbors");

    await s.click('[aria-label="Present from the first slide"]');
    await s.until(`document.querySelector('.presenter')?.textContent.includes('1 / 1')`, "only the artboard is a slide");
    await s.key("Escape");
    await s.until(`!document.querySelector('.presenter')`, "closed");

    const notes = async () => (await s.saved()).pages[0];
    const planned = layersOf(await notes()).filter(({ id }) => ["plan", "in-1", "in-2", "edge"].includes(id));
    await s.selectLayer("plan");
    for (let i = 0; i < 2; i++) await s.key("ArrowRight", SHIFT);
    const shifted = layersOf(await notes()).filter(({ id }) => ["plan", "in-1", "in-2", "edge"].includes(id));
    assert.deepEqual(shifted.map(({ left }, index) => left - planned[index].left), [20, 20, 20, 0], "a section takes its notes along");
    pass("Sections carry their notes, and whiteboards stay out of presentations");

    const phone = await session(url);
    await phone.viewport(390, 844, true);
    await phone.S("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await phone.openProject(bigFile);
    await phone.until(`!!document.querySelector('.board .upper-canvas') && !document.querySelector('.canvas-loading')`, "board on a phone", 300);
    const saved = (await phone.saved()).pages, size = await phone.evaluate(`(() => { const box = document.querySelector('.board').getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; })()`);
    const touch = (type, ...points) => phone.S("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x: size.x + x, y: size.y + y, id })) });
    const percent = () => phone.evaluate(`document.querySelector('.zoom-value').textContent`).then((text) => Number(text.replace("%", "")));
    const start = await percent(), picture = () => phone.evaluate(`(() => { const canvas = document.querySelector('.board .lower-canvas'), { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height); let hash = 0, marks = 0; for (let i = 0; i < data.length; i += 4) { hash = (hash * 31 + data[i] + data[i + 1] * 3 + data[i + 2] * 7) | 0; if (data[i] !== data[0] || data[i + 2] !== data[2]) marks++; } return { hash, marks }; })()`);
    const small = await frames(phone, async () => {
      await touch("touchStart", [-20, 0]);
      await touch("touchStart", [-20, 0], [20, 0]);
      for (let i = 1; i <= 20; i++) await touch("touchMove", [-20 - i * 6, 0], [20 + i * 6, 0]);
      await touch("touchEnd");
    });
    assert.ok(await percent() > start * 3, "pinching zooms in");
    await phone.click('[aria-label="Show the whole whiteboard"]');
    await sleep(200);
    const looked = await picture();
    assert.ok(looked.marks > 100, "notes are in view");
    await phone.evaluate(`document.querySelector('[aria-label="Hand"]').click()`);
    await touch("touchStart", [60, 60]);
    for (let i = 1; i <= 10; i++) await touch("touchMove", [60 - i * 10, 60 - i * 10]);
    await touch("touchEnd");
    await sleep(200);
    assert.notEqual((await picture()).hash, looked.hash, "one finger moves the board with the hand");
    await phone.evaluate(`document.querySelector('[aria-label="Select"]').click()`);
    await phone.click('[aria-label="Show the whole whiteboard"]');
    await sleep(200);
    const rested = await picture();
    await touch("touchStart", [0, 200]);
    for (let i = 1; i <= 10; i++) await touch("touchMove", [0, 200 - i * 10]);
    await touch("touchEnd");
    await sleep(200);
    assert.notEqual((await picture()).hash, rested.hash, "one finger on an empty place moves the board");
    assert.deepEqual((await phone.saved()).pages, saved, "touch navigation changes nothing");
    for (const selector of ['.board-bar [aria-label="Add a note"]', '.board-bar [aria-label="Draw"]'])
      assert.ok(await phone.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}), box = el.getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth && box.height >= 44 && el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)); })()`), `${selector} is reachable`);
    await phone.click('.board-bar [aria-label="Draw"]');
    await phone.look("board-phone");
    const strokes = async () => layersOf((await phone.saved()).pages[0]).filter(({ layerName }) => layerName === "Drawing").length;
    await touch("touchStart", [-60, 100]);
    for (let i = 1; i <= 8; i++) await touch("touchMove", [-60 + i * 12, 100 + i * 4]);
    await touch("touchEnd");
    await sleep(300);
    assert.equal(await strokes(), 1, "a finger draws");
    await touch("touchStart", [-60, 0]);
    await touch("touchMove", [-50, 0]);
    await touch("touchStart", [-50, 0], [40, 0]);
    for (let i = 1; i <= 5; i++) await touch("touchMove", [-50 - i * 5, 0], [40 + i * 5, 0]);
    await touch("touchEnd");
    await sleep(300);
    assert.equal(await strokes(), 1, "pinching while drawing leaves no mark");
    console.log(`     200 notes: typical frame ${desktop.middle} ms and longest ${desktop.longest} ms on desktop, ${small.middle} and ${small.longest} ms pinching on an emulated phone`);
    pass("200 notes can be explored with a wheel, a pinch, and one finger");
    await phone.end();
    await s.end();
  },

  async cv(url) {
    const s = await session(url);
    await s.poster();
    const wait = (check, what) => s.until(`(() => { const board = JSON.parse(localStorage.getItem('${V2}')); const page = board.pages.find(({ id }) => id === board.activeId); const layers = JSON.parse(page.json).objects; return ${check}; })()`, what);
    const layers = async () => layersOf(await s.active());
    const find = async (match) => (await layers()).find(({ text }) => text?.startsWith(match));
    const press = async (name, code) => { for (const type of ["keyDown", "keyUp"]) await s.S("Input.dispatchKeyEvent", { type, key: name, code: `Key${name.toUpperCase()}`, modifiers: CTRL, windowsVirtualKeyCode: code }); };

    // Every template exports as a readable PDF that looks like the canvas.
    const ids = read("public/templates/catalog.json").templates.filter(({ category }) => category === "CVs").map(({ id }) => id);
    for (const id of ids) {
      const page = await s.addTemplate(id);
      // Browsers and PDF viewers smooth 12 px letters differently, so compare small text at twice the size.
      const [pdf] = await readPdf(await s.exportAs("PDF"), 2), png = decodePng(await s.exportAs("PNG", 2));
      fs.writeFileSync(path.join(shots, `${id}.png`), pdf.png());
      sameLook(pdf, png, `${id} PDF and PNG`, { mean: 1.2, clear: 0.012 });
      const texts = layersOf(page).filter(({ type }) => type === "Textbox");
      assert.ok(texts.some(({ layerName }) => layerName === "Name"), `${id} has a name`);
      await s.undo();
      await s.waitPages(1);
    }
    pass(`${ids.length} CV templates open and export`);

    await s.addTemplate("cv-classic");
    const original = await layers(), bullets = await find("Cut late deliveries"), next = await find("Shift Supervisor");
    assert.equal(bullets.list, "bullet");
    await s.typeInto(bullets.id, "Planned every route for 24 drivers\nSaved £40,000 a year on fuel\nTrained four new supervisors\nWrote the safety guide\nRan the winter timetable\nHired two planners");
    const taller = await find("Planned every route"), after = await find("Shift Supervisor");
    const moved = after.top - next.top;
    assert.ok(moved > 30 && Math.abs(moved - (taller.height - bullets.height)) < 1, `the next job moved by the new height: ${moved}`);
    const dates = original.filter(({ layerName }) => layerName === "Dates"), datesNow = (await layers()).filter(({ layerName }) => layerName === "Dates");
    assert.equal(datesNow[0].top, dates[0].top, "dates beside the job stay");
    assert.ok(Math.abs(datesNow[1].top - dates[1].top - moved) < 0.1, "later dates move with their job");
    await s.undo();
    assert.deepEqual(await layers(), original, "typing and moving are one undo step");
    await s.redo();
    pass("Typing more under one job moves everything below it, in one undo step");

    await s.selectLayer(taller.id);
    await s.click('[aria-label="Numbered list"]');
    await wait(`layers.find(({ id }) => id === '${taller.id}').list === 'number'`, "numbers");
    const [numbered] = await readPdf(await s.exportAs("PDF"), 2);
    const flat = numbered.text.replace(/\s+/g, " ");
    assert.ok(/1\. ?Planned every route/.test(flat) && /6\. ?Hired two planners/.test(flat), `numbers are real text: ${flat}`);
    assert.ok(flat.indexOf("Experience") < flat.indexOf("Operations Manager, Fern") && flat.indexOf("2021 – Present") < flat.indexOf("Planned every") && flat.indexOf("Hired two") < flat.indexOf("Shift Supervisor"), "reading order");
    const { width, height } = await s.active();
    const png = decodePng(await s.exportAs("PNG", 2));
    sameLook(numbered, png, "numbered PDF and PNG", { mean: 1, clear: 0.01 });
    sameLook(await s.rasterize(svgUrl((await s.exportAs("SVG")).toString()), width * 2, height * 2), png, "list SVG and PNG", { mean: 2.5, clear: 0.02 });
    await s.click('[aria-label="Numbered list"]');
    await wait(`!layers.find(({ id }) => id === '${taller.id}').list`, "plain text again");
    await s.fill('[aria-label="Line spacing"]', 2);
    const spaced = await find("Shift Supervisor"), grown = (await find("Planned every")).height - taller.height;
    assert.ok(grown > 30 && Math.abs(spaced.top - after.top - grown) < 1, `wider lines also push the next job down: ${spaced.top - after.top}, ${grown}`);
    await s.fill('[aria-label="Letter spacing"]', 50);
    assert.equal((await find("Planned every")).charSpacing, 50);
    pass("Lists, line spacing, and letter spacing work and match in PDF, SVG, and PNG");

    // Typed markers become a real list.
    await s.typeInto(taller.id, "• First point\n- Second point that is long enough to wrap onto another line because it keeps going with several more words about planning routes and people\n1. Third point");
    await s.click('[aria-label="Bulleted list"]');
    const cleaned = await find("First point");
    assert.ok(cleaned.list === "bullet" && cleaned.text.includes("\nSecond point") && cleaned.text.includes("\nThird point"), `typed markers are removed: ${cleaned.text}`);
    await s.look("cv-list");

    // Style one word while typing.
    const profile = await find("Operations manager with");
    await s.selectLayer(profile.id);
    const point = await s.evaluate(`(() => { const box = document.querySelector('.active-artboard .upper-canvas').getBoundingClientRect(), zoom = box.width / 794; return { x: box.left + ${profile.left + 25} * zoom, y: box.top + ${profile.top + 8} * zoom }; })()`);
    for (const clickCount of [1, 2]) for (const type of ["mousePressed", "mouseReleased"]) await s.S("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount });
    await sleep(150);
    for (const clickCount of [1, 2]) for (const type of ["mousePressed", "mouseReleased"]) await s.S("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount });
    await sleep(150);
    await press("b", 66);
    await sleep(150);
    assert.equal(await s.evaluate(`document.querySelector('[aria-label="Bold text"]').getAttribute('aria-pressed')`), "true", "the panel shows the word's style");
    await s.click('[aria-label="Italic text"]');
    await s.key("Escape");
    await sleep(200);
    const styled = await find("Operations manager with");
    assert.deepEqual(styled.styles, [{ start: 0, end: 10, style: { fontWeight: "bold", fontStyle: "italic" } }], JSON.stringify(styled.styles));
    assert.equal(styled.fontWeight, profile.fontWeight, "the rest keeps its weight");
    await s.click('[aria-label="Bold text"]');
    assert.ok(!JSON.stringify((await find("Operations manager with")).styles).includes("fontWeight"), "styling the layer includes every word");
    pass("Ctrl+B and the panel style only the selected words");

    // Dragging a side handle, changing every layer, and turning the spacing off.
    await s.addTemplate("cv-classic");
    const wide = await find("Operations manager with"), below = await find("Experience"), top = async () => (await find("Experience")).top;
    await s.click('[aria-label="Fit artboard to screen"]');
    await s.selectLayer(wide.id);
    const handle = await s.evaluate(`(() => { const box = document.querySelector('.active-artboard .upper-canvas').getBoundingClientRect(), zoom = box.width / 794; return { x: box.left + ${wide.left + wide.width} * zoom + 2, y: box.top + ${wide.top + wide.height / 2} * zoom, zoom }; })()`);
    const pointer = (type, x) => s.S("Input.dispatchMouseEvent", { type, x, y: handle.y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    await pointer("mousePressed", handle.x);
    for (let step = 1; step <= 8; step++) await pointer("mouseMoved", handle.x - step * 40 * handle.zoom);
    await pointer("mouseReleased", handle.x - 320 * handle.zoom);
    await sleep(200);
    const thin = await find("Operations manager with");
    assert.ok(thin.width < wide.width - 250 && Math.abs(await top() - below.top - (thin.height - wide.height)) < 1, `dragging: ${thin.width}, ${await top() - below.top}, ${thin.height - wide.height}`);
    await s.undo();
    assert.equal(await top(), below.top);
    await s.evaluate("document.activeElement?.blur()");
    await press("a", 65);
    await s.fill('[aria-label="Line spacing"]', 1.8);
    await wait(`layers.filter(({ type }) => type === 'Textbox').every(({ lineHeight }) => lineHeight === 1.8)`, "every layer changes");
    const texts = (await layers()).filter(({ type }) => type === "Textbox");
    for (const one of texts) for (const two of texts) {
      const x = Math.min(one.left + one.width, two.left + two.width) - Math.max(one.left, two.left), y = Math.min(one.top + one.height, two.top + two.height) - Math.max(one.top, two.top);
      assert.ok(one === two || x <= 2 || y <= 4, `"${one.text}" overlaps "${two.text}" by ${y}`);
    }
    await s.undo();
    await s.key("Escape");
    await s.until(`!!document.querySelector('.page-actions input[type=checkbox]')`, "spacing setting");
    await s.click(".page-actions input[type=checkbox]");
    assert.equal((await s.active()).meta.flow, false);
    await s.typeInto(wide.id, "One\\nTwo\\nThree\\nFour\\nFive\\nSix".replaceAll("\\n", "\n"));
    assert.equal(await top(), below.top, "layers stay put when spacing is off");
    await s.evaluate(`document.querySelector('[aria-label="Delete artboard"]')?.click()`);
    if ((await s.saved()).pages.length > 2) { await s.key("Escape"); await s.click('[aria-label="Delete artboard"]'); }
    await s.waitPages(2);
    pass("Spacing follows a dragged width and changes to every layer, and can be turned off");

    // Blocks take the template's look and go under its column.
    await s.addTemplate("cv-sidebar");
    const side = (await layers()).find(({ text }) => text === "Certificates"), count = (await layers()).length;
    await s.selectLayer(side.id);
    await s.openPanel("Text");
    await s.click('[data-block="languages"]');
    await wait(`layers.length === ${count + 3}`, "block");
    const added = (await layers()).slice(-3);
    assert.deepEqual(added.map(({ layerName }) => layerName), ["Section title", "Section rule", "Details"]);
    assert.ok(added.every(({ left, width }) => Math.abs(left - 32) < 1 && width <= 194), `stays in the sidebar: ${JSON.stringify(added.map(({ left, width }) => [left, width]))}`);
    assert.deepEqual([added[0].fontFamily, added[0].fontSize, added[0].fill], [side.fontFamily, side.fontSize, side.fill]);
    await s.look("cv-block");
    await s.undo();
    assert.equal((await layers()).length, count, "a block is one undo step");
    await s.openPanel("Templates");
    await s.clickText("A4 page");
    await s.waitPages(4);
    await s.ready();
    for (const block of ["header", "profile", "experience", "job", "education", "skills"]) {
      const before = (await layers()).length;
      if (!await s.evaluate(`!!document.querySelector('[data-block="${block}"]')?.offsetParent`)) await s.openPanel("Text");
      await s.click(`[data-block="${block}"]`);
      await wait(`layers.length > ${before}`, block);
    }
    const built = (await layers()).filter(({ type }) => type === "Textbox");
    assert.ok(built.every(({ top, height: tall }) => top + tall < 1123), "everything fits");
    await s.evaluate("document.activeElement?.blur()");
    await s.key("Escape");
    await s.look("cv-from-blocks");
    for (let full = 0; full < 12 && !await s.evaluate(`document.body.textContent.includes('no room left')`); full++) {
      if (!await s.evaluate(`!!document.querySelector('[data-block="job"]')?.offsetParent`)) await s.openPanel("Text");
      await s.click('[data-block="job"]');
      await sleep(350);
    }
    assert.ok(await s.evaluate(`document.body.textContent.includes('no room left')`), "a full page says so");
    assert.ok((await layers()).every(({ top, height: tall }) => top + tall < 1123), "nothing lands off the page");
    const saved = await s.active();
    await s.reopen();
    assert.equal((await s.active()).json, saved.json, "lists and styles survive a reload unchanged");
    pass("Blocks build a CV from an empty page, match a template, and stop when the page is full");
    await s.end();
  },

  async cvlooks(url) {
    const s = await session(url), id = createHash("sha256").update(fs.readFileSync("public/templates/media/portrait-sage.jpg")).digest("hex");
    const cv = sampleCv("cv-classic"), jobs = cv.sections.find(({ kind }) => kind === "experience");
    cv.person.photo = { src: `asset:${id}`, width: 1200, height: 1400 };
    cv.person.links = [{ address: "https://holloway.example/work", label: "Portfolio" }];
    jobs.entries.push(...jobs.entries.slice(0, 2).map((entry) => ({ ...entry, id: `${entry.id}-b`, title: `Acting ${entry.title}` })));
    const json = writeCv(cv), file = path.join(s.downloads, "looks.framelab");
    fs.writeFileSync(file, JSON.stringify({ version: 2, name: "Looks", activeId: "cv", pages: [{ id: "cv", name: "Maya CV", type: "cv", width: 794, height: 1123, json }],
      assets: { [id]: `data:image/jpeg;base64,${fs.readFileSync("public/templates/media/portrait-sage.jpg").toString("base64")}` } }));
    await s.openProject(file, false);
    const sheets = (count) => s.until(`document.querySelectorAll('.cv-sheets canvas').length === ${count}`, `${count} CV pages`);
    const choose = async (name) => { await s.evaluate(`[...document.querySelectorAll('.cv-design')].find((card) => card.querySelector('strong').textContent === ${JSON.stringify(name)}).click()`);
      await s.until(`document.querySelector('.cv-design[aria-pressed="true"] strong')?.textContent === ${JSON.stringify(name)}`, name); await sleep(700); };
    await sheets(2); await s.click("#cv-tab-design");
    // Previews are drawn when they are scrolled near.
    await s.evaluate("document.querySelector('.cv-design').scrollIntoView()");
    await s.until(`document.querySelectorAll('.cv-design canvas').length >= 2`, "previews of this CV", 300);
    await s.clickText("Fit to one page"); await sheets(1); await sleep(700);
    const fitted = readCv((await s.active()).json);
    assert.ok(fitted.look.size * 14 >= 12, "text stays readable");
    assert.deepEqual([fitted.person, fitted.sections], [cv.person, cv.sections]);
    await s.undo(); await sheets(2); await sleep(700);
    assert.equal((await s.active()).json, json);
    pass("Fitting a CV on one page keeps every word readable, and undoes in one step");

    const flat = (pages) => pages.map(({ text }) => text).join(" ").replace(/\s+/g, " ");
    // Every sentence is there, and in the order someone would read it.
    const order = { Classic: ["Maya Holloway", "Portfolio", "Profile", "Experience", "Operations Manager, Fern & Field", "Cut late deliveries", "Acting Operations Manager", "Education", "Skills", "Languages"] };
    order["Side headings"] = order["Dates first"] = order["Photo and one column"] = order.Classic;
    order["Right panel"] = ["Maya Holloway", "Profile", "Experience", "Operations Manager, Fern & Field", "Cut late deliveries", "Education"];
    for (const [name, expected] of Object.entries(order)) {
      if (name !== "Classic") await choose(name);
      const now = readCv((await s.active()).json);
      assert.deepEqual([now.person, now.sections], [cv.person, cv.sections], `${name} changes no words`);
      const pages = await readPdf(await s.exportAs("PDF")), text = flat(pages), places = expected.map((words) => text.indexOf(words));
      assert.ok(places.every((place, index) => place > (index ? places[index - 1] : -1)), `${name} reading order: ${places}\n${text}`);
      const links = pages.flatMap((page) => page.links.map(({ url }) => url));
      for (const address of ["mailto:maya@holloway.example", "tel:02055500131", "https://holloway.example/work"]) assert.ok(links.includes(address), `${name} opens ${address}`);
      if (pages.length > 1) assert.ok(pages[1].text.replace(/\s+/g, " ").includes(`Page 2 of ${pages.length}`), name);
    }
    pass("Changing the template keeps the words, their order, and every link");
    for (let step = 0; step < 4; step++) await s.undo();
    await sleep(700);
    assert.equal((await s.active()).json, json, "each change is one step");
    pass("Each template change undoes in one step");
    await s.end();
  },

  async cveditor(url) {
    const s = await session(url), insert = (text) => s.S("Input.insertText", { text }), settled = () => sleep(1100);
    const cv = async () => readCv((await s.active()).json), focused = () => s.evaluate(`(() => { const { dataset, value, textContent, ariaLabel } = document.activeElement; return { field: dataset.field, label: ariaLabel, value: value ?? textContent }; })()`);
    const tab = () => s.key("Tab"), enter = async () => { for (const type of ["keyDown", "keyUp"]) await s.S("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, ...(type === "keyDown" ? { text: "\r" } : {}) }); };
    /** Tab forward to something, as someone without a mouse does. */
    const reach = async (test, name) => { for (let tries = 0; tries < 90; tries++) { if (await s.evaluate(`(() => { const at = document.activeElement; return ${test}; })()`)) return; await tab(); } assert.fail(`Tab reaches ${name}`); };
    const titles = () => s.evaluate(`[...document.querySelectorAll('.cv-sections > .cv-row > .cv-row-head strong')].map((item) => item.textContent)`);

    await s.viewport(390, 844);
    await s.evaluate(`document.querySelector('[aria-label="Add CV"]').focus()`); await enter();
    await s.until(`document.activeElement.dataset.field === 'name'`, "a new CV starts at the name");
    await insert("Sam Okafor"); await tab(); await insert("Support lead"); await tab(); await insert("sam@example.com"); await tab(); await insert("020 7946 0000"); await tab(); await insert("Leeds, UK");
    await reach("at.textContent === 'Add a link'", "Add a link"); await enter(); await s.until(`!!document.activeElement.closest('.cv-link')`, "a link to fill in");
    await insert("sam"); await settled();
    assert.ok(await s.evaluate(`!!document.querySelector('.cv-link .field-error')`), "half an address is pointed out");
    assert.deepEqual([(await cv()).person.links, (await focused()).value], [[], "sam"], "and stays in its field, not in the file");
    await insert(".example"); await reach("at.textContent.startsWith('Experience')", "Experience"); await enter();
    await reach("at.textContent.includes('Add a job')", "Add a job"); await enter();
    await s.until(`document.activeElement.dataset.field?.endsWith('/title')`, "the new job");
    await insert("Support lead"); await tab(); await insert("Northwind"); await reach("at.ariaLabel === 'Start year'", "the year"); await insert("2021");
    await reach("at.type === 'checkbox'", "I still do this"); await s.key(" ");
    await reach("at.isContentEditable", "What you did"); await insert("Cut reply time to 2 hours"); await enter(); await insert("Trained six people"); await settled();
    const made = await cv(), jobs = made.sections.find(({ kind }) => kind === "experience").entries, job = jobs.at(-1);
    assert.deepEqual([made.person.name, made.person.headline, made.person.email, made.person.phone, made.person.city, made.person.links], ["Sam Okafor", "Support lead", "sam@example.com", "020 7946 0000", "Leeds, UK", [{ address: "sam.example" }]]);
    assert.deepEqual([job.title, job.place, job.from, job.to, job.text], ["Support lead", "Northwind", "2021", "present", { list: "bullet", lines: [[{ text: "Cut reply time to 2 hours" }], [{ text: "Trained six people" }]] }]);
    assert.equal(await s.evaluate("document.documentElement.scrollWidth"), 390, "nothing is wider than the phone");
    assert.equal(await s.evaluate("document.querySelector('.cv-zoom').offsetParent"), null, "phones zoom with fingers, not with buttons");
    assert.deepEqual(await s.evaluate(`[...document.querySelectorAll('.cv-form button, .cv-form input:not([hidden], [type=checkbox]), .cv-form select, .cv-switch')].filter((item) => item.offsetParent && item.getBoundingClientRect().height < 43.5).map((item) => item.ariaLabel ?? item.textContent)`), [], "everything is large enough to tap");
    const text = (await readPdf(await s.exportAs("PDF"))).map((page) => page.text).join(" ");
    for (const words of ["Sam Okafor", "sam.example", "Support lead, Northwind", "2021 – Present", "Trained six people"]) assert.ok(text.includes(words), words);
    await s.look("cv-editor-phone");
    pass("A CV can be written on a phone 390 px wide with only a keyboard, then exported");

    // Turned sideways, the bars used to leave the form about 100 px, and nothing once a keyboard opened.
    // From 600 px wide the form and the page share the screen.
    await s.viewport(844, 390, true); await sleep(500);
    const sideways = await s.evaluate(`(() => {
      const form = document.querySelector('.cv-form'), step = document.querySelector('#cv-step');
      scrollTo(0, form.getBoundingClientRect().top + scrollY);
      const box = step.getBoundingClientRect();
      const page = document.querySelector('.cv-sheets').getBoundingClientRect();
      return { room: Math.round(Math.min(box.bottom, innerHeight) - Math.max(box.top, 0)), across: Math.round(box.width), page: Math.round(page.width), wide: document.documentElement.scrollWidth };
    })()`);
    assert.ok(sideways.room >= 300 && sideways.across >= 330 && sideways.page >= 240, `turned sideways, the form gets ${sideways.across} × ${sideways.room} of 844 × 390 px, beside a page ${sideways.page} px wide`);
    assert.equal(sideways.wide, 844, "nothing is wider than the phone turned sideways");
    // A keyboard takes about half the height: the field being typed in still shows, with nothing over it.
    await s.viewport(844, 195, true); await sleep(300);
    const typing = await s.evaluate(`(() => {
      const field = [...document.querySelectorAll('[data-field$="/title"]')].at(-1);
      scrollTo(0, document.scrollingElement.scrollHeight); field.focus();
      const box = field.getBoundingClientRect(), hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return { top: Math.round(box.top), bottom: Math.round(box.bottom), across: Math.round(box.width), room: innerHeight, clear: hit === field };
    })()`);
    assert.ok(typing.top >= 0 && typing.bottom <= typing.room && typing.across >= 300 && typing.clear, `with a keyboard open, the field is at ${JSON.stringify(typing)}`);
    await s.viewport(844, 390, true); await sleep(300);
    await s.evaluate(`(() => { scrollTo(0, document.scrollingElement.scrollHeight); document.querySelector('.cv-next').click(); })()`); await sleep(400);
    assert.deepEqual(await s.evaluate(`[document.querySelector('#cv-tab-design').ariaSelected, document.querySelector('.cv-steps').getBoundingClientRect().top >= -1]`), ["true", true], "Next opens the next step at its top");
    await s.click("#cv-tab-content"); await sleep(300);
    await s.look("cv-editor-sideways");
    // Changing steps closes the sections; the checks below work in Experience.
    await s.evaluate(`[...document.querySelectorAll('.cv-row-title')].find((item) => item.textContent.startsWith('Experience')).click()`); await sleep(300);
    pass("Turned sideways, the CV form shares the screen with the page, and the field being typed in stays above a keyboard");

    await s.viewport(1440, 900); await sleep(500);
    const order = await titles(), json = (await s.active()).json;
    await s.evaluate(`document.querySelector('[aria-label="Move up: Experience"]').focus()`); await enter(); await settled();
    assert.deepEqual(await titles(), [order[1], order[0], ...order.slice(2)]);
    assert.equal((await focused()).label, "Move up: Experience", "moving with the keyboard keeps its place");
    await s.click('[aria-label="Hide Experience"]'); await settled();
    assert.ok((await cv()).sections[0].hidden);
    await s.click('[aria-label="Duplicate Experience"]'); await settled(); assert.equal((await titles()).length, order.length + 1);
    await s.click('[aria-label="Remove Experience"]'); await settled(); assert.equal((await titles()).length, order.length);
    for (let step = 0; step < 4; step++) await s.undo();
    await sleep(500);
    assert.equal((await s.active()).json, json, "each change undoes in one step"); assert.deepEqual(await titles(), order);
    while (await s.evaluate(`(() => { const rows = [...document.querySelectorAll('.cv-form [aria-expanded="true"]')]; rows.at(-1)?.click(); return rows.length > 0; })()`)) await sleep(60);
    const grips = await s.evaluate(`[...document.querySelectorAll('.cv-sections > .cv-row > .cv-row-head .cv-grip')].map((grip) => { const { x, y, height } = grip.getBoundingClientRect(); return { x: x + 8, y: y + height / 2 }; })`);
    const mouse = (type, point) => s.S("Input.dispatchMouseEvent", { type, ...point, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    await mouse("mousePressed", grips[2]); await mouse("mouseMoved", grips[1]); await mouse("mouseMoved", { x: grips[0].x, y: grips[0].y - 14 }); await sleep(100); await mouse("mouseReleased", { x: grips[0].x, y: grips[0].y - 14 }); await settled();
    assert.deepEqual(await titles(), [order[2], order[0], order[1], ...order.slice(3)], "dragging moves a section");
    await s.undo(); await sleep(400); assert.deepEqual(await titles(), order);
    pass("Sections move, hide, copy, and go away, each undone in one step");

    await s.click("#cv-tab-design"); await s.until(`!!document.querySelector('.cv-themes')`, "colors");
    const press = async (left, top) => { const point = await s.evaluate(`(() => { const { x, y, width } = document.querySelector('.cv-sheet').getBoundingClientRect(); return { x: x + ${left} * width / 794, y: y + ${top} * width / 794 }; })()`);
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await s.S("Input.dispatchMouseEvent", { type, ...point, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 }); };
    await press(120, 72); await s.until(`document.activeElement.dataset.field === 'name'`, "the name on the page goes to its field");
    pass("Clicking words on the page goes to where they are typed");

    // A project's tools and links, typed with a keyboard, are on the page, and its links open from the PDF.
    await s.clickText("Add a section"); await s.clickText("Projects");
    await s.until(`document.activeElement.dataset.field?.endsWith('/title')`, "the new project");
    await insert("Ticket triage bot");
    await reach("at.dataset.field?.endsWith('/tags')", "the tags");
    assert.equal(await s.evaluate("document.activeElement.labels[0].textContent"), "Tools or tags, separated by commas (optional)", "the label says how to write them");
    await insert("Python, FastAPI, python");
    await reach("at.textContent === 'Add a link' && !!at.closest('[role=group][aria-label^=\"Links for\"]')", "the project's Add a link"); await enter();
    await s.until(`!!document.activeElement.closest('.cv-link')`, "a project link to fill in");
    await insert("github.com/sam/triage"); await tab(); await insert("Code"); await settled();
    const project = (await cv()).sections.find(({ kind }) => kind === "projects").entries[0];
    assert.deepEqual([project.title, project.tags, project.links], ["Ticket triage bot", ["Python", "FastAPI"], [{ address: "github.com/sam/triage", label: "Code" }]]);
    assert.equal(await s.evaluate(`document.querySelector('[data-field$="/tags"]').value`), "Python, FastAPI, python", "the box keeps what was typed");
    await reach("at.textContent === 'Add a link' && !!at.closest('[role=group][aria-label^=\"Links for\"]')", "the second Add a link"); await enter(); await insert("triage.example"); await settled();
    assert.equal(await s.evaluate(`[...document.querySelectorAll('[role=group][aria-label^="Links for"] button')].some((item) => item.textContent === 'Add a link')`), false, "two links at most");
    const printed = await readPdf(await s.exportAs("PDF")), said = printed.map((page) => page.text).join(" ");
    for (const words of ["Ticket triage bot", "Python · FastAPI", "Code", "triage.example"]) assert.ok(said.includes(words), words);
    const opens = printed.flatMap(({ links }) => links.map(({ url }) => url));
    assert.ok(opens.includes("https://github.com/sam/triage") && opens.includes("https://triage.example/"), `the project's links open from the PDF: ${opens.join(", ")}`);
    pass("A project's tools and two links are typed with a keyboard, drawn on the page, and open from the PDF");

    // Zoom: fit, or 50 to 200 percent, drawn sharp, and clicking still finds the field.
    const view = () => s.evaluate(`(() => { const sheet = document.querySelector('.cv-sheet'), box = sheet.getBoundingClientRect(), region = document.querySelector('.cv-sheets'), canvas = sheet.querySelector('canvas');
      return { width: Math.round(box.width), left: Math.round(box.left - region.getBoundingClientRect().left), pixels: canvas.width, ratio: devicePixelRatio, wide: region.scrollWidth > region.clientWidth, zoom: document.querySelector('.cv-zoom select').value }; })()`);
    const fit = await view();
    assert.ok(fit.zoom === "fit" && fit.width <= 794 && !fit.wide, `the pages fit at first: ${JSON.stringify(fit)}`);
    await s.fill(".cv-zoom select", "200");
    await s.until(`document.querySelector('.cv-sheet canvas').width >= 1588 * devicePixelRatio - 1`, "the page drawn again at 200%", 120);
    const big = await view();
    assert.ok(big.width === 1588 && big.wide && big.pixels >= big.width * big.ratio - 1, `at 200% the page is twice its size, and sharp: ${JSON.stringify(big)}`);
    await s.evaluate(`document.querySelector('.cv-sheets').scrollTo(0, 0)`); await sleep(100);
    assert.ok((await view()).left >= 0, "the start of a wide page can be scrolled to");
    await s.click("#cv-tab-design"); await sleep(200);
    await press(120, 72); await s.until(`document.activeElement.dataset.field === 'name'`, "at 200%, the name on the page goes to its field");
    // Only buttons and a list, with the browser's own zoom keys left alone.
    await s.evaluate(`document.querySelector('.cv-zoom button').focus()`); await enter(); await sleep(200);
    assert.deepEqual([(await view()).zoom, await s.evaluate("document.activeElement === document.querySelector('.cv-zoom button')")], ["175", true], "Smaller takes one step, and keeps the focus");
    assert.equal(await s.evaluate(`(() => { const press = new KeyboardEvent('keydown', { key: '=', code: 'Equal', ctrlKey: true, bubbles: true, cancelable: true }); document.querySelector('.cv-sheets').dispatchEvent(press); return press.defaultPrevented; })()`), false, "Ctrl and + is the browser's");
    await s.fill(".cv-zoom select", "50"); await sleep(400);
    assert.equal((await view()).width, 397, "50% is half the printed size");
    assert.equal(await s.evaluate(`document.querySelector('.cv-zoom button').ariaDisabled`), "true", "and is the smallest");
    // In Arabic the controls read right to left, with their own words.
    await s.click(".cv-ui-language"); await sleep(400);
    assert.deepEqual(await s.evaluate(`(() => { const bar = document.querySelector('.cv-zoom'); return [bar.ariaLabel, getComputedStyle(bar).direction, bar.querySelector('select').ariaLabel]; })()`), ["حجم الصفحة", "rtl", "حجم الصفحة"]);
    await s.fill(".cv-zoom select", "150"); await sleep(400);
    assert.equal((await view()).width, 1191, "zoom works in Arabic");
    await s.click(".cv-ui-language"); await sleep(400);
    await s.fill(".cv-zoom select", "fit"); await sleep(400);
    const back = await view();
    assert.ok(back.width <= 794 && !back.wide, `Fit makes the pages fit again: ${JSON.stringify(back)}`);
    await s.look("cv-editor-zoom");
    pass("The pages zoom from 50% to 200% or fit, drawn sharp, clickable, in English and Arabic, with the browser's zoom left alone");

    // A zoomed page goes any way: dragged with a mouse, zoomed with Ctrl and the wheel. The line beside the form moves.
    const scrolled = () => s.evaluate(`(() => { const box = document.querySelector('.cv-sheets'); return { left: Math.round(box.scrollLeft), top: Math.round(box.scrollTop) }; })()`);
    const centre = (selector) => s.evaluate(`(() => { const { x, y, width, height } = document.querySelector('${selector}').getBoundingClientRect(); return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) }; })()`);
    const drag = async (from, dx, dy) => {
      await s.S("Input.dispatchMouseEvent", { type: "mouseMoved", ...from, button: "none" });
      await s.S("Input.dispatchMouseEvent", { type: "mousePressed", ...from, button: "left", buttons: 1, clickCount: 1 });
      for (let part = 1; part <= 5; part++) await s.S("Input.dispatchMouseEvent", { type: "mouseMoved", x: from.x + dx * part / 5, y: from.y + dy * part / 5, button: "left", buttons: 1 });
      await s.S("Input.dispatchMouseEvent", { type: "mouseReleased", x: from.x + dx, y: from.y + dy, button: "left", buttons: 0, clickCount: 1 });
      await sleep(200);
    };
    const size = () => s.evaluate(`document.querySelector('.cv-zoom select').value`);
    await s.fill(".cv-zoom select", "200");
    await s.until(`document.querySelector('.cv-sheet canvas').width >= 1588 * devicePixelRatio - 1`, "the page drawn again at 200%", 120);
    await s.evaluate(`document.querySelector('.cv-sheets').scrollTo(300, 300)`); await sleep(100);
    const middleOfView = await centre(".cv-sheets"), dragFrom = await scrolled();
    await drag(middleOfView, -150, -100);
    const dragTo = await scrolled();
    assert.deepEqual([dragTo.left - dragFrom.left, dragTo.top - dragFrom.top], [150, 100], "dragging moves a zoomed page with the pointer, sideways and down");
    assert.ok(!(await s.evaluate("document.activeElement.dataset.field")), "and a drag is not a click on a word");
    assert.equal(await s.evaluate(`getComputedStyle(document.querySelector('.cv-sheets')).cursor`), "grab", "a zoomed page shows it can be grabbed");
    await s.S("Input.dispatchMouseEvent", { type: "mouseWheel", ...middleOfView, deltaX: 0, deltaY: 100, modifiers: 2 }); await sleep(300);
    assert.equal(await size(), "175", "Ctrl and a mouse wheel take one step");
    await s.S("Input.dispatchMouseEvent", { type: "mouseWheel", ...middleOfView, deltaX: 0, deltaY: -8, modifiers: 2 }); await sleep(300);
    const pinched = Number(await size());
    assert.ok(pinched > 175 && pinched < 200, `a trackpad pinch zooms smoothly, to ${pinched}%`);
    await s.fill(".cv-zoom select", "fit"); await sleep(400);
    const line = () => s.evaluate(`(() => { const line = document.querySelector('.cv-divider'), { x, y, width, height } = line.getBoundingClientRect();
      return { x: Math.round(x + width / 2), y: Math.round(y + height / 2), form: Math.round(document.querySelector('.cv-form').getBoundingClientRect().width), editor: document.querySelector('.cv-editor').clientWidth, now: line.ariaValueNow, saved: localStorage.getItem('framelab-cv-form-width') }; })()`);
    const lineAt = await line();
    await drag(lineAt, 120, 0);
    const widened = await line();
    assert.deepEqual([widened.form, widened.saved], [lineAt.form + 120, String(lineAt.form + 120)], "dragging the line makes the form wider, and is remembered");
    assert.ok(Number(widened.now) > Number(lineAt.now), "screen readers hear the new share");
    await s.evaluate(`document.querySelector('.cv-divider').focus()`); await s.key("ArrowLeft"); await sleep(100);
    assert.equal((await line()).form, lineAt.form + 96, "the arrow keys move it too");
    await s.key("End"); await sleep(100);
    assert.equal((await line()).form, widened.editor - 240, "and the page always keeps some room");
    const reset = await line();
    for (const [type, clickCount] of [["mousePressed", 1], ["mouseReleased", 1], ["mousePressed", 2], ["mouseReleased", 2]]) await s.S("Input.dispatchMouseEvent", { type, x: reset.x, y: reset.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount });
    await sleep(200);
    assert.deepEqual([(await line()).form, (await line()).saved], [lineAt.form, null], "a double click puts it back");
    pass("A zoomed page is dragged any way with a mouse and zoomed with Ctrl and the wheel; the line beside the form moves with a mouse or keys");

    // On a phone: pinch the page, scroll it any way, and swipe between the form and the page.
    await s.S("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await s.viewport(390, 844, true); await sleep(500);
    const touch = (type, points) => s.S("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const swipe = async (from, to, y) => { await touch("touchStart", [[from, y]]); for (let part = 1; part <= 4; part++) await touch("touchMove", [[from + (to - from) * part / 4, y + part]]); await touch("touchEnd", []); await sleep(400); };
    const pinch = async ({ x, y }, from, to) => {
      await touch("touchStart", [[x - from, y], [x + from, y]]);
      for (let part = 1; part <= 6; part++) { const apart = from + (to - from) * part / 6; await touch("touchMove", [[x - apart, y], [x + apart, y]]); await sleep(40); }
      await touch("touchEnd", []); await sleep(600);
    };
    const showing = () => s.evaluate(`document.querySelector('.cv-editor').classList.contains('show-page')`);
    assert.equal(await showing(), false);
    await swipe(330, 60, (await centre(".cv-steps")).y);
    assert.equal(await showing(), true, "swiping left shows the page");
    assert.ok(await s.evaluate(`!!document.querySelector('.cv-zoom').offsetParent`), "with the page, a phone has the size buttons too");
    await pinch(await centre(".cv-sheets"), 40, 120);
    const fingers = await s.evaluate(`(() => { const box = document.querySelector('.cv-sheets'); return { size: document.querySelector('.cv-zoom select').value, wide: box.scrollWidth > box.clientWidth, page: document.documentElement.scrollWidth, scale: visualViewport.scale }; })()`);
    assert.ok(Number(fingers.size) >= 100 && fingers.wide && fingers.page === 390 && fingers.scale === 1, `pinching zooms the page, not the editor: ${JSON.stringify(fingers)}`);
    await s.evaluate(`document.querySelector('.cv-sheets').scrollTo(200, 400)`); await sleep(100);
    await swipe(60, 330, (await centre(".cv-sheets")).y);
    assert.equal(await showing(), true, "on a zoomed page, a swipe scrolls it instead of leaving");
    await pinch(await centre(".cv-sheets"), 150, 20);
    assert.equal(await size(), "fit", "pinching it small again goes back to Fit");
    await swipe(60, 330, (await centre(".cv-sheets")).y);
    assert.equal(await showing(), false, "swiping right goes back to the form");
    await s.S("Emulation.setTouchEmulationEnabled", { enabled: false });
    await s.viewport(1440, 900); await sleep(500);
    pass("On a phone the page is pinched and scrolled any way, and a swipe moves between the form and the page");

    await s.click("#cv-tab-design"); await s.clickText("Burgundy"); await settled();
    assert.equal((await cv()).look.colors.primary, "#6d1f33");
    await s.evaluate(`(() => { const input = document.querySelector('.cv-form input[type=color]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '#ffe066'); input.dispatchEvent(new Event('input', { bubbles: true })); })()`); await settled();
    const { primary } = (await cv()).look.colors, light = [1, 3, 5].map((at) => parseInt(primary.slice(at, at + 2), 16) / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    assert.ok(1.05 / (0.2126 * light[0] + 0.7152 * light[1] + 0.0722 * light[2] + 0.05) >= 4.5, `${primary} can be read`);
    assert.ok(await s.evaluate(`document.querySelector('.cv-form').textContent.includes('Made darker')`), "and the change is explained");
    pass("Colors restyle the CV, and ones too light to read are made darker");

    const before = (await s.active()).json, count = (await s.saved()).pages.length;
    await s.click("#cv-tab-finish"); await s.clickText("Copy to the design editor"); await s.waitPages(count + 1); await s.ready();
    const copy = await s.active();
    assert.equal(copy.type ?? "artboard", "artboard"); assert.ok(layersOf(copy).some((layer) => layer.text === "Sam Okafor"));
    assert.ok((await s.saved()).pages.some((page) => page.json === before), "the CV itself has not changed");
    pass("A CV can be copied to the design editor without changing it");

    // However far into a zoomed page, a tap goes back to the start of a page, or on to the next. The senior example has two pages.
    await s.goto(new URL("?new=cv&template=cv-senior&words=example", url).href);
    await s.until(`document.querySelectorAll('.cv-sheets canvas').length > 1`, "the example's pages", 120);
    await s.S("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await s.viewport(390, 844, true); await sleep(500);
    await s.click(".cv-switch"); await sleep(300);
    await s.fill(".cv-zoom select", "200"); await sleep(600);
    const pagesNow = await s.evaluate(`document.querySelectorAll('.cv-sheet').length`);
    assert.ok(pagesNow >= 2, `the example has more than one page, so Next is tested: ${pagesNow}`);
    const tap = async (selector) => { const at = await centre(selector); await touch("touchStart", [[at.x, at.y]]); await touch("touchEnd", []); await sleep(900); };
    const turn = () => s.evaluate(`(() => { const box = document.querySelector('.cv-sheets'), view = box.getBoundingClientRect(), [back, , on] = document.querySelector('.cv-turn').children;
      return { label: document.querySelector('.cv-turn span').textContent, back: back.ariaDisabled, on: on.ariaDisabled, left: Math.round(box.scrollLeft), top: Math.round(box.scrollTop),
        tops: [...box.querySelectorAll('.cv-sheet')].map((sheet) => Math.round(sheet.getBoundingClientRect().top - view.top)), tall: Math.min(back.offsetHeight, on.offsetHeight), page: document.documentElement.scrollWidth }; })()`);
    await s.evaluate(`document.querySelector('.cv-sheets').scrollTo(250, 600)`); await sleep(300);
    const deep = await turn();
    assert.deepEqual([deep.label, deep.back, deep.on, deep.tall >= 44, deep.page], [`Page 1 of ${pagesNow}`, "false", "false", true, 390], `deep in a zoomed page, the page buttons show and are large enough to tap: ${JSON.stringify(deep)}`);
    await tap(".cv-turn > :last-child");
    const second = await turn();
    assert.deepEqual([second.label, second.tops[1], second.left, second.back], [`Page 2 of ${pagesNow}`, 16, 0, "false"], `Next goes to the top-left corner of the next page: ${JSON.stringify(second)}`);
    await s.evaluate(`document.querySelector('.cv-sheets').scrollBy(300, 700)`); await sleep(300);
    await tap(".cv-turn > :first-child");
    const startAgain = await turn();
    assert.deepEqual([startAgain.label, startAgain.tops[1], startAgain.left], [`Page 2 of ${pagesNow}`, 16, 0], `Previous inside a page goes back to its start: ${JSON.stringify(startAgain)}`);
    await tap(".cv-turn > :first-child");
    const home = await turn();
    assert.deepEqual([home.label, home.left, home.top, home.back], [`Page 1 of ${pagesNow}`, 0, 0, "true"], `then to the top-left corner of the first page, where Previous stops: ${JSON.stringify(home)}`);
    // Arabic lines start at the right, so an Arabic page starts at its top-right corner.
    await s.goto(new URL("?new=cv&template=cv-sidebar&words=example&language=ar", url).href);
    await s.until(`!!document.querySelector('.cv-sheets canvas')`, "the Arabic example's page", 120);
    await s.click(".cv-switch"); await sleep(300);
    await s.fill(".cv-zoom select", "200"); await sleep(600);
    await s.evaluate(`document.querySelector('.cv-sheets').scrollTo(0, 600)`); await sleep(300);
    const edges = () => s.evaluate(`(() => { const box = document.querySelector('.cv-sheets'), view = box.getBoundingClientRect(), sheet = box.querySelector('.cv-sheet').getBoundingClientRect();
      return { dir: box.querySelector('.cv-sheet').dataset.dir, right: Math.round(box.clientLeft + box.clientWidth - (sheet.right - view.left)), top: Math.round(box.scrollTop), back: document.querySelector('.cv-turn').children[0].ariaDisabled }; })()`);
    const leftSide = await edges();
    assert.deepEqual([leftSide.dir, leftSide.back, leftSide.right < 0], ["rtl", "false", true], `at the left of an Arabic page, its start is out of view: ${JSON.stringify(leftSide)}`);
    await tap(".cv-turn > :first-child");
    const rightSide = await edges();
    assert.deepEqual([rightSide.right, rightSide.top, rightSide.back], [16, 0, "true"], `Previous goes to the top-right corner of an Arabic page, where its lines start: ${JSON.stringify(rightSide)}`);
    // A computer's scrollbar takes room at the right, so the page keeps the same space from what still shows.
    await s.S("Emulation.setTouchEmulationEnabled", { enabled: false });
    await s.viewport(1440, 900); await sleep(500);
    await s.evaluate(`document.querySelector('.cv-sheets').scrollTo(0, 700)`); await sleep(300);
    const bar = await s.evaluate(`(() => { const box = document.querySelector('.cv-sheets'); return box.offsetWidth - box.clientWidth - box.clientLeft; })()`);
    await s.click(".cv-turn > :first-child"); await sleep(900);
    const wide = await edges();
    assert.deepEqual([wide.right, wide.top, wide.back], [16, 0, "true"], `on a computer too, beside a ${bar} px scrollbar: ${JSON.stringify(wide)}`);
    pass("Previous and Next go to the start of each page, however far into a zoomed page, at the top-right in Arabic, on a phone and a computer");
    await s.end();
  },

  async cvimport(url) {
    const s = await session(url), at = (address) => new URL(address, url).href, colors = { primary: "#1f3d33", accent: "#b4532a", text: "#26302b", line: "#d5dad7" };
    const dialog = (words) => s.until(`document.querySelector('.import-modal')?.innerText.includes(${JSON.stringify(words)})`, words, 300);
    // From the website, with nothing saved yet.
    await s.goto(at("/start/"));
    await s.evaluate("localStorage.clear()");
    await s.evaluate("document.querySelector('a[href*=\"new=import\"]').click()");
    await dialog("Choose a file");
    const word = path.join(s.downloads, "Maya.docx"), maya = sampleCv("cv-classic");
    maya.sections[1].title = "My journey";
    fs.writeFileSync(word, Buffer.from(await writeDocx(maya, { width: 794, height: 1123 }, colors, { cv: true }).arrayBuffer()));
    await s.setFiles("[data-cv-import]", [word]); await dialog("Check your CV");
    assert.match(await s.evaluate("document.querySelector('.import-result').innerText"), /Maya Holloway[\s\S]*My journey[\s\S]*not a usual one/);
    await s.look("cv-import");
    await s.fill('.import-result select[aria-label="What “My journey” is"]', "experience"); await sleep(200);
    assert.equal(await s.evaluate("document.querySelectorAll('.import-result li.unsure').length"), 0);
    await s.viewport(390, 844, true); await sleep(300);
    assert.ok(await s.evaluate("document.documentElement.scrollWidth <= 390 && document.querySelector('.import-modal').scrollWidth <= 390"), "fits a phone");
    await s.look("cv-import-phone"); await s.viewport(1440, 900);
    await s.clickText("Use this CV"); await s.until("document.querySelectorAll('.cv-sheets canvas').length === 1", "the CV", 300); await sleep(600);
    let [page, ...others] = (await s.saved()).pages;
    assert.equal(others.length, 0, "the empty CV makes room");
    assert.deepEqual([page.name, readCv(page.json).sections[1].kind, readCv(page.json).sections[1].entries.length], ["Maya Holloway CV", "experience", 3]);
    pass("A Word file from the start page is checked beside the original, put right, and opens as an editable CV");

    // CVs in several templates go out as PDFs and come back.
    const everything = (cv) => cvText({ ...cv, language: undefined }).split("\n").map((text) => text.trim()).filter(Boolean).sort();
    const wrong = [];
    for (const [template, size] of [["cv-sidebar", 794], ["cv-academic", 794], ["cv-data", 816], ["cv-timeline", 794], ["cv-margin", 794], ["cv-portrait", 794]]) {
      const cv = sampleCv(template === "cv-timeline" || template === "cv-margin" ? "cv-engineer" : template), file = path.join(s.downloads, `${template}.framelab`);
      cv.look.template = template;
      fs.writeFileSync(file, JSON.stringify({ version: 2, name: template, activeId: "cv", pages: [{ id: "cv", name: "CV", type: "cv", width: size, height: size === 816 ? 1056 : 1123, json: writeCv(cv) }], assets: {} }));
      await s.openProject(file, false); await s.until("document.querySelectorAll('.cv-sheets canvas').length >= 1", template, 300);
      await s.click("#cv-tab-finish"); await sleep(300);
      const pdf = await s.download(".pdf", () => s.click(".cv-save"));
      await s.click(".cvs-button"); await s.clickText("Import a CV"); await s.setFiles("[data-cv-import]", [pdf]); await dialog("Check your CV");
      assert.ok(await s.evaluate("document.querySelectorAll('.import-source img').length") >= 1, "the original is shown");
      if (template === "cv-sidebar") await s.look("cv-import-pdf");
      const before = (await s.saved()).pages.length;
      await s.clickText("Use this CV"); await s.waitPages(before + 1);
      const { json, width } = (await s.active());
      assert.equal(width, size, "the paper is kept");
      const came = everything(readCv(json)), went = everything(cv);
      if (came.join() !== went.join()) wrong.push({ template, lost: went.filter((text) => !came.includes(text)), added: came.filter((text) => !went.includes(text)) });
    }
    assert.deepEqual(wrong, []);
    pass("CVs exported as PDFs in six templates come back with every word where it was");

    await s.click(".cvs-button"); await s.clickText("Import a CV");
    const broken = path.join(s.downloads, "broken.docx"), resume = path.join(s.downloads, "resume.json");
    fs.writeFileSync(broken, "not a Word file"); fs.writeFileSync(resume, JSON.stringify(jsonResume(sampleCv("cv-sales"))));
    await s.setFiles("[data-cv-import]", [broken]); await dialog("is damaged, or is not a Word file");
    await s.setFiles("[data-cv-import]", [resume]); await dialog("Check your CV"); await s.clickText("Use this CV"); await sleep(600);
    assert.deepEqual(everything(readCv((await s.active()).json)), everything(sampleCv("cv-sales")));
    pass("JSON Resume files open, and a damaged file is refused with the reason");
    await s.end();
  },
  async cvletters(url) {
    const s = await session(url), settled = () => sleep(900), form = "document.querySelector('.cv-form-scroll')", panel = () => s.evaluate(`${form}.innerText`);
    const cv = sampleCv("cv-classic"), letters = async () => readCv((await s.active()).json).letters ?? [];
    delete cv.sample;
    const file = path.join(s.downloads, "letters.framelab");
    fs.writeFileSync(file, JSON.stringify({ version: 2, name: "Letters", activeId: "cv", pages: [{ id: "cv", name: "Maya CV", type: "cv", width: 794, height: 1123, json: writeCv(cv) }], assets: {} }));
    await s.openProject(file, false);
    await s.until("document.querySelectorAll('.cv-sheets canvas').length === 1", "the CV");
    await s.click("#cv-tab-letters"); await s.clickText("New letter");
    await s.until("document.activeElement.dataset.field === 'letter/role'", "the job title is ready to type");
    await s.fill('[data-field="letter/role"]', "Regional manager"); await s.fill('[data-field="letter/company"]', "Ridge & Trail");
    await s.fill('[data-field="letter/recipient"]', "Ms Patel"); await s.fill('[data-field="letter/date"]', "2027-01-14");
    assert.equal(await s.evaluate("document.querySelector('[data-field=\"letter/greeting\"]').placeholder"), "Dear Ms Patel,");
    await s.clickText("I am applying for the Regional manager role at Ridge & Trail.");
    await s.clickText("At Fern & Field, I cut late deliveries from 12% to 3% by rebuilding the weekly route plan.");
    await s.clickText("I would be glad to talk whenever suits you. Thank you for your time."); await settled();
    const [first] = await letters();
    assert.deepEqual([first.role, first.company, first.recipient, first.date, first.text.lines.length], ["Regional manager", "Ridge & Trail", "Ms Patel", "2027-01-14", 3]);
    assert.match(await panel(), /Nothing stands out/);
    assert.equal(await s.evaluate("document.querySelector('.cv-sheets').getAttribute('aria-label')"), "Letter pages");
    await s.look("cv-letter");
    pass("A letter is written in its own step, from sentences made of the person's own CV, and shown in the CV's template");

    await s.clickText("Use for another job"); await settled();
    assert.equal((await letters()).length, 2);
    assert.equal(await s.evaluate("document.querySelector('[data-field=\"letter/company\"]').value"), "", "the old company is not carried over");
    await s.fill('[data-field="letter/company"]', "Acme"); await settled();
    assert.match(await panel(), /mentions “Ridge & Trail”, which is in another of your letters/);
    await s.click("#cv-tab-finish"); await s.until(`${form}.innerText.includes('Letter “Acme” has')`, "the last step names the letter");
    await s.evaluate("document.querySelector('[aria-label=\"Go there: letter “Acme”\"]').click()"); await s.until("document.querySelector('[data-field=\"letter/company\"]')?.value === 'Acme'", "the letter opens");
    await s.clickText("Delete letter"); await settled();
    assert.equal((await letters()).length, 1);
    await s.undo(); assert.equal((await letters()).length, 2, "a deleted letter comes back");
    await s.redo(); assert.equal((await letters()).length, 1);
    pass("A letter can be used for another job, warns when it names the old company, and can be deleted and brought back");

    const picture = () => s.evaluate("document.querySelector('.cv-sheets canvas').toDataURL()");
    await s.click(".letter-list button"); await settled();
    const before = await picture();
    await s.click("#cv-tab-design"); await s.evaluate("[...document.querySelectorAll('.cv-design')].find((card) => card.querySelector('strong').textContent === 'Portrait panel').click()"); await settled();
    await s.click("#cv-tab-letters"); await settled();
    assert.notEqual(await picture(), before, "the letter follows the template");
    await s.viewport(390, 844, true); await settled();
    assert.ok(await s.evaluate(`document.documentElement.scrollWidth <= 390 && ${form}.scrollWidth <= 390`), "fits a phone");
    assert.ok(await s.evaluate("[...document.querySelectorAll('.cv-steps button')].every((tab) => tab.scrollWidth <= tab.clientWidth && tab.getBoundingClientRect().right <= 390)"), "all four steps fit");
    await s.look("cv-letter-phone");
    pass("Letters follow the CV's template, and the four steps fit a phone");
    await s.end();
  },
  async cvdownload(url) {
    const s = await session(url), cv = sampleCv("cv-classic"), letter = { id: "one", role: "Regional manager", company: "Ridge & Trail", date: "2027-01-14", text: { lines: [[{ text: "I would like to join Ridge & Trail." }], [{ text: "Thank you." }]] } };
    delete cv.sample;
    cv.letters = [letter];
    const file = path.join(s.downloads, "download.framelab");
    fs.writeFileSync(file, JSON.stringify({ version: 2, name: "Download", activeId: "cv", pages: [{ id: "cv", name: "Maya CV", type: "cv", width: 794, height: 1123, json: writeCv(cv) }], assets: {} }));
    await s.openProject(file, false);
    await s.until("document.querySelectorAll('.cv-sheets canvas').length === 1", "the CV");
    await s.click("#cv-tab-finish"); await sleep(400);
    const get = async (part, format, extension = `.${format}`) => {
      await s.fill('[data-download="part"]', part); await s.fill('[data-download="format"]', format);
      const kept = await s.download(extension, () => s.click(".cv-save"));
      return { name: path.basename(kept).replace(/^kept-\d+-/, ""), data: fs.readFileSync(kept) };
    };
    await s.look("cv-download");
    const pdf = await get("cv", "pdf");
    assert.equal(pdf.name, "Maya-Holloway-CV.pdf");
    const { info, marked, parts } = await readPdfStructure(pdf.data), role = (kind) => parts.filter((part) => part.role === kind).map(({ text }) => text);
    assert.deepEqual([info.Title, info.Author, info.Language, marked], ["Maya Holloway – CV", "Maya Holloway", "en", true]);
    assert.deepEqual(role("H1"), ["Maya Holloway"]);
    assert.deepEqual(role("H2"), ["Profile", "Experience", "Education", "Skills", "Languages"]);
    assert.equal(role("H3")[0], "Operations Manager, Fern & Field");
    assert.ok(role("LI").some((text) => text.includes("Cut late deliveries from 12% to 3%")), JSON.stringify(role("LI")));
    assert.ok(role("Link").length >= 2, "links are in the structure");
    pass("The CV's PDF is named after its owner, and says its title, author, language, headings, lists, and links");

    const both = await get("both", "pdf"), pages = await readPdf(both.data);
    assert.equal(both.name, "Maya-Holloway-CV-and-letter-Ridge-Trail.pdf");
    assert.equal(pages.length, 2);
    assert.match(pages[0].text, /14 January 2027[\s\S]*I would like to join[\s\S]*Yours faithfully/);
    assert.match(pages[1].text, /Experience/);
    const word = await get("letter", "docx");
    assert.equal(word.name, "Maya-Holloway-Letter-Ridge-Trail.docx");
    assert.ok(word.data.includes("<w:t xml:space=\"preserve\">I would like to join Ridge &amp; Trail.</w:t>"));
    const text = (await get("cv", "txt")).data.toString("utf8");
    assert.match(text, /EXPERIENCE\r\n\r\n?|EXPERIENCE\r\n/);
    const { data: json } = await get("cv", "json");
    assert.equal(JSON.parse(json).basics.name, "Maya Holloway");
    const names = new Set(fs.readdirSync(s.downloads));
    await s.fill('[data-download="part"]', "both"); await s.fill('[data-download="format"]', "pdf"); await s.click(".cv-download .cv-check input"); await s.clickText("Download two files");
    for (let tries = 0; tries < 200 && fs.readdirSync(s.downloads).filter((name) => !names.has(name) && name.endsWith(".pdf")).length < 2; tries++) await sleep(100);
    assert.deepEqual(fs.readdirSync(s.downloads).filter((name) => !names.has(name) && name.endsWith(".pdf")).sort(), ["Maya-Holloway-CV.pdf", "Maya-Holloway-Letter-Ridge-Trail.pdf"]);
    pass("The CV and its letter download together or apart, and as Word, plain text, and JSON Resume");

    // Pictures, at about 200 dots an inch, look like the PDF: one per page, numbered when there are more.
    const dpi = 200 / 96, cvPdf = await readPdf(pdf.data, dpi), bothPdf = await readPdf(both.data, dpi);
    await s.fill('[data-download="format"]', "pdf"); await s.evaluate("document.querySelector('.cv-download .cv-check input')?.checked && document.querySelector('.cv-download .cv-check input').click()");
    const png = await get("cv", "png");
    assert.equal(png.name, "Maya-Holloway-CV.png");
    assert.equal(png.data.subarray(1, 4).toString(), "PNG");
    const pngPixels = decodePng(png.data);
    assert.equal(pngPixels.width, 1654, "A4 at 200 dots an inch");
    const looks = [pictureLooksLikePdf(pngPixels, cvPdf[0], "PNG of the CV")];
    const before = new Set(fs.readdirSync(s.downloads));
    await s.fill('[data-download="part"]', "both"); await s.fill('[data-download="format"]', "jpg");
    assert.ok((await s.evaluate("document.querySelector('.cv-download').innerText")).includes("one picture for each page"), "the menu says pictures come one per page");
    await s.click(".cv-save");
    const fresh = () => fs.readdirSync(s.downloads).filter((name) => !before.has(name) && name.endsWith(".jpg")).sort();
    for (let tries = 0; tries < 300 && fresh().length < 2; tries++) await sleep(100);
    assert.deepEqual(fresh(), ["Maya-Holloway-CV-and-letter-Ridge-Trail-1.jpg", "Maya-Holloway-CV-and-letter-Ridge-Trail-2.jpg"]);
    for (const [index, name] of fresh().entries()) {
      const data = fs.readFileSync(path.join(s.downloads, name));
      assert.equal(data.readUInt16BE(0), 0xffd8, `${name} is a JPG`);
      looks.push(pictureLooksLikePdf(await decodePicture(data), bothPdf[index], `JPG page ${index + 1}`));
    }
    console.log(JSON.stringify(looks));
    pass("The CV and its letter download as PNG and JPG pictures, one for each page, that look like the PDF");
    await s.end();
  },
  async cvshare(url) {
    const s = await session(url), at = (address) => new URL(address, url).href;
    await s.goto(at("/editor/?new=cv&template=cv-classic&words=example"));
    await s.until("document.querySelectorAll('.cv-sheets canvas').length === 1", "the example CV", 300);
    await s.click("#cv-tab-finish"); await sleep(400);
    await s.click('[data-share="copy"]');
    await s.until(`!!document.querySelector('[data-share="link"]')`, "the link", 100);
    const link = await s.evaluate(`document.querySelector('[data-share="link"]').value`), cv = readCv((await s.active()).json), code = link.split("#")[1];
    assert.ok(link.startsWith(at("/view/#1.")), link.slice(0, 60));
    assert.ok(link.length < 4000, `${link.length} characters`);
    await s.look("cv-share");
    // A changed CV needs a new link, so the old one goes.
    await s.click("#cv-tab-content"); await sleep(300);
    await s.fill('[data-field="headline"]', "Head of Operations"); await sleep(900);
    await s.click("#cv-tab-finish"); await sleep(400);
    assert.equal(await s.evaluate(`!!document.querySelector('[data-share="link"]')`), false, "the old link is gone after a change");
    await s.end();
    pass("The Finish step copies a short link to the CV, and drops it once the CV changes");

    // Another browser, with nothing saved, opens the link. A new session opens the editor first, so forget that.
    const other = await session(url);
    await other.newcomer();
    const asked = server ? server.seen.length : 0;
    await other.goto(link);
    await other.until("!!document.body.dataset.ready", "the shared CV", 300);
    await other.look("cv-shared-view");
    assert.equal(await other.evaluate("localStorage.getItem('framelab-project-v2')"), null, "viewing saves nothing");
    assert.ok(await other.evaluate("document.querySelectorAll('.view-page').length") >= 1, "the page is drawn");
    assert.equal(await other.evaluate("document.querySelector('.view-text h1').textContent"), cv.person.name);
    assert.deepEqual(await other.evaluate("[...document.querySelectorAll('.view-text h2')].map((heading) => heading.textContent)"), ["Profile", "Experience", "Education", "Skills", "Languages"]);
    assert.equal(await other.evaluate("document.title"), `${cv.person.name} · FrameLab`);
    assert.deepEqual(await other.evaluate("[...document.querySelectorAll('.view-text a')].map(({ href }) => href)"), [`mailto:${cv.person.email}`, `tel:${cv.person.phone.replace(/[^\d+]/g, "")}`]);
    // The text version is there for screen readers, and shows itself when a link in it is reached with Tab.
    await other.evaluate("document.querySelector('.view-text a').focus()");
    assert.ok(await other.evaluate("document.querySelector('.view-text').getBoundingClientRect().width > 300"), "a focused link in the text can be seen");
    // Only the viewer's own code is loaded, not the design editor's.
    assert.equal(await other.evaluate("performance.getEntriesByType('resource').some(({ name }) => /\\/assets\\/(editor|App)-/.test(name))"), false, "the design editor is not loaded");
    const pdf = fs.readFileSync(await other.download(".pdf", () => other.click('[data-view="pdf"]'))), [page] = await readPdf(pdf);
    assert.ok(page.text.includes(cv.person.name) && page.text.includes("Experience"), page.text.slice(0, 200));
    await other.click('[data-view="keep"]');
    await other.until(`(JSON.parse(localStorage.getItem('framelab-project-v2') || 'null')?.pages ?? []).some(({ type }) => type === 'cv')`, "the copy in My CVs", 300);
    const kept = readCv((await other.saved()).pages.find(({ type }) => type === "cv").json);
    assert.equal(JSON.stringify(kept.sections), JSON.stringify(cv.sections));
    assert.equal(kept.person.name, cv.person.name);
    assert.equal(await other.evaluate("location.hash"), "", "the CV leaves the address once it is saved");
    if (server) {
      const words = [code.slice(2, 40), cv.person.name, encodeURIComponent(cv.person.name)], leaked = server.seen.slice(asked).filter((address) => words.some((word) => address.includes(word)));
      assert.deepEqual(leaked, [], "the server never receives the CV");
    }
    pass("A shared link opens in a browser with nothing saved, draws the CV, downloads its PDF, and saves a copy, and the server never receives it");

    // A new page each time: changing only the # keeps the same page.
    await other.goto(at("/privacy.html"));
    await other.goto(at(`/view/#${code.slice(0, code.length - 60)}`));
    await other.until("!document.querySelector('.view-problem').hidden", "the message", 100);
    assert.match(await other.evaluate("document.querySelector('.view-problem').innerText"), /broken or incomplete/);
    const arabic = { ...sampleCv("arabic"), language: "ar" };
    await other.goto(at("/privacy.html"));
    await other.goto(at(`/view/#${await packCv(arabic, "letter")}`));
    await other.until("!!document.body.dataset.ready", "the Arabic CV", 300);
    assert.deepEqual(await other.evaluate("[document.documentElement.dir, document.documentElement.lang, document.querySelector('[data-view=pdf]').textContent, document.querySelector('.view-page').width / document.querySelector('.view-page').height]"),
      ["rtl", "ar", "تنزيل PDF", 816 / 1056]);
    await other.look("cv-shared-arabic");
    assert.equal(await other.evaluate("localStorage.getItem('framelab-cv-form-language')"), null, "the editor's own language is left alone");
    pass("A broken link says so, and an Arabic CV opens from right to left, in Arabic, on its own paper");
    await other.end();
  },
  async cvweb(url) {
    const at = (address) => new URL(address, url).href, named = (file) => path.basename(file).replace(/^kept-\d+-/, "");
    // Download a CV as a web page from the Finish step, then open the file with the network switched off.
    const webPage = async (s, photo = false) => {
      await s.click("#cv-tab-finish"); await sleep(400);
      await s.fill('[data-download="format"]', "html"); await sleep(200);
      if (photo) { await s.click('[data-download="photo"]'); await sleep(200); }
      return s.download(".html", () => s.click(".cv-save"));
    };
    const opened = async (file, label) => {
      const reader = await session(url);
      await reader.S("Network.enable");
      await reader.S("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
      await reader.goto(pathToFileURL(file).href);
      await reader.until("document.fonts.status === 'loaded'", `the fonts of ${label}`, 100);
      return reader;
    };
    const read = (reader) => reader.evaluate(`(() => {
      const box = (selector) => { const rect = document.querySelector(selector)?.getBoundingClientRect(); return rect && { left: rect.left, right: rect.right }; };
      return {
        lang: document.documentElement.lang, dir: document.documentElement.dir, title: document.title,
        headings: [...document.querySelectorAll('h1, h2, h3')].map((heading) => heading.tagName + ' ' + heading.textContent),
        links: [...document.querySelectorAll('a')].map(({ href }) => href),
        person: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent),
        fonts: [...new Set([...document.fonts].filter(({ status }) => status === 'loaded').map(({ family }) => family.replace(/"/g, '')))].sort(),
        // Anything loaded from an address, which would fail offline.
        fetched: performance.getEntriesByType('resource').map(({ name }) => name).filter((name) => !name.startsWith('data:')),
        scripts: [...document.scripts].filter(({ type }) => type !== 'application/ld+json').length,
        image: document.querySelector('header img') && { width: document.querySelector('header img').naturalWidth, alt: document.querySelector('header img').alt },
        heading: box('.entry h3'), dates: box('.entry .dates'), wide: document.documentElement.scrollWidth <= innerWidth,
        // A phone number's "+" is drawn before its digits, on either side of the page.
        plusFirst: [...document.querySelectorAll('.contact a[href^="tel:"]')].map((link) => { const range = document.createRange(), text = link.firstChild; range.setStart(text, 0); range.setEnd(text, 1); const plus = range.getBoundingClientRect().left; range.setStart(text, 1); range.setEnd(text, 2); return link.textContent.startsWith('+') ? plus < range.getBoundingClientRect().left : true; }),
      };
    })()`);

    const s = await session(url);
    await s.goto(at("/editor/?new=cv&template=cv-classic&words=example"));
    await s.until("document.querySelectorAll('.cv-sheets canvas').length === 1", "the example CV", 300);
    await s.click("#cv-tab-finish"); await sleep(400);
    await s.fill('[data-download="format"]', "html"); await sleep(200);
    assert.match(await s.evaluate("document.querySelector('.cv-download').innerText"), /GitHub Pages[\s\S]*search engines can find it/);
    assert.equal(await s.evaluate(`!!document.querySelector('[data-download="photo"]')`), false, "no photo choice without a photo");
    const file = await webPage(s), cv = readCv((await s.active()).json);
    assert.equal(named(file), "Maya-Holloway-CV.html");
    await s.end();
    const reader = await opened(file, "the English page"), page = await read(reader);
    assert.deepEqual([page.lang, page.dir, page.title], ["en", "ltr", "Maya Holloway – Operations manager"]);
    assert.deepEqual(page.headings.slice(0, 3), ["H1 Maya Holloway", "H2 Profile", "H2 Experience"]);
    assert.ok(page.headings.includes("H3 Operations Manager, Fern & Field"), page.headings.join(" | "));
    assert.ok(page.links.includes("mailto:maya@holloway.example") && page.links.includes("tel:02055500131"), page.links.join(" "));
    assert.equal(page.person["@type"], "Person");
    assert.equal(page.person.name, cv.person.name);
    assert.deepEqual(page.fonts, ["DM Sans", "Lora"], "the template's fonts come inside the file");
    assert.deepEqual(page.fetched, [], "nothing is loaded from elsewhere");
    assert.equal(page.scripts, 0);
    assert.ok(page.dates.left > page.heading.right, "dates sit at the end of the line");
    await reader.look("cv-web-page");
    // A phone, and paper.
    await reader.viewport(375, 812); await sleep(300);
    assert.equal((await read(reader)).wide, true, "nothing runs off a phone's screen");
    await reader.look("cv-web-phone");
    const { data } = await reader.S("Page.printToPDF", { printBackground: false }), printed = await readPdf(Buffer.from(data, "base64"));
    assert.ok(printed.length <= 2 && printed[0].text.includes("Maya Holloway") && printed[0].text.includes("Experience"), `${printed.length} printed pages`);
    await reader.end();
    pass("A CV downloads as one web page that opens offline, with its template's fonts and colors, real headings and links, search data, and no scripts");

    const portrait = await session(url);
    await portrait.goto(at("/editor/?new=cv&template=cv-portrait&words=example"));
    await portrait.until("document.querySelectorAll('.cv-sheets canvas').length >= 1", "the portrait CV", 300);
    const plain = await webPage(portrait);
    assert.doesNotMatch(fs.readFileSync(plain, "utf8"), /<img/, "the photo is left out unless chosen");
    const pictured = await webPage(portrait, true), name = readCv((await portrait.active()).json).person.name;
    await portrait.end();
    const withPhoto = await opened(pictured, "the page with a photo"), shown = await read(withPhoto);
    assert.deepEqual(shown.image, { width: 480, alt: `Photo of ${name}` });
    assert.ok(fs.statSync(pictured).size < 600_000, `${fs.statSync(pictured).size} bytes`);
    await withPhoto.look("cv-web-photo");
    await withPhoto.end();

    const arabic = await session(url);
    await arabic.goto(at("/editor/?new=cv&template=cv-sidebar&words=example&language=ar"));
    await arabic.until("document.querySelectorAll('.cv-sheets canvas').length >= 1", "the Arabic CV", 300);
    const arabicFile = await webPage(arabic), wanted = readCv((await arabic.active()).json);
    await arabic.end();
    const rtl = await opened(arabicFile, "the Arabic page"), arabicPage = await read(rtl);
    assert.deepEqual([arabicPage.lang, arabicPage.dir], ["ar", "rtl"]);
    assert.equal(arabicPage.headings[0], `H1 ${wanted.person.name}`);
    assert.ok(arabicPage.headings.some((heading) => heading.startsWith("H2 ") && /[\u0600-\u06ff]/.test(heading)), arabicPage.headings.join(" | "));
    assert.ok(arabicPage.fonts.length && arabicPage.fonts.every((family) => ["Amiri", "Cairo", "Tajawal"].includes(family)), arabicPage.fonts.join());
    assert.ok(arabicPage.dates.right < arabicPage.heading.left, "dates sit at the end of the line, which is the left");
    assert.deepEqual(arabicPage.fetched, []);
    assert.deepEqual(arabicPage.plusFirst, [true], "the phone number reads left to right on an Arabic page");
    await rtl.look("cv-web-arabic");
    await rtl.end();
    pass("The photo goes in only when chosen, and an Arabic CV's page runs from right to left with Arabic fonts");
  },
  async cvarabic(url) {
    const s = await session(url), at = (address) => new URL(address, url).href, plainly = (text) => text.normalize("NFKC").replace(/[\u200e\u200f\u202a-\u202e]/g, "");
    await s.goto(at("/editor/?new=cv&template=cv-sidebar&words=example&with=letter&language=ar"));
    await s.until("document.querySelectorAll('.cv-sheets canvas').length === 1", "the Arabic example", 300); await sleep(900);
    await s.look("cv-arabic");
    assert.equal(readCv((await s.active()).json).language, "ar");
    // The form is in Arabic too. English is only left in names, such as templates, fonts, and file types.
    const english = () => s.evaluate(`(() => {
      const root = document.querySelector('.cv-form'), found = [], names = /^(A4|Letter|English|PDF|Word \\(\\.docx\\)|JSON Resume)$/;
      const see = (text) => { if (/[A-Za-z]{2}/.test(text) && !/[\\u0600-\\u06ff]/.test(text) && !names.test(text.trim()) && !/[@.]\\w|\\.\\w{3}|^[a-z]/.test(text)) found.push(text.trim()); };
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) { const at = walk.currentNode.parentElement; if (!at.closest('[lang=en], [contenteditable], pre, select:not([data-cv-language])')) see(walk.currentNode.data); }
      for (const at of root.querySelectorAll('[aria-label], [title], [placeholder]')) for (const name of ['aria-label', 'title', 'placeholder']) if (at.getAttribute(name)) see(at.getAttribute(name));
      return found; })()`);
    assert.deepEqual(await s.evaluate("(() => { const form = document.querySelector('.cv-form'); return [form.lang, getComputedStyle(form).direction, document.querySelector('.cv-steps').innerText.split('\\n').join('|')]; })()"), ["ar", "rtl", "المحتوى|التصميم|الخطابات|الإنهاء"]);
    const left = await english();
    for (const step of ["design", "letters", "finish"]) { await s.click(`#cv-tab-${step}`); await sleep(700); await s.look(`cv-arabic-${step}`); left.push(...await english()); }
    await s.click("#cv-tab-letters"); await s.click("[data-letter]"); await sleep(400); left.push(...await english()); await s.look("cv-arabic-letter");
    await s.click("#cv-tab-content"); await s.evaluate("[...document.querySelectorAll('.cv-sections > .cv-row > .cv-row-head .cv-row-title')][1].click()"); await sleep(200);
    await s.evaluate("document.querySelector('.cv-entries .cv-row-title').click()"); await sleep(200); await s.look("cv-arabic-form"); left.push(...await english());
    assert.deepEqual([...new Set(left)], [], "English left in the Arabic form");
    // In a form that runs from right to left, the next step is on the left.
    await s.evaluate("document.querySelector('#cv-tab-content').focus()"); await s.key("ArrowLeft"); assert.equal(await s.evaluate("document.activeElement.id"), "cv-tab-design");
    await s.click(".cv-ui-language"); await sleep(300);
    assert.equal(await s.evaluate("document.querySelector('.cv-form').dir + document.querySelector('.cv-steps').innerText.split('\\n')[0]"), "ltrContent");
    pass("An Arabic CV opens with the form in Arabic, from right to left, with no English left in it, and one button changes it");
    const looks = [], wanted = sampleCv("arabic"), lines = wanted.sections.flatMap(({ text, entries = [] }) => [text, ...entries.map((entry) => entry.text)]).filter(Boolean).flatMap((body) => body.lines.map((line) => line.map(({ text }) => text).join("")));
    for (const [template, name] of [["cv-sidebar", "Two columns"], ["cv-executive", "Amiri"], ["cv-margin", "Side headings"]]) {
      if (template !== "cv-sidebar") {
        await s.click("#cv-tab-design"); await sleep(200);
        await s.evaluate(`[...document.querySelectorAll('.cv-design')].find((card) => card.querySelector('strong').textContent === ${JSON.stringify(cvDesign(template).name)}).click()`); await sleep(1200);
      }
      await s.click("#cv-tab-finish"); await sleep(400);
      const pdf = await s.download(".pdf", () => s.click(".cv-save")), pages = await readPdf(fs.readFileSync(pdf)), { info, parts } = await readPdfStructure(fs.readFileSync(pdf));
      if (template === "cv-sidebar") {
        // A picture of an Arabic CV looks like its PDF too.
        await s.fill('[data-download="format"]', "png");
        const picture = await s.download(".png", () => s.click(".cv-save")), [first] = await readPdf(fs.readFileSync(pdf), 200 / 96);
        looks.push(pictureLooksLikePdf(decodePng(fs.readFileSync(picture)), first, "Arabic PNG and PDF"));
        await s.fill('[data-download="format"]', "pdf");
      }
      fs.copyFileSync(pdf, path.resolve(`.taste-skill/shots/features/${template}-arabic.pdf`));
      const text = plainly(pages.map((page) => page.text).join(" ")).replace(/\s+/g, " ");
      const svg = await s.exportAs("SVG"), picture = await s.exportAs("PNG"), png = decodePng(picture);
      fs.writeFileSync(path.join(shots, `${template}-arabic-page.png`), picture);
      fs.writeFileSync(path.resolve(`.taste-skill/shots/features/${template}-arabic.svg`), svg);
      looks.push(sameLook(pages[0], png, `${name}: PDF and page`, { mean: 1.6, clear: 0.018 }));
      // The same amount of ink, too. Missing letters once passed every check of the text.
      const ink = ({ data, channels }) => { let sum = 0; for (let at = 0; at < data.length; at += channels) sum += 255 - data[at + 1]; return sum; };
      assert.ok(Math.abs(ink(pages[0]) / ink(png) - 1) < 0.03, `${name}: ink ${ink(pages[0]) / ink(png)}`);
      assert.equal(info.Language, "ar");
      assert.ok(!pages.some((page) => page.pictures), `${name}: no words are pictures`);
      const missing = lines.flatMap((line) => line.split(" ")).filter((word) => !text.includes(plainly(word)));
      assert.deepEqual(missing, [], `${name}: ${text}`);
      assert.ok(text.includes("+971 4 555 0131") && text.includes("nour@alshami.example"), text);
      assert.ok(parts.some(({ role, text: said }) => role === "H1" && plainly(said).includes("نور الشامي")), JSON.stringify(parts.slice(0, 4)));
      // What was written can be read again.
      if (template === "cv-sidebar") {
        await s.click(".cvs-button"); await s.clickText("Import a CV"); await s.setFiles("[data-cv-import]", [pdf]);
        await s.until("document.querySelector('.import-modal')?.innerText.includes('Check your CV')", "the import", 300);
        await s.look("cv-arabic-import");
        const read = await s.evaluate("document.querySelector('.import-result').innerText");
        for (const words of ["نور الشامي", "الخبرة العملية", "مشرفة وردية، أسواق النخيل", "تدريب المشرفين الجدد"]) assert.ok(plainly(read).includes(words), `${words}: ${read}`);
        await s.key("Escape"); await sleep(300);
      }
    }
    pass("An Arabic CV starts from a link, and its PDF and PNG look the same, with real Arabic text in the PDF that can be read, searched, and imported");
    console.log(JSON.stringify(looks));
    // Starting an Arabic CV does not choose the form's language: the next English CV has an English form. The key
    // before this one kept every Arabic start as a choice, so it is cleared, and only the language button is kept.
    const form = () => s.evaluate("document.querySelector('.cv-form')?.lang");
    await s.evaluate("localStorage.removeItem('framelab-cv-form-language'), localStorage.setItem('framelab-cv-editor-language', 'ar')");
    await s.goto(at("/editor/?new=cv&template=cv-classic&language=ar"));
    await s.until("document.querySelector('.cv-form')?.lang === 'ar'", "an Arabic form for a new Arabic CV", 300);
    await s.goto(at("/editor/?new=cv&template=cv-classic"));
    await s.until("document.querySelector('.cv-form')?.lang === 'en' && document.querySelector('.cv-steps').innerText.startsWith('Content')", "an English form for a new English CV", 300);
    assert.deepEqual(await s.evaluate("['framelab-cv-form-language', 'framelab-cv-editor-language'].map((key) => localStorage.getItem(key))"), [null, null], "following the CV chooses nothing");
    await s.click(".cv-ui-language"); await sleep(300);
    assert.equal(await form(), "ar");
    await s.goto(at("/editor/?new=cv&template=cv-minimal"));
    await s.until("document.querySelector('.cv-form')?.lang === 'ar'", "the chosen Arabic form for an English CV", 300);
    assert.equal(await s.evaluate("localStorage.getItem('framelab-cv-form-language')"), "ar");
    pass("The form follows each CV's language until the language button is used, and then keeps that choice");
    await s.end();
  },
  async cvcheck(url) {
    const s = await session(url), settled = () => sleep(1000), panel = () => s.evaluate("document.querySelector('.cv-form-scroll').innerText");
    const press = (text) => s.evaluate(`[...document.querySelectorAll('.cv-notices li')].find((item) => item.textContent.includes(${JSON.stringify(text)})).querySelector('button').click()`);
    const cv = sampleCv("cv-classic"), [work] = cv.sections.filter(({ kind }) => kind === "experience");
    delete cv.sample;
    work.title = "My journey";
    work.entries[0].text = { list: "bullet", lines: [[{ text: "Responsible for the weekly route plan" }], [{ text: "Trained the team" }]] };
    const file = path.join(s.downloads, "check.framelab");
    fs.writeFileSync(file, JSON.stringify({ version: 2, name: "Check", activeId: "cv", pages: [{ id: "cv", name: "Maya CV", type: "cv", width: 794, height: 1123, json: writeCv(cv) }], assets: {} }));
    await s.openProject(file, false);
    await s.until("document.querySelectorAll('.cv-sheets canvas').length === 1", "the CV");
    await s.click("#cv-tab-finish"); await settled();
    for (const words of ["“My journey” is not a usual section title", "has no numbers", "starts weakly"]) assert.ok((await panel()).includes(words), `${words}: ${await panel()}`);
    assert.ok(!/score|%/.test((await panel()).replace(/“[^”]*”/g, "")), "there is no made-up score");
    await s.look("cv-check");
    await press("My journey"); await s.until(`document.activeElement.dataset.field === '${work.id}/title'`, "the section's title");
    await s.fill(`[data-field="${work.id}/title"]`, ""); await settled();
    await s.click("#cv-tab-finish"); await s.until("document.querySelector('.cv-form-scroll').innerText.includes('systems should be able to read this CV')", "the fix is seen");
    await press("starts weakly"); await s.until(`document.activeElement.dataset.field === '${work.entries[0].id}/text'`, "the point's box");
    pass("The check finds an odd title, weak openings, and missing numbers in someone's own CV, and goes to each");

    await s.click("#cv-tab-design"); await s.evaluate("[...document.querySelectorAll('.cv-design')].find((card) => card.querySelector('strong').textContent === 'Portrait panel').click()"); await settled();
    await s.click("#cv-tab-finish"); await s.until("document.querySelector('.cv-form-scroll').innerText.includes('words side by side')", "two columns are pointed out");
    await press("words side by side"); await s.until("!!document.querySelector('.cv-designs')", "the templates");
    await s.evaluate("[...document.querySelectorAll('.cv-design')].find((card) => card.querySelector('strong').textContent === 'Classic').click()"); await settled();
    pass("The check follows the template: two columns are pointed out, and one is not");

    await s.click("#cv-tab-finish"); await s.clickText("See the text a system reads");
    await s.until("!!document.querySelector('.cv-plain')", "the text in the PDF", 300);
    const text = await s.evaluate("document.querySelector('.cv-plain').textContent"), order = ["Maya Holloway", "Profile", "Experience", "Operations Manager, Fern & Field", "2021 – Present", "Education", "Skills"];
    order.reduce((from, words) => { const at = text.indexOf(words, from); assert.ok(at >= 0, `${words} comes in order: ${text}`); return at; }, 0);
    await s.fill(".cv-advert", "Operations Manager\n- Stock control with SAP\n- SAP and Excel\n- Forklift licence"); await sleep(300);
    const lists = () => s.evaluate("[...document.querySelectorAll('.cv-words')].map((list) => [...list.children].map((item) => item.firstChild.data))");
    const [missing, both] = await lists();
    assert.ok(missing.includes("SAP") && both.includes("Excel") && both.includes("Operations"), JSON.stringify([missing, both]));
    assert.match(await panel(), /only if it is true for you/);
    assert.ok(!JSON.stringify(await s.saved()).includes("Forklift"), "the advert is not saved");
    await s.look("cv-match");
    await s.viewport(390, 844, true); await settled();
    assert.ok(await s.evaluate("document.documentElement.scrollWidth <= 390 && document.querySelector('.cv-form-scroll').scrollWidth <= 390"), "fits a phone");
    await s.look("cv-match-phone");
    pass("People can read the text inside their PDF, and compare their CV with a job advert that is never saved");
    await s.end();
  },

  async cvdata(url) {
    const s = await session(url), id = createHash("sha256").update(fs.readFileSync("public/templates/media/portrait-sage.jpg")).digest("hex");
    const sample = sampleCv("cv-portrait"), jobs = sample.sections.find(({ kind }) => kind === "experience");
    sample.person.photo = { src: `asset:${id}`, width: 1200, height: 1400 };
    // Enough work for several pages, with one job that must stay private.
    jobs.entries = [...Array.from({ length: 5 }, (_, round) => jobs.entries.map((entry) => ({ ...entry, id: `${entry.id}-${round}`, place: `${entry.place} ${round + 1}` }))).flat(),
      { id: "secret", title: "Private job", hidden: true }];
    const poster = { id: "poster", name: "Poster", type: "artboard", width: 540, height: 700, json: null }, json = writeCv(sample);
    const file = path.join(s.downloads, "job-search.framelab");
    fs.writeFileSync(file, JSON.stringify({ version: 2, name: "Job search", activeId: "cv", pages: [{ id: "cv", name: "Lina CV", type: "cv", width: 794, height: 1123, json }, poster],
      assets: { [id]: `data:image/jpeg;base64,${fs.readFileSync("public/templates/media/portrait-sage.jpg").toString("base64")}` } }));
    const shown = () => s.until(`document.querySelectorAll('.cv-sheets canvas').length > 1`, "all CV pages");
    await s.openProject(file, false);
    await shown();
    assert.equal((await s.active()).json, json, "the CV is saved as it was written");
    await s.reload(); await shown();
    assert.equal((await s.active()).json, json, "and reopens the same");
    pass("A CV opens, saves, and is still there after reloading");

    await s.look("cv-page");
    const count = await s.evaluate(`document.querySelectorAll('.cv-sheets canvas').length`);
    const pages = await readPdf(await s.exportAs("PDF")), text = pages.map((item) => item.text).join(" ").replace(/\s+/g, " ");
    assert.equal(pages.length, count, "the PDF has the pages shown on screen");
    const order = ["Contact", "lina@haddad.example", "Skills", "Languages", "Arabic: native", "Interests", "Lina Haddad", "Marketing lead", "Profile", "Experience", "Marketing Lead, Casa Norte 1", "2022 – Present", "Campaign Manager, Ridge & Trail 5", "Education", `Page ${count} of ${count}`];
    const places = order.map((words) => text.indexOf(words));
    assert.ok(places.every((place, index) => place > (index ? places[index - 1] : -1)), `reading order: ${places}\n${text}`);
    assert.ok(!text.includes("Private job"), "hidden parts are not exported");
    assert.ok(pages[0].links.some(({ url }) => url === "mailto:lina@haddad.example"), "the email address opens");
    pass("A CV exports to PDF in reading order, on as many pages as it needs, without hidden parts");

    await s.click("#cv-tab-finish"); await s.clickText("Duplicate"); await s.waitPages(3);
    assert.equal((await s.active()).json, json);
    await s.undo(); await s.waitPages(2); await s.redo(); await s.waitPages(3); await s.undo(); await s.waitPages(2);
    pass("Copying a CV undoes and redoes in one step");

    const kept = await s.saveProject(), saved = read(kept), cv = saved.pages.find(({ type }) => type === "cv");
    assert.deepEqual([readCv(cv.json), Object.keys(saved.assets)], [readCv(json), [id]], "a download holds the words and the photo");
    await s.end();
    const other = await session(url);
    await other.openProject(kept, false);
    await other.until(`document.querySelectorAll('.cv-sheets canvas').length === ${count}`, "the CV in another browser");
    assert.equal((await other.active()).json, json);
    pass("A downloaded CV opens in another browser with nothing missing");
    await other.end();
  },
  async documents(url) {
    const s = await session(url);
    const doc = async () => JSON.parse((await s.active()).json), status = () => s.evaluate(`document.querySelector('.flat-status').textContent`);
    const words = "Plants do not hurry, and neither should the person who looks after them. Water in the morning and look closely. ";
    const insert = (text) => s.S("Input.insertText", { text });
    const enter = async (modifiers = 0) => { for (const type of ["keyDown", "keyUp"]) await s.S("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, modifiers, ...(type === "keyDown" ? { text: "\r" } : {}) }); };
    const settled = () => sleep(700);
    /** Put the cursor in front of a block's text, or after it. */
    const place = (text, after = false) => s.evaluate(`(() => { const walker = document.createTreeWalker(document.querySelector('.doc-text'), NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) if (walker.currentNode.data.startsWith(${JSON.stringify(text)})) { document.querySelector('.doc-text').focus(); getSelection().collapse(walker.currentNode, ${after} ? walker.currentNode.data.length : 0); return true; } return false; })()`);
    await s.click('[aria-label="Add document"]');
    await s.until(`!!document.querySelector('.doc-text')`, "document editor");
    await s.evaluate(`document.querySelector('.doc-text').focus()`);
    await insert("Garden handbook"); await enter();
    for (let part = 1; part <= 13; part++) {
      if (part % 4 === 1) { await insert("##"); await insert(" "); await insert(`Chapter ${(part + 3) / 4}`); await enter(); }
      await insert(`Part ${part}. ${words.repeat(5)}`); await enter();
    }
    await insert("-"); await insert(" "); await insert("Watering can"); await enter(); await insert("Trowel");
    await settled();
    assert.match(await status(), /^3 pages/);
    const { blocks } = await doc();
    assert.deepEqual([blocks[0].kind, blocks[1].kind, blocks.at(-2).kind, blocks.at(-1).kind], ["title", "h2", "bullet", "bullet"]);
    const before = await readPdf(await s.exportAs("PDF"));
    assert.equal(before.length, 3);
    const flat = (pages) => pages.map(({ text }) => text).join(" ").replace(/\s+/g, " ");
    const at = (pages, part) => pages.findIndex(({ text }) => text.includes(`Part ${part}.`));
    const order = (pages) => { const text = flat(pages); let last = -1; for (let part = 1; part <= 13; part++) { const found = text.indexOf(`Part ${part}.`); assert.ok(found > last, `part ${part} is in order`); last = found; } };
    order(before);
    assert.ok(flat(before).startsWith("Garden handbook Chapter 1 Part 1. Plants do not hurry, and neither should the person who looks after them."), "the text can be searched");
    await s.look("document");
    pass("A three-page document exports pages in order, with text that can be searched");

    assert.ok(await place("Part 2."));
    await insert(`New paragraph. ${words.repeat(14)}`); await enter();
    await settled();
    assert.match(await status(), /^4 pages/);
    const after = await readPdf(await s.exportAs("PDF"));
    assert.equal(after.length, 4);
    order(after);
    assert.ok(at(after, 5) > at(before, 5) || at(after, 6) > at(before, 6), "later text moved to later pages");
    for (const { text } of after) assert.ok(!/Chapter \d\s*\d?\s*$/.test(text), "no heading is left alone at the end of a page");
    const long = await s.active();
    for (let tries = 0; tries < 6 && !(await status()).startsWith("3 pages"); tries++) { await s.evaluate(`document.querySelector('.doc-text').focus()`); await s.key("z", CTRL); await settled(); }
    assert.match(await status(), /^3 pages/);
    for (let tries = 0; tries < 6 && !await s.evaluate(`document.querySelector('[aria-label="Redo (Ctrl Shift Z)"]').disabled`); tries++) { await s.key("z", CTRL | SHIFT); await settled(); }
    assert.match(await status(), /^4 pages/);
    assert.equal((await s.active()).json, long.json, "redo is exact");
    pass("Inserting a paragraph moves everything after it, and undo and redo follow");

    // Styles, links, a picture, a page break, and typing around them.
    assert.ok(await place("Trowel", true));
    await enter(); await enter();
    await insert("See "); await s.key("b", CTRL); await insert("the guide"); await s.key("b", CTRL); await insert(" for more.");
    await s.evaluate(`(() => { const bold = [...document.querySelectorAll('.doc-text *')].filter((item) => item.textContent === 'the guide').at(-1); const range = document.createRange(); range.selectNodeContents(bold); getSelection().removeAllRanges(); getSelection().addRange(range); })()`);
    await sleep(100);
    await s.key("k", CTRL);
    await s.until(`!!document.querySelector('[aria-label="Link address"]')`, "link form");
    await s.fill('[aria-label="Link address"]', "example.com/guide");
    await enter();
    await sleep(200);
    assert.ok(await place(" for more.", true));
    await enter();
    await s.setFiles('[aria-label="Choose pictures"]', [path.resolve("public/images/garden.jpg")]);
    await s.until(`!!document.querySelector('.doc-text img')`, "picture");
    await sleep(300);
    await insert("Below the picture"); await enter(CTRL); await insert("On a new page");
    await settled();
    const rich = await doc(), tail = rich.blocks.slice(-5);
    assert.deepEqual(tail.map(({ kind }) => kind), ["text", "image", "text", "break", "text"]);
    assert.deepEqual(tail[0].spans, [{ text: "See " }, { text: "the guide", b: true, link: "example.com/guide" }, { text: " for more." }]);
    const printed = await readPdf(await s.exportAs("PDF"));
    assert.ok(printed.at(-1).text.trim().startsWith("On a new page") && !printed.at(-2).text.includes("On a new page"));
    assert.ok(printed.some(({ links }) => links.some(({ url }) => url === "https://example.com/guide")), "links work in the PDF");
    const archive = fs.readFileSync(await s.download(".zip", async () => { await s.clickText("Export"); await s.fill(".modal-field:nth-of-type(1) select", "PNG"); await s.clickText("Download PNG"); }));
    assert.equal(archive.readUInt16LE(archive.length - 12), printed.length, "one picture for each page");
    pass("Links, pictures, and page breaks reach the PDF, and pages download as pictures");

    const paste = (html) => s.evaluate(`(() => { const data = new DataTransfer(); data.setData('text/html', ${JSON.stringify(html)}); data.setData('text/plain', 'plain'); document.querySelector('.doc-text').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); })()`);
    await paste(`<h1 onclick="alert(1)">Pasted heading</h1><script>window.pasted = true</script><p>With <b>bold</b> and <a href="javascript:alert(1)">a bad link</a></p><ul><li>One<li>Two</ul><img src=x onerror="window.pasted = true">`);
    await settled();
    const pasted = (await doc()).blocks.slice(-4);
    assert.deepEqual(pasted.map(({ kind, spans }) => [kind, spans.map(({ text }) => text).join("")]), [["text", "On a new pagePasted heading"], ["text", "With bold and a bad link"], ["bullet", "One"], ["bullet", "Two"]].map((item, index) => index ? item : [pasted[0].kind, pasted[0].spans.map(({ text }) => text).join("")]));
    assert.ok(!JSON.stringify(pasted).includes("javascript:") && !await s.evaluate(`!!window.pasted`), "pasted pages cannot run anything");
    pass("Text pasted from a web page keeps its structure and nothing else");

    const saved = await s.active(), file = await s.saveProject();
    await s.reload();
    await s.until(`!!document.querySelector('.doc-text')`, "document after a reload");
    await settled();
    assert.equal((await s.active()).json, saved.json, "a reload changes nothing");
    const clean = await session(url);
    await clean.setFiles('input[accept=".framelab,.json"]', [file]);
    await clean.until(`!!document.querySelector('[data-replace-project]')`, "question before replacing");
    await clean.click("[data-replace-project]");
    await clean.until(`!!document.querySelector('.doc-text img')?.naturalWidth`, "the document and its picture open elsewhere", 300);
    assert.equal((await clean.active()).json, saved.json);
    await clean.end();
    pass("A document survives a reload and opens from a project file");
    await s.end();
  },

  async pdfimport(url) {
    const s = await session(url);
    await s.poster();
    const files = fs.mkdtempSync(path.join(downloadsRoot, "pdf-")), put = (name, data) => { const file = path.join(files, name); fs.writeFileSync(file, data); return file; };
    const modal = () => s.evaluate(`document.querySelector('.modal').innerText`);
    const pick = async (file) => { await s.setFiles('[aria-label="Choose a PDF or CSV file"]', [file]); await s.until(`!!document.querySelector('.modal h2') && !document.querySelector('.modal h2').textContent.startsWith('Opening')`, "PDF dialog", 300); };
    const inspected = () => s.until(`!!document.querySelector('.pdf-pages li') && document.querySelector('.pdf-pages').getAttribute('aria-busy') === 'false'`, "pages are read", 300);
    const sample = await samplePdf(), source = await readPdf(sample);
    await pick(put("report.pdf", sample));
    await inspected();
    assert.deepEqual(await s.evaluate(`[...document.querySelectorAll('.pdf-kind')].map((item) => item.textContent)`), ["Editable", "Editable", "Scan", "Editable"]);
    const report = await modal();
    assert.match(report, /3 text boxes, 1 picture/);
    assert.match(report, /1 piece of text stay/);
    assert.match(report, /1 page is scanned/);
    assert.match(report, /These fonts will be replaced[\s\S]*Helvetica/);
    assert.equal((await s.saved()).pages.length, 1, "nothing is imported before it is confirmed");
    await s.look("pdf-import");
    const pictures = fs.readFileSync(await s.download(".zip", () => s.clickText("Download these pages as PNG")));
    assert.equal(pictures.readUInt16LE(pictures.length - 12), 4);
    await s.until(`!document.querySelector('.modal .modal-primary').disabled`, "drawing ends");
    pass("A PDF says which pages are editable, scanned, and which fonts change, before anything is imported");

    await s.click(".modal .modal-primary");
    await s.waitPages(5);
    await s.ready();
    const pages = (await s.saved()).pages.slice(1);
    assert.deepEqual(pages.map(({ name, width, height }) => [name, width, height]), [["report 1", 794, 1123], ["report 2", 794, 1123], ["report 3 (scan)", 794, 1123], ["report 4", 1280, 720]]);
    for (const [index, page] of pages.entries()) {
      await s.selectPage(page.id);
      const png = decodePng(await s.exportAs("PNG"));
      const wide = Math.min(png.width, source[index].width), tall = Math.min(png.height, source[index].height);
      assert.ok(png.width - wide < 2 && png.height - tall < 2);
      sameLook(crop(png, wide, tall), crop(source[index], wide, tall), `page ${index + 1}`, { mean: 3, clear: 0.03 });
    }
    assert.ok(!JSON.stringify(pages).includes("Secret"), "covered text does not come back");
    assert.deepEqual(layersOf(pages[2]).map(({ type, layerName }) => [type, layerName]), [["Image", "Scanned page"]]);
    assert.ok(layersOf(pages[0])[0].lockMovementX, "the background is locked");
    pass("Imported pages look like the PDF in every size, and covered text stays hidden");

    await s.selectPage(pages[0].id);
    const [, heading, body, photo] = layersOf(pages[0]);
    assert.ok(body.text.length > 150 && !body.text.includes("\n"), "a paragraph flows as one");
    await s.typeInto(heading.id, "Corrected report");
    await s.selectLayer(photo.id);
    await s.setFiles("[data-replace-image]", [path.resolve("public/images/botanical.jpg")]);
    await s.until(`JSON.parse(JSON.parse(localStorage.getItem('${V2}')).pages[1].json).objects.find(({ id }) => id === '${photo.id}').src !== '${photo.src}'`, "replaced picture");
    const changed = (await s.active()), moved = layersOf(changed).find(({ id }) => id === photo.id);
    assert.ok(Math.abs(moved.left - photo.left) < 1 && Math.abs(moved.top - photo.top) < 1, "the new picture takes the old one's place");
    await s.look("pdf-corrected");
    await s.clickText("Export");
    await s.fill(".modal-field:nth-of-type(1) select", "PDF");
    await s.evaluate(`document.querySelector('.modal select option[value="all"]').parentElement.dataset.scope = ''`);
    await s.fill(".modal [data-scope]", "all");
    await sleep(100);
    const exported = await readPdf(fs.readFileSync(await s.download(".pdf", () => s.evaluate(`[...document.querySelectorAll('.modal button')].find((item) => /^Download/.test(item.textContent.trim())).click()`))));
    assert.equal(exported.length, 5);
    assert.ok(exported[1].text.includes("Corrected report") && exported[1].text.replace(/\s+/g, " ").includes("look closely, and write down") && !exported[1].text.includes("Garden report"));
    assert.ok(exported[2].text.includes("Public sentence") && exported[4].text.includes("A wide page"));
    assert.ok(exported[4].box[2] > exported[4].box[3] && exported[1].box[2] < exported[1].box[3], "page sizes stay mixed");
    await s.undo(); await s.undo();
    pass("Text can be corrected and a picture replaced, and the new PDF keeps order and searchable text");

    await s.reopen();
    const count = (await s.saved()).pages.length;
    await pick(put("locked.pdf", lockedPdf("Hidden words", "plant")));
    assert.match(await modal(), /needs a password/);
    await s.fill(".modal input", "wrong one"); await s.click(".modal-primary");
    await s.until(`document.querySelector('.modal').innerText.includes('does not open')`, "wrong password");
    await s.fill(".modal input", "plant"); await s.click(".modal-primary");
    await inspected();
    await s.click(".modal .modal-primary");
    await s.waitPages(count + 1); await s.ready();
    assert.ok(layersOf(await s.active()).some(({ text }) => text === "Hidden words"));
    assert.ok(!await s.evaluate(`JSON.stringify(localStorage).includes('plant"')`), "the password is not kept");
    await pick(put("nocopy.pdf", lockedPdf("Look only", "", -64)));
    await inspected();
    assert.match(await modal(), /does not allow copying/);
    await s.click(".modal .modal-primary");
    await s.waitPages(count + 2); await s.ready();
    assert.deepEqual(layersOf(await s.active()).map(({ type }) => type), ["Image"], "a file that forbids copying becomes a picture");
    await pick(put("broken.pdf", "%PDF-1.4 nonsense"));
    assert.match(await modal(), /could not be read/);
    await s.key("Escape");
    assert.equal((await s.saved()).pages.length, count + 2);
    pass("Passwords, files that forbid copying, and damaged files are each handled");

    await s.selectPage((await s.saved()).pages[0].id);
    await s.clickText(`Layers ${layersOf(await s.active()).length}`, "document.querySelector('.panel-tabs')").catch(() => {});
    await s.click('.layer-row [aria-label="Toggle layer lock"]');
    await sleep(200);
    await s.reopen();
    assert.equal(layersOf(await s.active()).filter(({ lockMovementX }) => lockMovementX).length, 1, "locked layers stay locked after a reload");
    const line = layersOf(await s.active()).find(({ text, lockMovementX }) => text?.startsWith("A little care") && !lockMovementX);
    await s.typeInto(line.id, "A little water.");
    assert.ok(!("lockMovementX" in layersOf(await s.active()).find(({ id }) => id === line.id)), "typing in text does not lock it");
    await s.undo();

    // Our own exports come back as text and pictures too.
    await s.selectPage((await s.saved()).pages[0].id);
    const own = await s.exportAs("PDF");
    await pick(put("poster.pdf", own));
    await inspected();
    await s.click(".modal .modal-primary");
    await s.waitPages(count + 3); await s.ready();
    const copy = layersOf(await s.active());
    // The heading uses a system font, which exports draw as a picture, so it stays in the background.
    assert.ok(copy.some(({ text }) => text === "THE BOTANICAL EDIT") && copy.some(({ layerName }) => layerName === "Picture"), "text and pictures are editable again");
    await s.look("pdf-own");
    pass("A PDF made here can be opened and edited again");

    // People start a long import and look at something else meanwhile. The browser then gives this tab no frames.
    const other = await s.browser.openPage();
    await other.S("Page.bringToFront");
    await s.until("document.hidden", "another tab is in front");
    await pick(put("meanwhile.pdf", sample));
    await inspected();
    await s.click(".modal .modal-primary");
    await s.waitPages(count + 7);
    assert.ok(await s.evaluate("document.hidden"), "the tab was in the background all along");
    await other.close();
    await s.S("Page.bringToFront");
    await s.ready();
    assert.deepEqual((await s.saved()).pages.slice(-4).map(({ name }) => name), ["meanwhile 1", "meanwhile 2", "meanwhile 3 (scan)", "meanwhile 4"]);
    pass("A PDF is read and imported while its tab is in the background");
    await s.end();
  },

  async spreadsheets(url) {
    const s = await session(url);
    const files = fs.mkdtempSync(path.join(downloadsRoot, "csv-"));
    const sheet = async () => readSheet((await s.active()).json), values = async () => calculate(await sheet());
    const cell = async (name) => { await s.evaluate(`(() => { const box = document.querySelector('.sheet-scroll'); box.focus(); box.scrollTop = ${Math.max(0, (Number(name.replace(/\D/g, "")) - 5) * 28)}; box.scrollLeft = ${Math.max(0, (name.charCodeAt(0) - 70) * 110)}; })()`); await s.until(`!!document.querySelector('#cell-${name}')`, name); await sleep(80);
      const point = await s.evaluate(`(() => { const box = document.querySelector('#cell-${name}').getBoundingClientRect(); return { x: box.left + 20, y: box.top + box.height / 2 }; })()`);
      for (const type of ["mousePressed", "mouseReleased"]) await s.S("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 }); await sleep(80); };
    const shown = async (name) => { await cell(name); return s.evaluate(`document.querySelector('#cell-${name}').textContent`); };
    const write = async (name, text) => { await cell(name);
      const [first, ...rest] = text; await s.S("Input.dispatchKeyEvent", { type: "keyDown", key: first, text: first }); await s.S("Input.dispatchKeyEvent", { type: "keyUp", key: first });
      if (rest.length) await s.S("Input.insertText", { text: rest.join("") }); await s.key("Enter"); await sleep(120); };
    const total = (rows) => rows.reduce((sum, value) => sum + value, 0);

    const amounts = Array.from({ length: 1000 }, (_, index) => (index * 7919) % 997), regions = ["North", "South, East", 'The "West"'];
    const csv = ["Order,Region,Amount,Note", ...amounts.map((amount, index) => `${index + 1},${index % 3 ? `"${regions[index % 3].replaceAll('"', '""')}"` : "North"},${amount},${index === 4 ? '"=HYPERLINK(""http://example.com"")"' : index === 5 ? '"two\nlines"' : ""}`)].join("\r\n");
    const source = path.join(files, "Orders.csv");
    fs.writeFileSync(source, csv);
    await s.setFiles('[aria-label="Choose a PDF or CSV file"]', [source]);
    await s.until(`!!document.querySelector('.sheet-scroll')`, "spreadsheet editor");
    await sleep(300);
    const first = await sheet(), start = calculate(first);
    assert.equal(first.rows.length, 1001);
    assert.deepEqual([start(2, 1), start(3, 1), start(5, 3), start(6, 3)], ["South, East", 'The "West"', '=HYPERLINK("http://example.com")', "two\nlines"], "quoted fields and formula-like text stay text");
    await write("F1", "Region"); await write("G1", "Total");
    for (const [index, region] of ["North", "South, East", 'The "West"'].entries()) { await write(`F${index + 2}`, region); await write(`G${index + 2}`, `=SUMIF(B$2:B$1001,F${index + 2},C$2:C$1001)`); }
    await write("F6", "=SUM(C2:C1001)"); await write("F7", "=AVERAGE(C2:C1001)"); await write("F8", "=COUNT(C2:C1001)");
    const totals = async () => { const read = await values(); return [1, 2, 3].map((row) => read(row, 6)).concat(read(5, 5), read(6, 5), read(7, 5)); };
    const expected = (list) => [0, 1, 2].map((region) => total(list.filter((_, index) => index % 3 === region))).concat(total(list), total(list) / 1000, 1000);
    assert.deepEqual(await totals(), expected(amounts));
    await cell("F2"); await s.click('[aria-label="Add a chart"]');
    await s.until(`!!document.querySelector('[aria-label="Chart cells"]')`, "chart");
    await s.fill('[aria-label="Chart cells"]', "F1:G4");
    const [poster] = (await s.saved()).pages, home = (await s.active()).id;
    await s.fill('[aria-label="Add chart to"]', poster.id);
    await s.until(`JSON.parse(localStorage.getItem('${V2}')).activeId === '${poster.id}'`, "the poster opens");
    await s.ready();
    await s.look("sheet-chart");
    pass("A thousand rows import with quoted fields intact, and formulas total them");

    /** What the linked chart draws: its bars, as a share of the first one. */
    const bars = async () => { const page = (await s.saved()).pages.find(({ id }) => id === poster.id), chart = layersOf(page).find((layer) => layer.chart);
      assert.ok(chart, "the chart is on the poster");
      const { charts } = readSheet((await s.saved()).pages.find(({ id }) => id === home).json), fill = chart.objects.filter(({ type, path: steps }) => type === "Path" && steps).map(({ height }) => height);
      assert.equal(charts[0].range, "F1:G4");
      return fill.slice(-3).map((height) => height / fill.at(-3)); };
    const follows = async (label) => { const now = await totals(), found = await bars(); found.forEach((share, index) => assert.ok(Math.abs(share - now[index] / now[0]) < 0.02, `${label}: bar ${index} is ${share}, expected ${now[index] / now[0]}`)); };
    const openSheet = async () => { await s.click(`.page-tab:nth-child(2) .page-open`); await s.until(`!!document.querySelector('.sheet-scroll')`, "spreadsheet"); await sleep(200); };
    await openSheet();
    await follows("at first");
    const look = (await bars())[1];
    await write("C3", "90000");
    const edited = [...amounts]; edited[1] = 90000;
    assert.deepEqual(await totals(), expected(edited));
    await follows("after an edit");
    assert.ok((await bars())[1] > look * 1.3, "the chart changed");
    await cell("C2"); await s.click('[aria-label="Sort Z to A, or high to low"]'); await sleep(400);
    const sorted = await values();
    assert.equal(sorted(1, 2), 90000);
    assert.ok(Array.from({ length: 999 }, (_, row) => sorted(row + 1, 2) >= sorted(row + 2, 2)).every(Boolean), "every row is in order");
    assert.equal(sorted(1, 0), 2, "rows stay together");
    assert.deepEqual(await totals(), expected(edited), "sorting keeps the totals");
    await follows("after sorting");
    const kept = await s.saved();
    await s.reload();
    await s.until(`!!document.querySelector('.sheet-scroll')`, "spreadsheet after a reload"); await sleep(400);
    assert.deepEqual((await s.saved()).pages, kept.pages);
    assert.deepEqual(await totals(), expected(edited));
    assert.equal(await shown("F6"), String(total(edited)));
    await follows("after a reload");
    await s.look("spreadsheet");
    pass("Editing a value and sorting keep totals and the linked chart right, also after a reload");

    await cell("B2"); await s.click('[aria-label="Filter this column"]'); await s.fill('[aria-label="Filter rule"]', "is"); await s.fill('[aria-label="Filter value"]', "North"); await sleep(300);
    assert.match(await s.evaluate(`document.querySelector('.flat-status').textContent`), /^1,001 rows, 335 shown/);
    assert.deepEqual(await totals(), expected(edited), "hidden rows still count");
    await s.clickText("Remove filter");
    await write("I1", "=J1"); await write("J1", "=I1+1"); await write("K1", "=1/0");
    assert.deepEqual([await shown("I1"), await shown("J1"), await shown("K1")], ["#CYCLE!", "#CYCLE!", "#DIV/0!"]);
    await write("I1", "5");
    assert.equal(await shown("J1"), "6", "breaking the circle repairs the rest");
    pass("Filters hide rows without changing totals, and circular references are named");

    const exported = fs.readFileSync(await s.download(".csv", () => s.click('[aria-label="Download as CSV"]')), "utf8"), back = parseCsv(exported);
    const now = await values();
    assert.equal(back.length, 1001);
    assert.deepEqual([back[1][2], back[1][5], back[5][5]], ["90000", "North", String(total(edited))], "values are written, not formulas");
    assert.ok(back.some((row) => row[1] === "South, East") && back.some((row) => row[1] === 'The "West"') && back.some((row) => row[3] === "two\nlines"));
    assert.ok(!/(^|,)"?=/m.test(exported.replaceAll("'=", "")), "formula-like text cannot run in another spreadsheet");
    assert.equal(now(0, 9), 6);
    // Copying keeps formulas, and they follow to their new place.
    await write("M1", "2"); await write("M2", "=M1*2"); await cell("M2");
    await s.evaluate(`(() => { const box = document.querySelector('.sheet-scroll'), data = new DataTransfer(); box.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true })); window.copied = data; })()`);
    await cell("M3");
    await s.evaluate(`document.querySelector('.sheet-scroll').dispatchEvent(new ClipboardEvent('paste', { clipboardData: window.copied, bubbles: true, cancelable: true }))`);
    await sleep(150);
    assert.equal(await shown("M3"), "8");
    const handle = await s.evaluate(`(() => { const box = document.querySelector('[data-fill]').getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; })()`);
    await s.S("Input.dispatchMouseEvent", { type: "mousePressed", ...handle, button: "left", clickCount: 1 });
    for (const y of [20, 56]) await s.S("Input.dispatchMouseEvent", { type: "mouseMoved", x: handle.x - 20, y: handle.y + y, button: "left", buttons: 1 });
    await s.S("Input.dispatchMouseEvent", { type: "mouseReleased", x: handle.x - 20, y: handle.y + 56, button: "left", clickCount: 1 });
    await sleep(200);
    assert.equal(await shown("M5"), "32", "dragging the corner fills formulas down");
    await s.evaluate("document.querySelector('.sheet-scroll').focus()"); await s.key("z", CTRL); await sleep(200);
    assert.equal(await shown("M5"), "");
    pass("CSV files carry values only, and formulas follow when copied or filled");
    await s.end();
  },

  async layouts(url) {
    const s = await session(url);
    await s.openPanel("Brand");
    await s.clickText("New brand kit");
    await s.fill('[aria-label="Brand kit name"]', "Small screens");
    await s.clickText("Save brand kit");
    const inside = (selector) => s.evaluate(`(() => { const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
      return document.documentElement.scrollWidth <= innerWidth && box.left >= -0.5 && box.right <= innerWidth + 0.5 && box.top >= -0.5 && box.bottom <= innerHeight + 0.5; })()`);
    /** The control is inside the window and nothing covers it. */
    const reachable = (selector) => s.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const box = el.getBoundingClientRect(); return box.width > 0 && el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)); })()`);
    for (const theme of ["light", "dark"]) for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1440, 900]]) {
      await s.viewport(width, height, width < 900);
      await s.evaluate(`localStorage.setItem('framelab-theme', '${theme}')`);
      await s.reopen();
      assert.equal(await s.evaluate(`document.documentElement.dataset.theme`), theme);
      for (const label of ["Select", "Hand", "Text", "Shapes", "Images", "Templates", "Brand"])
        assert.ok(await reachable(`.tool-rail [aria-label="${label}"]`), `${label} is reachable at ${width}`);
      const label = `${theme}-${width}`;
      await s.click('.tool-rail [aria-label="Templates"]');
      await s.until(`document.querySelectorAll('.template-card').length === ${read("public/templates/catalog.json").templates.filter(({ category }) => category === "CVs").length}`, "templates");
      await sleep(250);
      assert.ok(await inside("#assets-panel"), `templates fit at ${width}`);
      assert.ok(await reachable('[data-template="cv-classic"]'));
      assert.ok(await reachable('[data-pair="cv-letter"]'));
      await s.look(`templates-${label}`);
      if (width < 900) await s.click('[aria-label="Close assets and layers"]');
      await s.click('.tool-rail [aria-label="Brand"]');
      await s.until(`!!document.querySelector('[aria-label="Apply Small screens"]')`, "brand panel");
      await sleep(250);
      await s.look(`brand-${label}`);
      await s.click('[aria-label="Apply Small screens"]');
      await s.until(`document.querySelector('.brand-preview')?.getAttribute('aria-busy') === 'false'`, "brand dialog", 300);
      assert.ok(await inside(".modal"), `brand dialog fits at ${width}`);
      assert.ok(await reachable(".modal-primary"));
      await s.look(`brand-dialog-${label}`);
      await s.key("Escape");
      if (width < 1280) { await s.click('[aria-label="Open properties"]'); await sleep(250); }
      await s.evaluate(`[...document.querySelectorAll('button')].find((item) => item.textContent.trim() === 'Resize and copy').click()`);
      await s.until(`!!document.querySelector('.size-list')`, "resize dialog");
      await sleep(150);
      assert.ok(await inside(".modal"), `resize dialog fits at ${width}`);
      assert.ok(await reachable(".modal-primary"));
      await s.look(`resize-${label}`);
      await s.key("Escape");
      await s.key("Escape");
      pass(`Templates, brand kits, and resizing fit at ${width}×${height} in the ${theme} theme`);
    }
    await s.viewport(1440, 900);
    await s.evaluate(`localStorage.setItem('framelab-theme', 'light')`);
    await s.reopen();
    const focused = () => s.evaluate(`document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent.trim()`);
    await s.evaluate(`document.querySelector('.tool-rail [aria-label="Templates"]').focus()`);
    await s.S("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
    await s.S("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await s.until(`!!document.querySelector('[data-template="cv-classic"]')`, "templates by keyboard");
    const tabTo = async (match, limit = 40) => { for (let i = 0; i < limit; i++) { await s.key("Tab"); if (match.test(await focused() ?? "")) return; } throw new Error(`Not reached by keyboard: ${match}, at ${await focused()}`); };
    const press = async () => { await s.S("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" }); await s.S("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }); await sleep(200); };
    await tabTo(/^Use Classic template/);
    await press();
    await s.waitPages(2);
    await s.ready();
    await s.evaluate(`[...document.querySelectorAll('button')].find((item) => item.textContent.trim() === 'Resize and copy').focus()`);
    await press();
    await s.until(`!!document.querySelector('.size-list')`, "resize by keyboard");
    for (let i = 0; i < 12; i++) { await s.key("Tab"); assert.ok(await s.evaluate(`document.querySelector('.modal').contains(document.activeElement)`), "focus stays in the dialog"); }
    await s.key("Escape");
    assert.equal(await s.evaluate(`!!document.querySelector('.modal')`), false);
    assert.equal(await focused(), "Resize and copy", "focus returns to the button");
    pass("Templates and resizing work with the keyboard");
    await s.end();
  },
};

// The 200 MB files go last, so a computer short on memory does not slow the other checks.
const names = wanted.length ? wanted : Object.keys(sections).sort((a, b) => Number(a === "large") - Number(b === "large"));
const server = process.env.TEST_URL ? null : await serve();
const url = new URL("/editor/", process.env.TEST_URL || server.url).href;
let failed = 0;
for (const name of names) {
  console.log(`\n${name}`);
  try { await sections[name](url); }
  catch (error) { failed++; console.error(`FAIL ${name}:`, error); }
}
server?.close();
console.log(`\n${results.length} acceptance checks passed${failed ? `, ${failed} sections failed` : ""}.`);
process.exit(failed ? 1 : 0);
