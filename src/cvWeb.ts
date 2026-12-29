// A CV as one web page someone can put on their own site: real headings, lists, and links, the template's
// colors and fonts, and no scripts. The fonts and the photo travel inside the file, so it also works offline.
// No browser code.
import { contacts, entryDates, entryTitle, hasExtras, lineText, sectionTitle, shownSections } from "./cv.ts";
import type { Body, Cv, Entry, Section } from "./cv.ts";
import type { Span } from "./doc.ts";
import type { Theme } from "./draw.ts";
import { linkAddress } from "./paper.ts";

export type WebPageParts = {
  /** `@font-face` rules for the theme's fonts, with the font files inside them. */
  fonts?: string;
  /** A `data:` address, only when the person chose to include their photo. */
  photo?: string;
};

const escape = (text: string) => text.replace(/[&<>"']/g, (mark) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[mark]!);
/** Only web, email, and phone addresses become links, the same rule as the PDF's. */
const anchor = (address: string | undefined, inside: string) => {
  const href = address && linkAddress(address);
  return href ? `<a href="${escape(href)}">${inside}</a>` : inside;
};
const spans = (line: Span[]) => line.map(({ text, b, i, u, link }) => {
  let html = escape(text);
  if (u) html = `<u>${html}</u>`;
  if (i) html = `<em>${html}</em>`;
  if (b) html = `<strong>${html}</strong>`;
  return anchor(link, html);
}).join("");
const filled = (body: Body | undefined) => (body?.lines ?? []).filter((line) => lineText(line).trim());
function said(body: Body | undefined) {
  const lines = filled(body);
  if (!lines.length) return "";
  if (body!.list) { const tag = body!.list === "number" ? "ol" : "ul"; return `<${tag}>${lines.map((line) => `<li>${spans(line)}</li>`).join("")}</${tag}>`; }
  return lines.map((line) => `<p>${spans(line)}</p>`).join("");
}
/** Skills and languages are often a title and nothing more, so they read as one list. */
const isShort = (entries: Entry[]) => entries.every((entry) => !filled(entry.text).length && !entry.place && !entryDates(entry) && !hasExtras(entry));
/** A project's tools, and its links. */
function extras({ tags = [], links = [] }: Entry) {
  const opened = links.filter(({ address }) => linkAddress(address));
  return (tags.length ? `<p class="tags">${escape(tags.join(" · "))}</p>` : "")
    + (opened.length ? `<ul class="links">${opened.map(({ address, label }) => `<li><bdi dir="ltr">${anchor(address, escape(label || address))}</bdi></li>`).join("")}</ul>` : "");
}

function section(item: Section, index: number, language: Cv["language"]) {
  const id = `section-${index + 1}`, entries = item.entries ?? [], parts = [`<h2 id="${id}">${escape(sectionTitle(item, language))}</h2>`, said(item.text)];
  if (entries.length && isShort(entries)) parts.push(`<ul class="short">${entries.map((entry) => `<li>${escape([entry.title, entry.level].filter(Boolean).join(language === "ar" ? "، " : ", "))}</li>`).join("")}</ul>`);
  else for (const entry of entries) {
    const dates = entryDates(entry, language), title = [entryTitle(entry, language), entry.level].filter(Boolean).join(language === "ar" ? "، " : ", ");
    parts.push(`<div class="entry"><div class="entry-head"><h3>${escape(title)}</h3>${dates ? `<p class="dates">${escape(dates)}</p>` : ""}</div>${extras(entry)}${said(entry.text)}</div>`);
  }
  return `<section aria-labelledby="${id}">${parts.join("")}</section>`;
}

/** For search results and link previews: the headline and the start of the profile. */
export function webDescription(cv: Cv) {
  const profile = shownSections(cv).find(({ kind }) => kind === "profile"), said = filled(profile?.text).map(lineText).join(" ").trim(), headline = cv.person.headline.trim();
  // A profile often starts with the headline's words already.
  const words = said.toLowerCase().startsWith(headline.toLowerCase()) ? said : [headline, said].filter(Boolean).join(". ");
  return words.length > 160 ? `${words.slice(0, 157).replace(/\s+\S*$/, "")}…` : words;
}

/** schema.org data about the person, which search engines read. */
export function webPerson(cv: Cv) {
  const { person } = cv, shown = shownSections(cv), titles = (kind: Section["kind"]) => shown.filter((item) => item.kind === kind)
    .flatMap(({ text, entries = [] }) => [...(text?.list ? filled(text).map(lineText) : []), ...entries.map(({ title }) => title)].map((title) => title.trim()).filter(Boolean));
  const links = person.links.map(({ address }) => linkAddress(address)).filter((address): address is string => !!address && /^https?:/.test(address));
  const places = (kind: Section["kind"], present?: true) => [...new Set(shown.filter((item) => item.kind === kind).flatMap(({ entries = [] }) => entries.filter((entry) => !present || entry.to === "present").map(({ place }) => place?.trim()).filter((place): place is string => !!place)))];
  const data: Record<string, unknown> = {
    "@context": "https://schema.org", "@type": "Person", name: person.name.trim() || undefined, jobTitle: person.headline.trim() || undefined, description: webDescription(cv) || undefined,
    email: linkAddress(person.email)?.startsWith("mailto:") ? person.email.trim() : undefined,
    telephone: linkAddress(person.phone)?.startsWith("tel:") ? person.phone.trim() : undefined,
    address: person.city.trim() ? { "@type": "PostalAddress", addressLocality: person.city.trim() } : undefined,
    url: links[0], sameAs: links.length > 1 ? links.slice(1) : undefined,
    worksFor: places("experience", true).map((name) => ({ "@type": "Organization", name })),
    alumniOf: places("education").map((name) => ({ "@type": "EducationalOrganization", name })),
    knowsAbout: titles("skills"), knowsLanguage: titles("languages"),
  };
  return Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined && !(Array.isArray(value) && !value.length)));
}

const serif = /Lora|Playfair|Serif|Amiri|Georgia|Times/i;
const family = (name: string) => `"${name.replace(/["\\]/g, "")}", ${serif.test(name) ? "Georgia, serif" : "system-ui, sans-serif"}`;
const color = (value: string, fallback: string) => /^#[\da-f]{3,8}$/i.test(value) ? value : fallback;

function style(theme: Theme) {
  return `:root{--primary:${color(theme.primary, "#1f2937")};--line:${color(theme.secondary, "#d1d5db")};--accent:${color(theme.accent, "#4b5563")};--text:${color(theme.text, "#1f2937")};--paper:${color(theme.background, "#ffffff")};--heading:${family(theme.heading)};--body:${family(theme.body)}}
*{box-sizing:border-box}
html{background:var(--paper);color:var(--text);font:16px/1.55 var(--body);-webkit-text-size-adjust:100%}
body{margin:0}
main{max-width:46rem;margin:0 auto;padding:3rem 1.5rem 4rem}
header{display:flex;gap:1.5rem;align-items:center;flex-wrap:wrap;margin-bottom:2rem}
header img{width:7.5rem;height:7.5rem;border-radius:50%;object-fit:cover}
h1,h2,h3{font-family:var(--heading);color:var(--primary);line-height:1.2;margin:0}
h1{font-size:clamp(2rem,6vw,2.75rem);overflow-wrap:anywhere}
.headline{color:var(--accent);font-size:1.2rem;margin:.25rem 0 .5rem}
.contact{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:.25rem 1.25rem}
h2{font-size:1.35rem;border-bottom:1px solid var(--line);padding-bottom:.35rem;margin:2.25rem 0 1rem}
h3{font-size:1.05rem;font-family:var(--body)}
.entry{margin:0 0 1.25rem}
.entry-head{display:flex;justify-content:space-between;align-items:baseline;gap:.25rem 1rem;flex-wrap:wrap}
.dates{margin:0;font-size:.95rem;white-space:nowrap}
p{margin:.35rem 0}
ul,ol{margin:.35rem 0;padding-inline-start:1.25rem}
li{margin:.15rem 0}
.short,.links{display:flex;flex-wrap:wrap;gap:.35rem 1.5rem;padding:0;list-style:none}
.tags{font-size:.95rem;color:var(--accent)}
a{color:var(--primary);text-underline-offset:.15em;overflow-wrap:anywhere}
a:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:2px}
@media print{@page{margin:16mm}html{background:#fff;font-size:11pt}main{max-width:none;padding:0}a{color:inherit;text-decoration:none}h2,h3{break-after:avoid}.entry{break-inside:avoid}}`;
}

/** The whole page, ready to save as `index.html`. */
export function cvWebPage(cv: Cv, theme: Theme, { fonts = "", photo }: WebPageParts = {}) {
  const { person } = cv, arabic = cv.language === "ar", name = person.name.trim(), description = webDescription(cv);
  const title = [name, person.headline.trim()].filter(Boolean).join(" – ") || (arabic ? "سيرة ذاتية" : "CV");
  // A "<" inside the data would end its script element early.
  const json = JSON.stringify(webPerson(cv)).replace(/</g, "\\u003c");
  const picture = photo && /^data:image\/(jpeg|png|webp);base64,[a-z\d+/=]+$/i.test(photo) ? `<img src="${photo}" alt="${escape(arabic ? `صورة ${name}` : `Photo of ${name || "the person this CV is about"}`)}">` : "";
  // Addresses and phone numbers read left to right even on an Arabic page. Digits have no direction of their own,
  // so without this some browsers put a phone number's "+" at the wrong end.
  const reach = contacts(person).map(({ text, link }) => `<li><bdi${link && linkAddress(link) ? ' dir="ltr"' : ""}>${anchor(link, escape(text))}</bdi></li>`).join("");
  return `<!doctype html>
<html lang="${arabic ? "ar" : "en"}" dir="${arabic ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'">
<title>${escape(title)}</title>
${description ? `<meta name="description" content="${escape(description)}">\n` : ""}${name ? `<meta name="author" content="${escape(name)}">\n` : ""}<meta name="generator" content="FrameLab">
<meta property="og:type" content="profile">
<meta property="og:title" content="${escape(title)}">
${description ? `<meta property="og:description" content="${escape(description)}">` : ""}
<script type="application/ld+json">${json}</script>
<style>${fonts}${style(theme)}</style>
</head>
<body>
<main>
<header>${picture}<div><h1>${escape(name || title)}</h1>${person.headline.trim() ? `<p class="headline">${escape(person.headline)}</p>` : ""}${reach ? `<ul class="contact">${reach}</ul>` : ""}</div></header>
${shownSections(cv).map((item, index) => section(item, index, cv.language)).join("\n")}
</main>
</body>
</html>
`;
}
