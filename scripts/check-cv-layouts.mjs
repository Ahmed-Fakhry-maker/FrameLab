// Draw every CV design with short, normal, long, and awkward CVs, and check that no words are lost,
// overlap, or leave the page. Also checks that the library's CV files match the designs.
// node scripts/check-cv-layouts.mjs [folder for pictures of the designs named after it]
import fs from "node:fs";
import path from "node:path";
import { createServer } from "vite";
import { launch } from "./harness.mjs";

const [folder, ...drawn] = process.argv.slice(2);
const server = await createServer({ server: { port: 0 }, logLevel: "error" });
await server.listen();
const browser = await launch();
try {
  const page = await browser.openPage();
  await page.goto(`${server.resolvedUrls.local[0]}scripts/templates/studio.html`);
  await page.until("!!window.checkCvs", "template studio", 600);
  if (folder) {
    fs.mkdirSync(folder, { recursive: true });
    for (const name of drawn) {
      const [id, which = "normal"] = name.split(":");
      for (const [index, url] of (await page.evaluate(`drawCv(${JSON.stringify(id)}, ${JSON.stringify(which)})`)).entries())
        fs.writeFileSync(path.join(folder, `${id}-${which}-${index + 1}.png`), Buffer.from(url.split(",")[1], "base64"));
    }
  } else {
    const { templates } = JSON.parse(fs.readFileSync("public/templates/catalog.json", "utf8"));
    const saved = Object.fromEntries(templates.filter(({ category }) => category === "CVs").map(({ id }) => [id, JSON.parse(fs.readFileSync(`public/templates/layouts/${id}.json`, "utf8")).json]));
    const { problems, counts, fitted, seconds } = await page.evaluate(`checkCvs(${JSON.stringify(saved)})`);
    for (const problem of problems) console.log(problem);
    if (process.env.COUNTS) console.log(counts, fitted);
    console.log(`${Object.keys(counts).length} CV designs drawn with 12 CVs each in ${seconds} s, ${problems.length} problems.`);
    if (problems.length) process.exitCode = 1;
  }
  if (browser.errors.length) { console.error(browser.errors); process.exitCode = 1; }
} finally {
  await browser.close();
  await server.close();
}
