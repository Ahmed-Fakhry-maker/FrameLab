// The website's pages, the template suggestions, links into the editor, and the backup reminder.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { backupAdvice, fingerprint } from "../src/backup.ts";
import { industries, levels } from "../src/cvInfo.ts";
import { countries, countryOf, readStart, startLink, suggest } from "../src/cvStart.ts";
import { cvDesigns } from "../src/cvDesigns.ts";
import { choices, listed, renderPage, robots, sitemap, sitePages, templatePath } from "../src/site/pages.ts";

test("every mix of answers gets three different templates, and one that tracking systems can read", () => {
  for (const industry of ["", ...industries]) for (const level of ["", ...levels]) for (const { code } of [{ code: "" }, ...countries]) {
    const found = suggest(choices, { industry, level, country: code }), full = found.map(({ id }) => choices.find((choice) => choice.id === id));
    assert.equal(new Set(found.map(({ id }) => id)).size, 3, `${industry} ${level} ${code}`);
    assert.ok(full.some(({ ats }) => ats), `${industry} ${level} ${code} has an ATS-friendly one`);
    if (industry) assert.equal(full[0].industry === industry || full[0].level === level, true, `${industry} ${level} starts with a match`);
  }
});

test("suggestions follow the job, the career stage, and the country's habits about photos", () => {
  assert.equal(suggest(choices, { industry: "Healthcare", level: "Mid-career" })[0].id, "cv-nurse");
  assert.deepEqual(suggest(choices, { industry: "Healthcare", level: "Mid-career" })[0].reasons, ["Made for healthcare", "Suits this stage: mid-career", "ATS-friendly"]);
  assert.equal(suggest(choices, { level: "Career change" })[0].id, "cv-career-change");
  const photos = (code) => suggest(choices, { industry: "Sales and marketing", level: "Mid-career", country: code }).filter(({ id }) => id === "cv-portrait").length;
  assert.equal(photos("DE"), 1);
  assert.equal(photos("GB"), 0);
  // With nothing else to offer, an unusual list still gives what it can.
  assert.equal(suggest(choices.slice(0, 1), {}).length, 1);
});

test("the country comes from the browser's language only when it names one", () => {
  assert.equal(countryOf("en-GB"), "GB");
  assert.equal(countryOf("zh-Hant-TW"), undefined);
  assert.equal(countryOf("en"), undefined);
  assert.equal(countryOf(undefined), undefined);
  assert.equal(new Set(countries.map(({ code }) => code)).size, countries.length);
});

test("links into the editor survive the trip, and odd links open the editor as usual", () => {
  for (const start of [
    { kind: "cv", template: "cv-nurse", letterPaper: true, example: true, withLetter: true },
    { kind: "cv", template: "cv-classic", letterPaper: false, example: false, withLetter: false }, { kind: "board" }, { kind: "sheet" },
  ]) assert.deepEqual(readStart(new URL(startLink(start), "https://example.com").search), start);
  for (const search of ["", "?new=", "?new=virus", "?template=cv-nurse"]) assert.equal(readStart(search), null);
  assert.equal(readStart("?new=cv").template, "cv-classic");
  assert.equal(readStart(`?new=cv&template=${"x".repeat(5000)}`).template.length, 100);
});

test("the website offers every CV design, and promises a matching letter only where there is one", () => {
  assert.deepEqual(listed.map(({ id }) => id), cvDesigns.map(({ id }) => id));
  for (const design of cvDesigns) {
    const page = sitePages.find(({ path }) => path === templatePath(design)), html = renderPage(page, { site: "", js: "/a.js", css: [] });
    assert.ok(page, `${design.id} has a page`);
    assert.equal(html.includes("With a matching letter"), !!design.info.pair, design.id);
    assert.equal(/matching cover letter/.test(page.description), !!design.info.pair, design.id);
    assert.ok(html.includes(startLink({ kind: "cv", template: design.id, letterPaper: design.size.width === 816 }).replaceAll("&", "&amp;")), `${design.id} opens in the editor`);
  }
  const gallery = sitePages.find(({ path }) => path === "/cv-templates/").body;
  assert.equal(gallery.match(/<li class="card"/g).length, cvDesigns.length);
});

test("every website page has its own title and description, one main heading, and links that lead somewhere", () => {
  const paths = new Set(sitePages.map(({ path }) => path)), files = new Set(["/privacy.html", "/credits.html", "/editor/", "/?home"]);
  assert.equal(paths.size, sitePages.length);
  assert.equal(sitePages.length, 3 + listed.length + industries.length);
  for (const key of ["title", "description"]) assert.equal(new Set(sitePages.map((page) => page[key])).size, sitePages.length, `${key}s are different`);
  for (const page of sitePages) {
    const html = renderPage(page, { site: "https://example.com", js: "/site.js", css: ["/site.css"] });
    assert.equal(html.match(/<h1[ >]/g).length, 1, page.path);
    assert.ok(page.title.length <= 65, `${page.path}: the title fits in search results`);
    assert.ok(page.description.length >= 60 && page.description.length <= 200, `${page.path}: ${page.description.length} characters`);
    assert.ok(html.includes(`<link rel="canonical" href="https://example.com${page.path}" />`));
    assert.ok(!/undefined|\[object|NaN/.test(html), page.path);
    assert.ok(!/<script(?! (?:type="module" )?src=)/.test(html), `${page.path} has no script the security rules would stop`);
    assert.ok(fs.existsSync(`public${page.image ?? "/share.png"}`), `${page.path} has a sharing picture`);
    for (const [, link] of html.matchAll(/<a [^>]*href="(\/[^"]*)"/g)) {
      const { pathname, search } = new URL(link.replaceAll("&amp;", "&"), "https://example.com");
      assert.ok(paths.has(pathname) || files.has(pathname), `${page.path} links to ${link}`);
      if (pathname === "/editor/" && search) assert.ok(readStart(search), link);
    }
    for (const [, file] of html.matchAll(/ src="(\/(?:templates|images)[^"]+)"/g)) assert.ok(fs.existsSync(`public${file}`), `${page.path} shows ${file}`);
  }
});

test("search engines get full addresses, or none while the site's address is unknown", () => {
  const map = sitemap("https://example.com");
  for (const { path } of sitePages) assert.ok(map.includes(`<loc>https://example.com${path}</loc>`));
  assert.ok(!map.includes("/editor/"));
  assert.match(robots("https://example.com"), /Sitemap: https:\/\/example\.com\/sitemap\.xml/);
  assert.doesNotMatch(robots(""), /Sitemap/);
  assert.doesNotMatch(renderPage(sitePages[0], { site: "", js: "/a.js", css: [] }), /canonical|og:image/);
});

test("the backup reminder notices changes to names and contents", () => {
  const pages = [{ name: "My CV", json: "{}" }, { name: "Letter", json: null }], last = { at: Date.UTC(2026, 0, 5, 12), pages: fingerprint(pages) };
  assert.equal(backupAdvice(pages, null).needed, true);
  assert.deepEqual(backupAdvice(pages, last), { needed: false, text: "Your backup from January 5, 2026 is up to date." });
  for (const changed of [[{ ...pages[0], name: "CV" }, pages[1]], [{ ...pages[0], json: "{ }" }, pages[1]], pages.slice(0, 1), pages.toReversed()])
    assert.match(backupAdvice(changed, last).text, /changes since your last backup on January 5, 2026/);
});
