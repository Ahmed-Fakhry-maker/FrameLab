// Draw the home screen icons, the pictures shown when someone shares a link, and the website's picture of the editor.
// Run after changing the logo or the look of the editor: npm run build && npm run images
import fs from "node:fs";
import path from "node:path";
import { startLink } from "../src/cvStart.ts";
import { listed } from "../src/site/pages.ts";
import { launch, sleep } from "./harness.mjs";
import { serve } from "./serve.mjs";

const logo = fs.readFileSync("public/framelab-icon.svg", "utf8"), output = path.resolve("public");
const server = await serve(), browser = await launch();
try {
  const page = await browser.openPage();
  await page.viewport(1440, 900);
  // Draw at twice the size, so the picture stays sharp.
  await page.S("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1.5, mobile: false });
  await page.goto(new URL("/privacy.html", server.url).href);
  await page.evaluate(`localStorage.setItem('framelab-theme', 'light')`);
  await page.goto(new URL(startLink({ kind: "cv", template: "cv-classic", example: true }), server.url).href);
  await page.until(`document.querySelector('.cv-form') && document.querySelectorAll('canvas').length > 0`, "editor");
  await sleep(2500);
  const { data: shot } = await page.S("Page.captureScreenshot", { format: "webp", quality: 84 });
  fs.writeFileSync(path.join(output, "images/editor.webp"), Buffer.from(shot, "base64"));
  const { data: font } = await page.evaluate(`(async () => {
    const face = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).find((rule) => /DM Sans Variable/.test(rule.cssText) && /latin-wght/.test(rule.cssText) && !/latin-ext/.test(rule.cssText));
    const bytes = new Uint8Array(await (await fetch(/url\\("?([^")]+)/.exec(face.cssText)[1])).arrayBuffer());
    return { data: btoa(String.fromCharCode(...bytes)) };
  })()`);
  const picture = (file) => `data:image/webp;base64,${fs.readFileSync(path.join(output, file)).toString("base64")}`;
  const draw = async (file, width, height, body, style = "") => {
    await page.viewport(width, height);
    const { frameTree } = await page.S("Page.getFrameTree");
    await page.S("Page.setDocumentContent", { frameId: frameTree.frame.id, html: `<!doctype html><style>
      @font-face { font-family: Brand; src: url(data:font/woff2;base64,${font}); font-weight: 100 1000; }
      * { box-sizing: border-box; margin: 0; } body { width: ${width}px; height: ${height}px; overflow: hidden; font-family: Brand; } ${style}</style>${body}` });
    await page.evaluate(`Promise.all([document.fonts.ready, ...[...document.images].map((image) => image.decode())]).then(() => true)`);
    await sleep(200);
    const { data } = await page.S("Page.captureScreenshot", file.endsWith(".jpg") ? { format: "jpeg", quality: 82 } : { format: "png" });
    fs.mkdirSync(path.dirname(path.join(output, file)), { recursive: true });
    fs.writeFileSync(path.join(output, file), Buffer.from(data, "base64"));
  };
  // Phones round the corners themselves, so the icon fills its square.
  const square = logo.replace(/rx="9"/, "");
  for (const [file, size] of [["apple-touch-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]])
    await draw(file, size, size, square, `svg { display: block; width: 100%; height: 100%; }`);
  const style = `
    body { background: #0b3f3a; color: #fff; }
    .words { position: absolute; left: 64px; top: 0; bottom: 0; width: 470px; display: flex; flex-direction: column; justify-content: center; gap: 22px; }
    svg { width: 72px; height: 72px; } h1 { font-size: 60px; line-height: 1.04; letter-spacing: -.03em; font-weight: 700; text-wrap: balance; }
    p { font-size: 26px; line-height: 1.4; color: #cfe3df; }
    img { position: absolute; top: 56px; box-shadow: 0 24px 70px #0006; }`;
  await draw("share.png", 1200, 630, `<div class="words">${logo}<h1>Write your CV once. Give it the right look.</h1><p>Free, with no account.</p></div>
    <img style="left:800px;width:440px;top:120px" src="${picture("templates/same/cv-consultant.webp")}"><img style="left:600px;width:440px" src="${picture("templates/same/cv-classic.webp")}">`, style);
  for (const { id, name, info } of listed)
    await draw(`share/${id}.jpg`, 1200, 630, `<div class="words">${logo}<h1>${name} CV template</h1><p>${info.ats ? "ATS-friendly, free" : "Free"}${info.pair ? ", with a matching cover letter" : ", with no account"}.</p></div>
      <img style="left:600px;width:530px" src="${picture(`templates/large/${id}.webp`)}">`, style);
  console.log(`Drew 3 icons, ${listed.length + 1} sharing pictures, and the editor.`);
} finally { await browser.close(); server.close(); }
