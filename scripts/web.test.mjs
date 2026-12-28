// Checks for a CV as a web page: well-formed HTML, search data that parses, right to left for Arabic,
// and nothing in a CV that can add a script or load something from elsewhere.
import test from "node:test";
import assert from "node:assert/strict";
import { contacts, sectionTitle, shownSections } from "../src/cv.ts";
import { cvDesign } from "../src/cvDesigns.ts";
import { sampleCv, sampleIds } from "../src/cvSamples.ts";
import { cvWebPage, webDescription, webPerson } from "../src/cvWeb.ts";

const themeOf = (cv) => ({ ...cvDesign(cv.look.template).theme, ...cv.look.colors, ...cv.look.fonts });
const page = (cv, parts) => cvWebPage(cv, themeOf(cv), parts);
const voids = new Set(["meta", "img", "br", "hr", "link", "input"]);

/** Every element that opens also closes, in order, and attributes are quoted. A small check that needs no parser. */
function wellFormed(html) {
  const body = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, "<script></script>").replace(/<style>[\s\S]*?<\/style>/, "<style></style>");
  const open = [];
  for (const [, closing, name, attributes] of body.matchAll(/<(\/?)([a-z][a-z\d]*)((?:\s+[a-z:-]+(?:="[^"]*")?)*)\s*\/?>/gi)) {
    if (closing) assert.equal(open.pop(), name.toLowerCase(), `</${name}> closes what was opened`);
    else if (!voids.has(name.toLowerCase())) open.push(name.toLowerCase());
    assert.doesNotMatch(attributes.replace(/="[^"]*"/g, ""), /=/, `attributes of <${name}> are quoted`);
  }
  assert.deepEqual(open, [], "everything that opens closes");
  assert.equal(body.replace(/<!doctype html>/, "").replace(/<(\/?)([a-z][a-z\d]*)((?:\s+[a-z:-]+(?:="[^"]*")?)*)\s*\/?>/gi, "").match(/[<>]/), null, "no stray angle brackets");
}
const ldOf = (html) => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const textOf = (html) => html.replace(/<style>[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");

test("every sample makes a well-formed page with its headings, contact links, and search data", () => {
  for (const id of [...sampleIds, "arabic"]) {
    const cv = sampleCv(id), html = page(cv), text = textOf(html), arabic = cv.language === "ar";
    wellFormed(html);
    assert.match(html, arabic ? /<html lang="ar" dir="rtl">/ : /<html lang="en" dir="ltr">/, id);
    assert.equal((html.match(/<h1>/g) ?? []).length, 1, id);
    assert.ok(html.includes(`<h1>${cv.person.name}</h1>`), id);
    for (const section of shownSections(cv)) assert.ok(text.includes(sectionTitle(section, cv.language)), `${id}: ${sectionTitle(section, cv.language)}`);
    for (const { text: words } of contacts(cv.person)) assert.ok(text.includes(words), `${id}: ${words}`);
    if (cv.person.email) assert.ok(html.includes(`href="mailto:${cv.person.email}"`), id);
    const person = ldOf(html);
    assert.equal(person["@context"], "https://schema.org");
    assert.equal(person["@type"], "Person");
    assert.equal(person.name, cv.person.name);
    assert.equal(person.jobTitle, cv.person.headline);
    assert.ok(html.includes(`<meta property="og:title" content="${cv.person.name} – ${cv.person.headline}">`), id);
    assert.ok(webDescription(cv).length <= 160 && webDescription(cv).length > 20, `${id}: ${webDescription(cv)}`);
    // The page loads nothing: no scripts to run, and nothing from another address.
    assert.doesNotMatch(html.replace(/<script type="application\/ld\+json">/, ""), /<script|\bsrc="(?!data:)|url\((?!data:)|<link|<iframe/i, id);
    assert.match(html, /Content-Security-Policy" content="default-src 'none'/, id);
  }
});

test("search data names the person's work, schooling, skills, and languages", () => {
  const person = webPerson(sampleCv("cv-classic"));
  assert.ok(person.worksFor.some(({ name }) => name === "Fern & Field"), JSON.stringify(person.worksFor));
  assert.ok(person.alumniOf.length >= 1 && person.alumniOf.every(({ "@type": type }) => type === "EducationalOrganization"));
  assert.ok(person.knowsAbout.length >= 3 && person.knowsLanguage.length >= 1, JSON.stringify(person));
  assert.equal(person.address.addressLocality, "Leeds, UK");
  assert.equal(person.email, "maya@holloway.example");
  assert.match(person.description, /^Operations manager with nine years/, "the headline is not said twice");
});

test("what someone types cannot add markup, a script, or a harmful link", () => {
  const cv = sampleCv("cv-classic");
  cv.person.name = `Ann </script><script>alert(1)</script> "O'Neil" & <b>co</b>`;
  cv.person.headline = "Lead </title><img src=x onerror=alert(1)>";
  cv.person.links = [{ address: "javascript:alert(1)", label: "Click" }, { address: "example.com/ann" }];
  cv.sections[0].text = { lines: [[{ text: "See " }, { text: "this", link: "javascript:alert(2)" }, { text: " and " }, { text: "that", link: "data:text/html,<b>x" }, { text: " <i>", b: true }]] };
  const html = page(cv);
  wellFormed(html);
  // Typed markup shows as text: no real tag, attribute, or link comes from it.
  assert.doesNotMatch(html, /href="(javascript|data):|<img|<b>|<i>|<script>alert/i);
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"), "the typed tag is shown as words");
  assert.ok(html.includes('href="https://example.com/ann"'));
  assert.equal(ldOf(html).name, cv.person.name, "the search data keeps the name exactly, with its script tags made harmless");
  assert.equal((html.match(/<\/script>/g) ?? []).length, 1, "only the search data's own script element ends");
});

test("the photo is in the page only when it is given, and only as a picture", () => {
  const cv = sampleCv("cv-portrait"), photo = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";
  assert.doesNotMatch(page(cv), /<img/);
  const html = page(cv, { photo });
  assert.ok(html.includes(`<img src="${photo}" alt="Photo of ${cv.person.name}">`));
  wellFormed(html);
  assert.doesNotMatch(page(cv, { photo: 'data:image/svg+xml,<svg onload="alert(1)">' }), /<img/);
  assert.doesNotMatch(page(cv, { photo: "https://example.com/me.jpg" }), /<img/);
});

test("an Arabic page runs right to left, with Arabic fonts, titles, and punctuation", () => {
  const cv = { ...sampleCv("arabic"), language: "ar" }, html = cvWebPage(cv, { ...themeOf(cv), heading: "Amiri", body: "Cairo" });
  assert.match(html, /<html lang="ar" dir="rtl">/);
  assert.match(html, /--heading:"Amiri", Georgia, serif;--body:"Cairo", system-ui, sans-serif/);
  assert.ok(html.includes(`<h2 id="section-1">${sectionTitle(shownSections(cv)[0], "ar")}</h2>`));
  assert.match(html, /<bdi dir="ltr"><a href="mailto:/, "email addresses read left to right");
  assert.match(html, /<bdi dir="ltr"><a href="tel:\+971/, "and so do phone numbers, so the + stays in front");
  assert.match(html, /padding-inline-start/, "lists indent on the reading side");
  const empty = cvWebPage({ ...cv, person: { ...cv.person, name: "", headline: "" } }, themeOf(cv));
  assert.match(empty, /<title>سيرة ذاتية<\/title>/);
});
