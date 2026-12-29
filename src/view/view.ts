// The page a shared link opens: the CV, read-only and drawn as in the editor, to read, download, or keep.
// It stays light: none of the design editor's code is loaded here.
import "@fontsource-variable/dm-sans";
import "../site/site.css";
import "./view.css";
import { contacts, entryDates, entryTitle, lineText, sectionTitle, shownSections, writeCv } from "../cv.ts";
import type { Body, Cv } from "../cv.ts";
import { a4, letter } from "../cvDesigns.ts";
import { fileName } from "../cvExport.ts";
import { EDITOR } from "../cvStart.ts";
import { later, setPageLanguage, t } from "../i18n.ts";
import { linkAddress } from "../paper.ts";
import { cvPages } from "../print.ts";
import { withSurface } from "../render.ts";
import type { Page } from "../schema.ts";
import { ShareError, unpackCv } from "../share.ts";

const find = <T extends HTMLElement>(name: string) => document.querySelector<T>(`[data-view="${name}"]`)!;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", inside?: HTMLElement) => {
  const element = document.createElement(tag);
  element.textContent = text;
  inside?.append(element);
  return element;
};

/** The CV as real headings, lists, and links, for screen readers and for copying words. */
function writeText(cv: Cv, into: HTMLElement) {
  const { person, language } = cv, said = (body: Body | undefined, inside: HTMLElement) => {
    const lines = (body?.lines ?? []).map(lineText).filter((line) => line.trim());
    if (!lines.length) return;
    if (body?.list) { const list = make(body.list === "number" ? "ol" : "ul", "", inside); for (const line of lines) make("li", line, list); }
    else for (const line of lines) make("p", line, inside);
  };
  make("h1", person.name || t("A shared CV"), into);
  if (person.headline) make("p", person.headline, into);
  const reach = make("ul", "", into);
  for (const { text, link } of contacts(person)) {
    // The same rule as the PDF's links, which only gives web, email, and phone addresses.
    const item = make("li", "", reach), address = link && linkAddress(link);
    if (address) { const anchor = make("a", text, item); anchor.href = address; anchor.rel = "noopener noreferrer nofollow"; }
    else item.textContent = text;
  }
  for (const section of shownSections(cv)) {
    const part = make("section", "", into);
    make("h2", sectionTitle(section, language), part);
    said(section.text, part);
    for (const entry of section.entries ?? []) {
      make("h3", [entryTitle(entry, language), entry.level].filter(Boolean).join(", "), part);
      const dates = entryDates(entry, language);
      if (dates) make("p", dates, part);
      if (entry.tags?.length) make("p", entry.tags.join(" · "), part);
      const opened = (entry.links ?? []).flatMap(({ address, label }) => { const href = linkAddress(address); return href ? [{ href, text: label || address }] : []; });
      if (opened.length) {
        const list = make("ul", "", part);
        for (const { href, text } of opened) { const anchor = make("a", text, make("li", "", list)); anchor.href = href; anchor.rel = "noopener noreferrer nofollow"; }
      }
      said(entry.text, part);
    }
  }
}

function problem(message: string) {
  find("wait").hidden = true;
  document.querySelector<HTMLElement>(".view-problem")!.hidden = false;
  find("problem-title").textContent = t("This CV could not be opened");
  find("problem").textContent = t(message);
  find("problem-make").textContent = t("Make your own CV");
  document.title = `${t("This CV could not be opened")} · FrameLab`;
}

async function open() {
  let shared;
  try { shared = await unpackCv(location.hash); }
  catch (error) { problem(error instanceof ShareError ? error.message : later("This link is broken or incomplete. Ask the person who sent it for it again.")); return; }
  const { cv, paper } = shared, arabic = cv.language === "ar";
  if (arabic) { setPageLanguage("ar"); document.documentElement.lang = "ar"; document.documentElement.dir = "rtl"; }
  document.title = `${cv.person.name || t("A shared CV")} · FrameLab`;
  for (const [name, words] of [["make", later("Create my CV")], ["pdf", later("Download PDF")], ["keep", later("Save a copy to My CVs")],
    ["about", later("This CV was shared with a link. The CV is inside the link itself, so FrameLab's server never received it.")]] as const)
    find(name).textContent = t(words);
  const page: Page = { id: "shared", name: cv.person.name || "Shared CV", type: "cv", ...(paper === "letter" ? letter : a4), json: writeCv(cv) };
  const text = find("text");
  text.lang = arabic ? "ar" : "en";
  writeText(cv, text);

  const status = find("status"), say = (words: string) => { status.textContent = words; };
  find<HTMLButtonElement>("pdf").addEventListener("click", async (event) => {
    // Marked busy rather than disabled, so keyboard focus stays on the button.
    const button = event.currentTarget as HTMLButtonElement;
    if (button.getAttribute("aria-busy") === "true") return;
    button.setAttribute("aria-busy", "true"); say(t("Making your file…"));
    try {
      const { cvFile } = await import("../cvFiles.ts"), { blob, name } = await cvFile(page, "cv", undefined, "pdf");
      const link = make("a"), address = URL.createObjectURL(blob);
      link.href = address; link.download = name; link.click();
      setTimeout(() => URL.revokeObjectURL(address), 60_000);
      say(t("Saved as {0}", name));
    } catch { say(t("The file could not be made. Please try again.")); }
    button.setAttribute("aria-busy", "false");
  });
  // The editor reads the same link part again, from its own # that no server receives.
  find("keep").addEventListener("click", () => { location.href = `${EDITOR}?new=shared${location.hash}`; });

  const pages = find("pages");
  try {
    for (const [index, sheet] of (await cvPages(page)).entries()) {
      const picture = await withSurface(sheet, (surface) => surface.toCanvasElement(Math.min(3, Math.max(2, devicePixelRatio))));
      picture.className = "view-page";
      picture.dataset.page = String(index + 1);
      picture.style.aspectRatio = `${page.width} / ${page.height}`;
      pages.append(picture);
    }
  } catch { say(t("The page could not be drawn. The words are still below, and the PDF can still be downloaded.")); text.classList.add("shown"); }
  find("wait").hidden = true;
  document.querySelector<HTMLElement>(".view-bar")!.hidden = false;
  document.body.dataset.ready = fileName(cv, "cv");
}
void open();
// Opening another link in the same tab only changes the #.
window.addEventListener("hashchange", () => location.reload());
