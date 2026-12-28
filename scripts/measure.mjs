// Record load time, memory, undo latency, and history size for a project file.
// Usage: node scripts/measure.mjs <build directory> <project.framelab> [label]
import fs from "node:fs";
import { launch, sleep } from "./harness.mjs";
import { serve } from "./serve.mjs";

const [directory = "dist", file = "fixtures/v1/multiple-artboards.framelab", label = directory] = process.argv.slice(2);
const server = await serve(directory);
const browser = await launch({ flags: ["--enable-precise-memory-info", "--js-flags=--expose-gc"] });
const ready = `!!document.querySelector('.upper-canvas') && !document.querySelector('.canvas-loading')`;
const median = (values) => values.sort((a, b) => a - b)[values.length >> 1];
try {
  for (const device of [
    { name: "laptop", width: 1440, height: 900, mobile: false, cpu: 1 },
    { name: "phone (emulated, 4x CPU slowdown)", width: 390, height: 844, mobile: true, cpu: 4 },
  ]) {
    const page = await browser.openPage();
    await page.viewport(device.width, device.height, device.mobile);
    await page.goto(new URL("/editor/", server.url).href);
    await page.until(ready);
    await sleep(800);
    await page.evaluate(`(async () => { localStorage.clear(); localStorage.setItem('framelab-project', ${JSON.stringify(JSON.stringify(JSON.parse(fs.readFileSync(file, "utf8"))))}); })()`);
    await page.reload(); await page.until(ready); await sleep(1500);
    await page.S("Emulation.setCPUThrottlingRate", { rate: device.cpu });
    // Record readiness inside the page. Polling from outside waits behind other work.
    await page.S("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
      const check = () => { if (${ready}) window.readyAt = performance.now(); else requestAnimationFrame(check); };
      requestAnimationFrame(check);
      window.blocked = [];
      new PerformanceObserver((list) => list.getEntries().forEach(({ startTime, duration }) => blocked.push({ startTime, duration })))
        .observe({ type: "longtask", buffered: true });
    })()` });
    const loads = [], blocks = [];
    for (let i = 0; i < 3; i++) {
      await page.S("Page.reload");
      await sleep(5000);
      const { at, longest } = await page.evaluate(`({ at: readyAt, longest: Math.max(0, ...blocked.filter(({ startTime }) => startTime >= readyAt).map(({ duration }) => duration)) })`);
      loads.push(at);
      blocks.push(longest);
    }
    const heap = () => page.evaluate(`(globalThis.gc?.(), performance.memory.usedJSHeapSize / 1048576)`);
    const before = await heap();
    let peak = before;
    for (let i = 0; i < 40; i++) {
      await page.evaluate(`(() => { document.querySelector('[aria-label="Add circle"]').click(); })()`);
      await sleep(30);
      if (i % 5 === 0) peak = Math.max(peak, await page.evaluate(`performance.memory.usedJSHeapSize / 1048576`));
    }
    await sleep(500);
    const after = await heap();
    const undo = [];
    for (let i = 0; i < 9; i++) {
      const elapsed = await page.evaluate(`new Promise(resolve => {
        const start = performance.now();
        document.querySelector('[aria-label="Undo (Ctrl Z)"]').click();
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - start)));
      })`);
      undo.push(elapsed);
      await sleep(120);
    }
    console.log(JSON.stringify({ label, device: device.name, loadMs: Math.round(median(loads)), longestBlockAfterLoadMs: Math.round(median(blocks)),
      heapAfterLoadMB: +before.toFixed(1), peakHeapMB: +peak.toFixed(1), heapAfter40EditsMB: +after.toFixed(1),
      undoMs: +median(undo).toFixed(1),
      storedKB: await page.evaluate(`Math.round(Object.values(localStorage).join('').length / 1024)`) }));
    await page.close();
  }
} finally { await browser.close(); server.close(); }
