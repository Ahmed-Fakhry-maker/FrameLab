// Draw the home screen icons and the picture shown when someone shares a link to the site.
// Run after changing the logo or the look of the editor: npm run build && npm run images
import fs from "node:fs";
import path from "node:path";
import { launch, sleep } from "./harness.mjs";
import { serve } from "./serve.mjs";

const logo = fs.readFileSync("public/framelab-icon.svg", "utf8"), output = path.resolve("public");
const server = await serve(), browser = await launch();
try {
  const page = await browser.openPage();
  await page.viewport(1440, 900);
  await page.goto(server.url);
  await page.until(`!!document.querySelector('.upper-canvas') && !document.querySelector('.canvas-loading')`, "editor");
  await page.evaluate(`localStorage.setItem('framelab-theme', 'light')`);
  await page.reload();
  await page.until(`!!document.querySelector('.upper-canvas') && !document.querySelector('.canvas-loading') && document.querySelectorAll('.page-thumbnail img').length > 0`, "editor");
  await sleep(1500);
  const { data: editor } = await page.S("Page.captureScreenshot", { format: "png" });
  const { data: font } = await page.evaluate(`(async () => {
    const face = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).find((rule) => /DM Sans Variable/.test(rule.cssText) && /latin-wght/.test(rule.cssText) && !/latin-ext/.test(rule.cssText));
    const bytes = new Uint8Array(await (await fetch(/url\\("?([^")]+)/.exec(face.cssText)[1])).arrayBuffer());
    return { data: btoa(String.fromCharCode(...bytes)) };
  })()`);
  const draw = async (file, width, height, body, style = "") => {
    await page.viewport(width, height);
    const { frameTree } = await page.S("Page.getFrameTree");
    await page.S("Page.setDocumentContent", { frameId: frameTree.frame.id, html: `<!doctype html><style>
      @font-face { font-family: Brand; src: url(data:font/woff2;base64,${font}); font-weight: 100 1000; }
      * { box-sizing: border-box; margin: 0; } body { width: ${width}px; height: ${height}px; overflow: hidden; font-family: Brand; } ${style}</style>${body}` });
    await page.evaluate(`Promise.all([document.fonts.ready, ...[...document.images].map((image) => image.decode())]).then(() => true)`);
    await sleep(200);
    await page.screenshot(path.join(output, file));
  };
  // Phones round the corners themselves, so the icon fills its square.
  const square = logo.replace(/rx="9"/, "");
  for (const [file, size] of [["apple-touch-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]])
    await draw(file, size, size, square, `svg { display: block; width: 100%; height: 100%; }`);
  await draw("share.png", 1200, 630, `
    <div class="words">${logo}<h1>Design it in your browser.</h1><p>Posters, social posts, CVs, slides, and whiteboards. No account needed.</p></div>
    <img src="data:image/png;base64,${editor}">`, `
    body { background: #e5f4f0; color: #202832; }
    .words { position: absolute; left: 64px; top: 0; bottom: 0; width: 400px; display: flex; flex-direction: column; justify-content: center; gap: 22px; }
    svg { width: 76px; height: 76px; } h1 { font-size: 58px; line-height: 1.04; letter-spacing: -.03em; font-weight: 700; }
    p { font-size: 25px; line-height: 1.4; color: #45525f; }
    img { position: absolute; left: 520px; top: 78px; width: 1000px; border-radius: 14px; box-shadow: 0 24px 70px #18273840; }`);
  console.log("Drew 3 icons and the sharing picture.");
} finally { await browser.close(); server.close(); }
