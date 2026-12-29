import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { launch, sleep, waitForDownload } from "./harness.mjs";
import { serve } from "./serve.mjs";

// Exercise the public editor UI in an isolated browser profile.
// Without TEST_URL this checks the production build in dist.
const downloadsRoot = path.resolve(".taste-skill/smoke-downloads");
fs.mkdirSync(downloadsRoot, { recursive: true });
const downloads = fs.mkdtempSync(path.join(downloadsRoot, "run-"));
const server = process.env.TEST_URL ? null : await serve();
const browser = await launch({ downloads });
const { errors } = browser;
const results = [];
const guard = setTimeout(() => {
  console.error("Smoke test timed out");
  void browser.close().finally(() => process.exit(1));
}, 600000);
try {
  const { S, evaluate, until, click, clickText, key } = await browser.openPage();
  const reload = async () => {
    await evaluate(`window.frameLabReloadPending = true`);
    await S("Page.reload");
    await until(`!window.frameLabReloadPending && !!document.querySelector('.upper-canvas') && !document.querySelector('.canvas-loading')`, "fresh editor document");
    await evaluate(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))`);
  };
  const project = () =>
    evaluate(`JSON.parse(localStorage.getItem('framelab-project-v2'))`);
  const count = async () => {
    const p = await project();
    return JSON.parse(
      p.pages.find((page) => page.id === p.activeId).json || '{"objects":[]}',
    ).objects.length;
  };
  const responsiveShots = path.resolve(".taste-skill/shots/responsive");
  fs.mkdirSync(responsiveShots, { recursive: true });
  const pointerClick = async (selector) => {
    const point = await evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) throw Error('Missing control: ' + ${JSON.stringify(selector)});
      const initialRect = element.getBoundingClientRect();
      if (initialRect.top < 0 || initialRect.bottom > innerHeight || initialRect.left < 0 || initialRect.right > innerWidth) element.scrollIntoView({block: 'nearest', inline: 'nearest'});
      const r = element.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (!r.width || !r.height || !element.contains(document.elementFromPoint(x, y)))
        throw Error('Control is not reachable: ' + ${JSON.stringify(selector)} +
          ' at ' + JSON.stringify({x,y,width:r.width,height:r.height,hit:document.elementFromPoint(x,y)?.outerHTML.slice(0,200),scale:visualViewport.scale}));
      return {x, y};
    })()`);
    await S("Input.dispatchMouseEvent", {
      type: "mousePressed",
      ...point,
      button: "left",
      clickCount: 1,
    });
    await S("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      ...point,
      button: "left",
      clickCount: 1,
    });
    await sleep(100);
  };
  const pass = (name) => {
    results.push(name);
    console.log(`PASS ${name}`);
  };
  await S("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await S("Page.navigate", {
    url: new URL("/editor/", process.env.TEST_URL || server.url).href,
  });
  await until(
    `!!document.querySelector('.upper-canvas') && !document.querySelector('.canvas-loading') && !!JSON.parse(localStorage.getItem('framelab-project-v2'))?.pages[0]?.json`,
    "editor initialization",
  );
  // New visitors start with a CV.
  const starter = await count();
  assert.ok(starter > 20, `the starter CV has ${starter} layers`);
  assert.ok(JSON.parse((await project()).pages[0].json).objects.some(({ layerName, text }) => layerName === "Name" && text === "Maya Holloway"));
  pass("Starter CV loads with editable layers");
  const hover = async (selector) => {
    const point = await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      el.scrollIntoView({block: 'center'});
      const r = el.getBoundingClientRect();
      return {x: r.x + r.width / 2, y: r.y + r.height / 2};
    })()`);
    const reachable = await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      return {hit: document.elementFromPoint(${point.x}, ${point.y})?.outerHTML.slice(0, 250), inert: !!el.closest('[inert]'), panel: document.querySelector('#assets-panel').className};
    })()`);
    assert.equal(reachable.inert, false, JSON.stringify(reachable));
    await S("Input.dispatchMouseEvent", {type: "mouseMoved", ...point});
    // Scrolling can slide another control under the resting pointer and open its description
    // first. Wait until the only description on screen belongs to this control.
    await until(`(() => {
      const shown = document.querySelectorAll('[role="tooltip"]');
      const described = document.querySelector(${JSON.stringify(selector)}).getAttribute('aria-describedby');
      return shown.length === 1 && !!described && described.split(' ').includes(shown[0].id);
    })()`, `hover description ${selector} at ${JSON.stringify(point)}`);
    await sleep(50);
  };
  const checkTooltip = async (text) => {
    const state = await evaluate(`(() => {
      const el = document.querySelector('[role="tooltip"]');
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return {
        text: el.textContent,
        portal: el.parentElement === document.body,
        visible: style.visibility === 'visible',
        inside: r.left >= 8 && r.right <= innerWidth - 8 && r.top >= 8 && r.bottom <= innerHeight - 8,
        unclipped: el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
        onTop: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el,
      };
    })()`);
    assert.equal(state.text, text);
    for (const key of ['portal', 'visible', 'inside', 'unclipped', 'onTop'])
      assert.equal(state[key], true, `${key}: ${JSON.stringify(state)}`);
  };
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844], [320, 568]]) {
    await S("Emulation.setDeviceMetricsOverride", {
      width, height, deviceScaleFactor: 1, mobile: false,
    });
    await sleep(180);
    await click('[aria-label="Shapes"]');
    await evaluate(`[...document.querySelectorAll('.asset-categories button')].find(el => el.textContent === 'Icons').click()`);
    await sleep(180);
    for (const theme of ['light', 'dark']) {
      await evaluate(`document.documentElement.dataset.theme = '${theme}'`);
      for (const name of ['lightning', 'check', 'arrow left']) {
        const selector = `[aria-label="Add ${name} icon"]`;
        await hover(selector);
        await checkTooltip(`Add ${name} icon`);
        // Moving onto the description keeps it available for reading.
        const point = await evaluate(`(() => {
          const r = document.querySelector('[role="tooltip"]').getBoundingClientRect();
          return {x: r.x + r.width / 2, y: r.y + r.height / 2};
        })()`);
        await S("Input.dispatchMouseEvent", {type: 'mouseMoved', ...point});
        await sleep(180);
        await checkTooltip(`Add ${name} icon`);
        if (name === 'check') {
          const {data} = await S('Page.captureScreenshot', {format: 'png'});
          fs.writeFileSync(path.join(responsiveShots, `tooltip-${theme}-${width}.png`), Buffer.from(data, 'base64'));
        }
        await key('Escape');
        // The pointer now rests on the control underneath, which may open its own description.
        assert.equal(await evaluate(`[...document.querySelectorAll('[role="tooltip"]')].some((el) => el.textContent === 'Add ${name} icon')`), false);
      }
    }
    // Put keyboard focus on the item and reveal its description without a mouse.
    await S('Input.dispatchMouseEvent', {type: 'mouseMoved', x: width - 2, y: 2});
    await evaluate(`document.querySelector('[aria-label="Add arrow right icon"]').focus()`);
    await key('Tab', 8);
    await key('Tab');
    await until(`!!document.querySelector('[role="tooltip"]')`, 'keyboard description');
    await checkTooltip('Add arrow right icon');
    assert.equal(await evaluate(`document.activeElement.getAttribute('aria-describedby') === document.querySelector('[role="tooltip"]').id`), true);
    await key('Escape');
    await evaluate(`document.activeElement.blur()`);
    await hover('[aria-label="Add shield icon"]');
    await evaluate(`document.querySelector('.asset-scroll').dispatchEvent(new Event('scroll'))`);
    assert.equal(await evaluate(`!!document.querySelector('[role="tooltip"]')`), false);
    if (width < 900) await click('[aria-label="Close assets and layers"]');
    pass(`Hover descriptions escape clipping, stay readable, and support keyboard at ${width}px in both themes`);
  }
  await S('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false});
  await reload();
  if (process.env.FEATURE_ONLY !== "1") {
  const artworkBeforeTheme = JSON.stringify((await project()).pages);
  await S("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: "dark" }],
  });
  await until(`document.documentElement.dataset.theme === 'dark'`, "system dark theme");
  pass("Editor theme follows the system preference");
  await click('[aria-label="Switch to light theme"]');
  assert.equal(await evaluate(`localStorage.getItem('framelab-theme')`), "light");
  await reload();
  await until(`!!document.querySelector('.upper-canvas') && !document.querySelector('.canvas-loading')`, "theme reload");
  assert.equal(await evaluate(`document.documentElement.dataset.theme`), "light");
  pass("Chosen theme survives reload and overrides the system preference");
  await click('[aria-label="Switch to dark theme"]');
  assert.equal(JSON.stringify((await project()).pages), artworkBeforeTheme);
  pass("Changing the editor theme preserves artwork colors and project data");
  await evaluate(`localStorage.removeItem('framelab-theme')`);
  const { identifier: storageBlocker } = await S("Page.addScriptToEvaluateOnNewDocument", {
    source: `for (const method of ['getItem', 'setItem']) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function(key, ...args) {
        if (key === 'framelab-theme') throw new DOMException('Storage unavailable', 'SecurityError');
        return original.call(this, key, ...args);
      };
    }`,
  });
  await reload();
  await until(`!!document.querySelector('.upper-canvas') && !document.querySelector('.canvas-loading') && document.documentElement.dataset.theme === 'dark'`, "theme without storage");
  await click('[aria-label="Switch to light theme"]');
  assert.equal(await evaluate(`document.documentElement.dataset.theme`), "light");
  pass("Theme switch remains usable when browser storage is unavailable");
  await S("Page.removeScriptToEvaluateOnNewDocument", { identifier: storageBlocker });
  await S("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: "light" }],
  });
  await reload();
  await until(`!!document.querySelector('.upper-canvas') && !document.querySelector('.canvas-loading') && document.documentElement.dataset.theme === 'light'`, "editor after theme checks");
  await click('[aria-label="Add circle"]');
  assert.equal(await count(), starter + 1);
  pass("Add a shape");
  await click('[aria-label="Undo (Ctrl Z)"]');
  await sleep(200);
  assert.equal(await count(), starter);
  await click('[aria-label="Redo (Ctrl Shift Z)"]');
  await sleep(200);
  assert.equal(await count(), starter + 1);
  pass("Undo and redo");
  await click('[aria-label="Duplicate (Ctrl D)"]');
  // Undo restores the selection-free document, so select a new shape before duplicating.
  await click('[aria-label="Add square"]');
  const beforeDuplicate = await count();
  await click('[aria-label="Duplicate (Ctrl D)"]');
  assert.equal(await count(), beforeDuplicate + 1);
  pass("Duplicate a selected layer");
  await click('[aria-label="Apply color #234b37"]');
  const colored = await project();
  assert.equal(
    JSON.parse(colored.pages[0].json).objects.at(-1).fill,
    "#234b37",
  );
  pass("Change a layer fill");
  await key("a", 2);
  await click('[aria-label="Group or ungroup selection"]');
  assert.equal(await count(), 1);
  await click('[aria-label="Group or ungroup selection"]');
  assert.equal(await count(), beforeDuplicate + 1);
  pass("Group and ungroup layers");
  await clickText("Add a headingH1");
  // The starter is an A4 CV, where headings use a font that can go inside a PDF.
  assert.equal(
    await evaluate(
      `document.querySelector('[aria-label="Font family"]').value`,
    ),
    "Lora",
  );
  pass("Add editable text and inspect typography");
  await click('[aria-label="Add artboard"]');
  assert.equal((await project()).pages.length, 2);
  assert.equal(await count(), 0);
  await click('[aria-label="Add triangle"]');
  assert.equal(await count(), 1);
  await click('[aria-label="Undo (Ctrl Z)"]');
  await sleep(200);
  assert.equal(await count(), 0);
  pass("Artboards and undo to an empty canvas");
  await reload();
  await sleep(1200);
  await until(
    `!!document.querySelector('.upper-canvas') && !document.querySelector('.canvas-loading')`,
    "reload",
  );
  assert.equal((await project()).pages.length, 2);
  assert.equal(await count(), 0);
  pass("Restore a blank artboard after reload");
  await click(".page-tab .page-open");
  await sleep(250);
  assert.ok((await count()) >= 11);
  pass("Switch artboards without losing layers");
  await clickText("Preview");
  assert.ok(
    await evaluate(
      `!!document.querySelector('.design-preview-image')?.src.startsWith('data:image/png')`,
    ),
  );
  await click('[aria-label="Close dialog"]');
  pass("Design preview");
  const exportFile = async (format) => {
    await clickText("Export");
    await evaluate(
      `(() => { const select = document.querySelector('.modal-field select'); select.value = ${JSON.stringify(format)}; select.dispatchEvent(new Event('change', {bubbles:true})); })()`,
    );
    const before = new Set(fs.readdirSync(downloads));
    await clickText(`Download ${format}`);
    // Chrome can hold a finished file under a temporary name while it is scanned.
    return fs.readFileSync(await waitForDownload(downloads, before, `.${format.toLowerCase()}`));
  };
  const png = await exportFile("PNG");
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  // The starter CV is an A4 page, 794 × 1123.
  assert.equal(png.readUInt32BE(16), 1588);
  assert.equal(png.readUInt32BE(20), 2246);
  pass("PNG export with correct 2× dimensions");
  const svg = (await exportFile("SVG")).toString();
  assert.ok(svg.includes("<svg"));
  assert.ok(svg.includes("Maya Holloway") && svg.includes("<text"), "CV text stays text");
  assert.ok(!/blob:|asset:/.test(svg), "the SVG is self-contained");
  pass("Portable SVG export keeps the CV's text as text");
  const pdf = await exportFile("PDF");
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  pass("PDF export");
  await clickText("My CVs");
  const beforeFiles = new Set(fs.readdirSync(downloads));
  await clickText("Download a backup");
  const savedFile = path.basename(await waitForDownload(downloads, beforeFiles, ".framelab"));
  const saved = JSON.parse(
    fs.readFileSync(path.join(downloads, savedFile), "utf8"),
  );
  assert.equal(saved.pages.length, 2);
  pass("Download a complete project file");
  await click('[aria-label="Close dialog"]');
  await click('[aria-label="Add circle"]');
  const { root } = await S("DOM.getDocument");
  const { nodeId } = await S("DOM.querySelector", {
    nodeId: root.nodeId,
    selector: 'input[accept=".framelab,.json"]',
  });
  await S("DOM.setFileInputFiles", {
    nodeId,
    files: [path.join(downloads, savedFile)],
  });
  await until(`!!document.querySelector('[data-replace-project]')`, "question before replacing");
  await click("[data-replace-project]");
  await until(`(() => {
    const project = JSON.parse(localStorage.getItem('framelab-project-v2'));
    return JSON.parse(project.pages.find(({ id }) => id === project.activeId).json).objects.length === ${JSON.parse(saved.pages[0].json).objects.length};
  })()`, "project import");
  await until(`!document.querySelector('.canvas-loading')`, "imported artboard");
  await sleep(400);
  assert.equal(await count(), JSON.parse(saved.pages[0].json).objects.length);
  pass("Import and restore a project file");
  await click(".panel-tabs > button:nth-child(2)");
  await click('.layer-row:first-child [aria-label="Hide layer"]');
  assert.equal(
    JSON.parse((await project()).pages[0].json).objects.at(-1).visible,
    false,
  );
  await click('.layer-row:first-child [aria-label="Show layer"]');
  assert.equal(
    JSON.parse((await project()).pages[0].json).objects.at(-1).visible,
    true,
  );
  pass("Hide and show layers from the layer panel");
  const invalidFile = path.join(downloads, "invalid.framelab");
  const invalid = structuredClone(saved);
  invalid.pages[0].json = JSON.stringify({
    objects: [{ type: "UnknownShape" }],
  });
  fs.writeFileSync(invalidFile, JSON.stringify(invalid));
  await S("DOM.setFileInputFiles", { nodeId, files: [invalidFile] });
  await until(`document.querySelector('.toast')?.textContent.includes('valid FrameLab')`, "invalid project feedback");
  assert.equal(await count(), JSON.parse(saved.pages[0].json).objects.length);
  assert.ok(
    await evaluate(
      `document.querySelector('.toast').textContent.includes('valid FrameLab')`,
    ),
  );
  pass("Reject invalid projects without replacing the current design");
  await click('[aria-label="Templates"]');
  // The library opens on CVs, each with its matching letter.
  await until(`!!document.querySelector('[data-template="cv-classic"] + [data-pair="cv-letter"]') && !document.querySelector('[data-template="post-grow"]')`, "CV templates first");
  await evaluate(`(() => { const select = document.querySelector('[aria-label="Template category"]');
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'All');
    select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await until(`!!document.querySelector('[data-template="post-grow"]')`, "template catalog");
  await click('[data-template="post-grow"]');
  await until(
    `JSON.parse(localStorage.getItem('framelab-project-v2')).pages.length === 3`,
    "template artboard",
  );
  assert.equal(await count(), 6);
  assert.ok(
    JSON.parse((await project()).pages.at(-1).json).objects.some(
      (object) => object.text === "Room\nto grow.",
    ),
  );
  pass("Create an editable artboard from a template");
  await S("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await sleep(200);
  assert.ok(
    await evaluate("document.documentElement.scrollWidth <= innerWidth"),
  );
  await click('[aria-label="Shapes"]');
  assert.ok(
    await evaluate(
      `getComputedStyle(document.querySelector('.asset-panel')).display !== 'none'`,
    ),
  );
  pass("Mobile tool drawer and no page overflow");
  await key("Escape");
  // Check real pointer hit targets, not programmatic clicks on hidden controls.
  const sizes = [
    [320, 568],
    [360, 740],
    [390, 844],
    [430, 932],
    [640, 960],
    [768, 1024],
    [820, 1180],
    [899, 600],
    [900, 600],
    [1024, 768],
    [1280, 800],
    [1440, 900],
    [1920, 1080],
    [844, 390],
    [667, 375],
    [568, 320],
  ];
  for (const [width, height] of sizes) {
    await S("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: width < 900,
    });
    await S("Emulation.setTouchEmulationEnabled", {
      enabled: width < 900,
      maxTouchPoints: 2,
    });
    await sleep(180);
    await pointerClick('[aria-label="Fit artboard to screen"]');
    const bounds = await evaluate(`(() => {
      const workspace = document.querySelector('.workspace').getBoundingClientRect();
      const board = document.querySelector('.active-artboard .artboard').getBoundingClientRect();
      const toolbar = document.querySelector('.canvas-toolbar');
      return {overflow: document.documentElement.scrollWidth > innerWidth,
        toolbarOverflow: toolbar.scrollWidth > toolbar.clientWidth,
        fits: board.left >= workspace.left && board.right <= workspace.right + 1 &&
          board.top >= workspace.top && board.bottom <= workspace.bottom + 1,
        width: board.width, height: board.height};
    })()`);
    assert.equal(bounds.overflow, false, `Page overflow at ${width}×${height}`);
    assert.equal(
      bounds.toolbarOverflow,
      false,
      `Toolbar overflow at ${width}×${height}`,
    );
    assert.ok(
      bounds.fits && bounds.width > 1 && bounds.height > 1,
      `Artboard clipped at ${width}×${height}: ${JSON.stringify(bounds)}`,
    );
    await pointerClick('[aria-label="Open assets and layers"]');
    if (width < 900) {
      assert.equal(
        await evaluate(
          `document.querySelector('#assets-panel').getAttribute('role')`,
        ),
        "dialog",
      );
      assert.ok(
        await evaluate(
          `document.querySelector('#assets-panel').contains(document.activeElement)`,
        ),
      );
      await key("Tab", 8);
      assert.ok(
        await evaluate(
          `document.querySelector('#assets-panel').contains(document.activeElement)`,
        ),
      );
      if (await evaluate(`!!document.querySelector('[role="tooltip"]')`)) {
        await key("Escape");
        assert.equal(await evaluate(`document.querySelector('#assets-panel').getAttribute('role')`), "dialog");
      }
      await key("Escape");
      assert.equal(
        await evaluate(`document.activeElement.getAttribute('aria-label')`),
        "Open assets and layers",
      );
      await pointerClick('[aria-label="Shapes"]');
      await pointerClick('[aria-label="Close assets and layers"]');
    }
    if (width < 1280) {
      await pointerClick('[aria-label="Open properties"]');
      assert.ok(
        await evaluate(
          `document.querySelector('#properties-panel').contains(document.activeElement)`,
        ),
      );
      await pointerClick('[aria-label="Close properties"]');
      await until(`document.activeElement?.getAttribute('aria-label') === 'Open properties'`, 'properties focus restoration');
      assert.equal(
        await evaluate(`document.activeElement.getAttribute('aria-label')`),
        "Open properties",
      );
    }
    await pointerClick('[aria-label="Project menu"]');
    assert.ok(await evaluate(`!!document.querySelector('#project-menu')`));
    await key("Escape");
    assert.equal(
      await evaluate(`!!document.querySelector('#project-menu')`),
      false,
    );
    await pointerClick('[aria-label="Preview design"]');
    assert.ok(
      await evaluate(
        `document.querySelector('.design-preview-image').naturalWidth > 0`,
      ),
    );
    await key("Escape");
    if ([320, 390, 768, 1024, 1440].includes(width)) {
      const { data } = await S("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(
        path.join(responsiveShots, `${width}x${height}.png`),
        Buffer.from(data, "base64"),
      );
    }
    pass(
      `Responsive canvas, controls, panels, and preview at ${width}×${height}`,
    );
  }
  await S("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await sleep(150);
  await pointerClick('[aria-label="Shapes"]');
  await pointerClick('[aria-label="Add circle"]');
  assert.equal(
    await evaluate(
      `document.querySelector('#assets-panel').getAttribute('role')`,
    ),
    null,
  );
  await pointerClick('[aria-label="Open properties"]');
  assert.equal(
    await evaluate(
      `document.querySelector('#assets-panel').getAttribute('role')`,
    ),
    null,
  );
  const { data: propertiesShot } = await S("Page.captureScreenshot", {
    format: "png",
  });
  fs.writeFileSync(
    path.join(responsiveShots, "390-properties.png"),
    Buffer.from(propertiesShot, "base64"),
  );
  await pointerClick('[aria-label="Close properties"]');
  pass(
    "Touch asset insertion closes its panel and properties remain reachable",
  );
  await pointerClick('[aria-label="Fit artboard to screen"]');
  const zoomBeforePinch = await evaluate(
    `parseInt(document.querySelector('.zoom-value').textContent)`,
  );
  const boardBeforePinch = JSON.stringify((await project()).pages);
  const touchCenter = await evaluate(`(() => {
    const r = document.querySelector('.active-artboard .artboard').getBoundingClientRect();
    return {x:r.x + r.width / 2, y:r.y + r.height / 2};
  })()`);
  const touchPair = (spread) => [
    {
      id: 1,
      x: touchCenter.x - spread,
      y: touchCenter.y,
      radiusX: 1,
      radiusY: 1,
    },
    {
      id: 2,
      x: touchCenter.x + spread,
      y: touchCenter.y,
      radiusX: 1,
      radiusY: 1,
    },
  ];
  await S("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: touchPair(25),
  });
  await S("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: touchPair(45),
  });
  await S("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(200);
  assert.ok(
    await evaluate(
      `parseInt(document.querySelector('.zoom-value').textContent) > ${zoomBeforePinch}`,
    ),
  );
  assert.equal(JSON.stringify((await project()).pages), boardBeforePinch);
  pass("Two-finger pinch zoom preserves artwork");
  await sleep(300);
  const {data: pinchShot} = await S("Page.captureScreenshot", {format: "png"});
  fs.writeFileSync(path.join(responsiveShots, "390-pinch.png"), Buffer.from(pinchShot, "base64"));
  await pointerClick('[aria-label="Hand"]');
  const panBefore = await evaluate(
    `getComputedStyle(document.querySelector('.canvas-scene')).transform`,
  );
  await S("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ id: 1, ...touchCenter }],
  });
  await S("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ id: 1, x: touchCenter.x + 30, y: touchCenter.y + 20 }],
  });
  await S("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(100);
  assert.notEqual(
    await evaluate(
      `getComputedStyle(document.querySelector('.canvas-scene')).transform`,
    ),
    panBefore,
  );
  await pointerClick('[aria-label="Fit artboard to screen"]');
  pass("Touch panning and fit reset");
  await S("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await pointerClick('[aria-label="Open properties"]');
  assert.equal(
    await evaluate(
      `getComputedStyle(document.querySelector('#properties-panel')).animationName`,
    ),
    "none",
  );
  await key("Escape");
  pass("Reduced-motion preference is respected");
  }
  // Regression coverage for the shared workspace, vector assets, placement and guides.
  await S("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await S("Emulation.setTouchEmulationEnabled", { enabled: false });
  const rectangle = (id, left, top) => ({ type: "Rect", id, layerName: id, left, top,
    width: 60, height: 80, fill: "#7d9471", strokeWidth: 0, originX: "left", originY: "top" });
  const fixture = { version: 1, name: "Workspace regression", activeId: "one", pages: [
    { id: "one", name: "First", width: 540, height: 700,
      json: JSON.stringify({ objects: [rectangle("A", 50, 100), rectangle("B", 250, 100), rectangle("C", 380, 300)], background: "#ffffff" }) },
    { id: "two", name: "Second", width: 540, height: 700, json: null },
  ] };
  await evaluate(`localStorage.removeItem('framelab-project-v2'); localStorage.setItem('framelab-project', ${JSON.stringify(JSON.stringify(fixture))})`);
  await reload();
  await until(`document.querySelectorAll('.upper-canvas').length === 2 && !document.querySelector('.canvas-loading')`, "shared canvases");
  await click('[aria-label="Fit all artboards"]');
  const shared = await evaluate(`(() => {
    const w = document.querySelector('.workspace').getBoundingClientRect();
    window.firstCanvas = document.querySelector('[data-artboard-id="one"] .upper-canvas');
    return [...document.querySelectorAll('.artboard')].map(el => {
      const r = el.getBoundingClientRect(); return { left:r.left, right:r.right, top:r.top, bottom:r.bottom,
        fits: r.left >= w.left && r.right <= w.right + 1 && r.top >= w.top && r.bottom <= w.bottom + 1 };
    });
  })()`);
  assert.ok(shared.every(board => board.fits), "both editable artboards fit in the same viewport: " + JSON.stringify(shared));
  await pointerClick('[aria-label="Select artboard Second"]');
  assert.equal((await project()).activeId, "two");
  await click('[aria-label="Add circle"]');
  assert.equal(await count(), 1);
  assert.ok(await evaluate(`window.firstCanvas === document.querySelector('[data-artboard-id="one"] .upper-canvas')`));
  await click('[aria-label="Undo (Ctrl Z)"]');
  await until(`JSON.parse(localStorage.getItem('framelab-project-v2')).pages[1].json === null`, "undo on second artboard");
  pass("Shared artboards stay mounted, editable, and support undo");

  await pointerClick('[aria-label="Select artboard First"]');
  await click('[aria-label="Fit artboard to screen"]');
  const drag = async (from, to, inspect) => {
    const points = await evaluate(`(() => {
      const r = document.querySelector('.active-artboard .upper-canvas').getBoundingClientRect();
      const z = r.width / 540;
      return { a: {x: r.left + ${from.x} * z, y: r.top + ${from.y} * z}, b: {x: r.left + ${to.x} * z, y: r.top + ${to.y} * z} };
    })()`);
    await S("Input.dispatchMouseEvent", { type: "mouseMoved", ...points.a });
    await S("Input.dispatchMouseEvent", { type: "mousePressed", ...points.a, button: "left", clickCount: 1 });
    for (let step = 1; step <= 4; step++) await S("Input.dispatchMouseEvent", {
      type: "mouseMoved", x: points.a.x + (points.b.x - points.a.x) * step / 4,
      y: points.a.y + (points.b.y - points.a.y) * step / 4, buttons: 1,
    });
    await sleep(100);
    if (inspect) await inspect();
    await S("Input.dispatchMouseEvent", { type: "mouseReleased", ...points.b, button: "left", clickCount: 1 });
    await sleep(150);
  };
  await drag({x: 410, y: 340}, {x: 477, y: 143}, async () => {
    assert.ok(await evaluate(`document.querySelectorAll('.alignment-guides text').length >= 2`), "equal-spacing measurements are visible");
  });
  let moved = JSON.parse((await project()).pages[0].json).objects.find(o => o.id === "C");
  assert.ok(Math.abs(moved.left - 450) < 0.1 && Math.abs(moved.top - 100) < 0.1, JSON.stringify(moved));
  assert.equal(await evaluate(`document.querySelectorAll('.alignment-guides').length`), 0, "guides clear after drag");
  pass("Pointer dragging snaps to equal gaps and object edges with live guides");
  await click('[aria-label="Toggle snapping"]');
  await drag({x: 480, y: 140}, {x: 477, y: 143});
  moved = JSON.parse((await project()).pages[0].json).objects.find(o => o.id === "C");
  assert.ok(Math.abs(moved.left - 447) < 1.5 && Math.abs(moved.top - 103) < 1.5, JSON.stringify(moved));
  await click('[aria-label="Toggle snapping"]');
  pass("Disabling snapping allows free placement");

  const drop = async (pageId, type, value, x, y, file = false) => {
    const actualPoint = await evaluate(`(() => {
      const el = document.querySelector('[data-artboard-id="${pageId}"] .upper-canvas');
      const r = el.getBoundingClientRect(); const dt = new DataTransfer();
      if (${file}) dt.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="green"/></svg>'], 'upload.svg', {type:'image/svg+xml'}));
      else dt.setData(${JSON.stringify(type)}, ${JSON.stringify(value)});
      const event = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt,
        clientX: r.left + ${x} * r.width / 540, clientY: r.top + ${y} * r.height / 700 });
      el.dispatchEvent(event);
      return { x: (event.clientX - r.left) * 540 / r.width, y: (event.clientY - r.top) * 700 / r.height };
    })()`);
    await sleep(300);
    return actualPoint;
  };
  await click('[aria-label="Fit all artboards"]');
  await evaluate(`document.querySelector('.workspace').dispatchEvent(new WheelEvent('wheel', {bubbles:true, deltaX:53, deltaY:-27}))`);
  let expectedDrop = await drop("two", "shape", "rectangle", 123, 246);
  let placed = JSON.parse((await project()).pages[1].json).objects.at(-1);
  assert.ok(Math.abs(placed.left - expectedDrop.x) < 0.01 && Math.abs(placed.top - expectedDrop.y) < 0.01);
  assert.equal((await project()).activeId, "two");
  expectedDrop = await drop("one", "text-kind", "body", 61, 350);
  placed = JSON.parse((await project()).pages[0].json).objects.at(-1);
  assert.ok(Math.abs(placed.left - expectedDrop.x) < 0.01 && Math.abs(placed.top - expectedDrop.y) < 0.01);
  expectedDrop = await drop("two", "image", "/images/garden.jpg", 44, 87);
  await until(`JSON.parse(JSON.parse(localStorage.getItem('framelab-project-v2')).pages[1].json).objects.at(-1).type === 'Image'`, "dropped image");
  placed = JSON.parse((await project()).pages[1].json).objects.at(-1);
  assert.ok(Math.abs(placed.left - expectedDrop.x) < 0.01 && Math.abs(placed.top - expectedDrop.y) < 0.01);
  expectedDrop = await drop("one", "", "", 27, 63, true);
  await until(`JSON.parse(JSON.parse(localStorage.getItem('framelab-project-v2')).pages[0].json).objects.at(-1).type === 'Image'`, "uploaded image");
  placed = JSON.parse((await project()).pages[0].json).objects.at(-1);
  assert.ok(Math.abs(placed.left - expectedDrop.x) < 0.01 && Math.abs(placed.top - expectedDrop.y) < 0.01);
  pass("Shapes, text, photos, and uploaded files land at the exact drop point after zoom and pan");

  await clickText("Icons");
  assert.equal(await evaluate(`document.querySelectorAll('.icon-grid button').length`), 52);
  await evaluate(`(() => {
    const select = document.querySelector('[aria-label="Icon category"]');
    select.value = 'Nature'; select.dispatchEvent(new Event('change', {bubbles:true}));
  })()`);
  await until(`document.querySelectorAll('.icon-grid button').length === 8`, "icon category filter");
  await evaluate(`(() => {
    const el = document.querySelector('[aria-label="Search assets"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'no-such-icon');
    el.dispatchEvent(new Event('input', {bubbles:true}));
  })()`);
  await until(`document.querySelectorAll('.icon-grid button').length === 0 && document.querySelector('.icon-library').textContent.includes('No matching icons')`, "empty icon search");
  await evaluate(`(() => {
    const el = document.querySelector('[aria-label="Search assets"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'leaf');
    el.dispatchEvent(new Event('input', {bubbles:true}));
  })()`);
  await until(`document.querySelectorAll('.icon-grid button').length === 1`, "icon search");
  await click('[aria-label="Add leaf icon"]');
  await until(`JSON.parse(JSON.parse(localStorage.getItem('framelab-project-v2')).pages[0].json).objects.at(-1).iconName === 'leaf'`, "vector icon insertion");
  await click('[aria-label="Apply color #234b37"]');
  let icon = JSON.parse((await project()).pages[0].json).objects.at(-1);
  assert.equal(icon.type, "Group");
  assert.ok(icon.objects.every(o => !o.stroke || o.stroke === "#234b37"), "icon strokes change color");
  expectedDrop = await drop("two", "icon", "star", 78, 159);
  await until(`JSON.parse(JSON.parse(localStorage.getItem('framelab-project-v2')).pages[1].json).objects.at(-1).iconName === 'star'`, "icon drag insertion");
  icon = JSON.parse((await project()).pages[1].json).objects.at(-1);
  assert.ok(Math.abs(icon.left - expectedDrop.x) < 0.01 && Math.abs(icon.top - expectedDrop.y) < 0.01);
  await reload();
  await until(`document.querySelectorAll('.upper-canvas').length === 2 && !document.querySelector('.canvas-loading')`, "icon persistence");
  icon = JSON.parse((await project()).pages[1].json).objects.at(-1);
  assert.equal(icon.iconName, "star");
  pass("Search, insert, recolor, drag, and reload editable vector icons");
  await click('[aria-label="Fit all artboards"]');
  const { data: workspaceShot } = await S("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(responsiveShots, "shared-workspace.png"), Buffer.from(workspaceShot, "base64"));
  const pagesBeforeThemes = JSON.stringify((await project()).pages);
  for (const theme of ["light", "dark"]) {
    if (await evaluate(`document.documentElement.dataset.theme !== '${theme}'`))
      await pointerClick(`.theme-toggle[aria-label="Switch to ${theme} theme"]`);
    for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
      await S("Emulation.setDeviceMetricsOverride", {
        width, height, deviceScaleFactor: 1, mobile: width < 900,
      });
      await sleep(180);
      await pointerClick('[aria-label="Fit artboard to screen"]');
      assert.equal(await evaluate(`document.documentElement.scrollWidth > innerWidth`), false,
        `${theme} theme overflows at ${width}px`);
      assert.equal(await evaluate(`getComputedStyle(document.documentElement).colorScheme`), theme);
      await pointerClick('[aria-label="Open assets and layers"]');
      if (width < 900) await pointerClick('[aria-label="Close assets and layers"]');
      if (width < 1280) {
        await pointerClick('[aria-label="Open properties"]');
        await pointerClick('[aria-label="Close properties"]');
      }
      await pointerClick('.theme-toggle');
      await pointerClick('.theme-toggle');
      assert.equal(await evaluate(`document.documentElement.dataset.theme`), theme);
      const { data } = await S("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(responsiveShots, `${theme}-${width}.png`), Buffer.from(data, "base64"));
      pass(`${theme} theme, theme switch, and panels at ${width}×${height}`);
    }
  }
  assert.equal(JSON.stringify((await project()).pages), pagesBeforeThemes);
  assert.deepEqual(errors, []);
  pass("No uncaught browser errors");
  fs.writeFileSync(
    ".taste-skill/smoke-results.json",
    JSON.stringify({ passed: results.length, results }, null, 2),
  );
  console.log(`\n${results.length} browser checks passed.`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  clearTimeout(guard);
  await browser.close();
  server?.close();
}
