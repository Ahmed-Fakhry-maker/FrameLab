// Shared checks for the UI and UX tests (playwright.config.ts): browser errors, accessibility,
// layout, touch targets, focus, and loading. Each check says what it found when it fails.
import { test as base, expect } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

export { expect };

/** The website's pages. The template and industry pages stand for the others of their kind. */
export const sitePages = {
  landing: "/", start: "/start/", gallery: "/cv-templates/", template: "/cv-templates/classic/",
  industry: "/cv-templates/for/healthcare/", privacy: "/privacy.html", credits: "/credits.html",
} as const;

/** Any browser error fails the test it happens in, unless the test allows it. */
export const test = base.extend<{ errors: { allow: (pattern: RegExp) => void } }>({
  errors: [async ({ page }, use) => {
    const seen: string[] = [], allowed: RegExp[] = [];
    // A feature the site's security rules block fails quietly in the page, so the page reports it.
    await page.addInitScript(() => addEventListener("securitypolicyviolation", (event) =>
      console.error(`Blocked by the security policy: ${event.effectiveDirective} ${event.blockedURI}`)));
    page.on("pageerror", (error) => seen.push(`${error.name}: ${error.message}`));
    page.on("console", (message) => { if (message.type() === "error") seen.push(message.text()); });
    await use({ allow: (pattern) => { allowed.push(pattern); } });
    expect(seen.filter((text) => !allowed.some((pattern) => pattern.test(text))), "browser errors").toEqual([]);
  }, { auto: true }],
});

/** Whether the form and the page take turns, as they do on a phone held upright. */
export const takesTurns = (page: Page) => page.evaluate(() => matchMedia("(max-width: 599px)").matches);

/** Open the CV editor as the website's links do, and wait until the page is drawn. */
export async function openEditor(page: Page, { template = "cv-classic", example = true } = {}) {
  await page.goto(`/editor/?new=cv&template=${template}${example ? "&words=example" : ""}`);
  await editorReady(page);
}
export async function editorReady(page: Page) {
  await expect(page.locator(".cv-form")).toBeAttached({ timeout: 30_000 });
  await expect(page.locator(".cv-sheet canvas").first()).toBeAttached({ timeout: 30_000 });
}

/** Keep a picture of the screen with the test's results. */
export async function shoot(page: Page, info: TestInfo, name: string, fullPage = false) {
  await info.attach(`${name}.png`, { body: await page.screenshot({ fullPage, animations: "disabled", caret: "hide" }), contentType: "image/png" });
}

/** The WCAG 2.2 rules at levels A and AA that axe can check, and its best practices. */
const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
export async function accessible(page: Page, info: TestInfo, name: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(RULES).analyze();
  if (violations.length) await info.attach(`axe-${name}.json`, { body: JSON.stringify(violations, null, 2), contentType: "application/json" });
  expect(violations.map(({ id, impact, help, nodes }) =>
    `${impact} ${id}: ${help} (${nodes.length}: ${nodes.slice(0, 3).map(({ target }) => target.join(" ")).join(", ")})`), `accessibility of ${name}`).toEqual([]);
}

/** Nothing reaches past the sides of the screen, so the page never scrolls sideways or cuts words off. */
export async function fitsWidth(page: Page, name: string, soft = false) {
  const found = await page.evaluate(() => {
    const root = document.documentElement, width = root.clientWidth;
    const outside = [...document.querySelectorAll<HTMLElement>("body *")].filter((element) => {
      if (element.closest("[hidden], [inert], [aria-hidden='true']") || getComputedStyle(element).visibility === "hidden") return false;
      const box = element.getBoundingClientRect();
      if (box.width < 2 || box.height < 2 || (box.left >= -1 && box.right <= width + 1)) return false;
      // Something around it that scrolls or clips keeps it in, and is checked itself.
      for (let around = element.parentElement; around && around !== document.body; around = around.parentElement)
        if (getComputedStyle(around).overflowX !== "visible") return false;
      return true;
    });
    const named = (element: HTMLElement) => `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ""}${[...element.classList].map((name) => `.${name}`).join("")}`;
    return { width, scrolls: root.scrollWidth, outside: outside.slice(0, 5).map((element) => {
      const box = element.getBoundingClientRect();
      return `${named(element)} at ${Math.round(box.left)} to ${Math.round(box.right)}`;
    }) };
  });
  const check = soft ? expect.soft : expect;
  check(found.scrolls, `${name} is ${found.scrolls} px wide on a ${found.width} px screen`).toBeLessThanOrEqual(found.width);
  check(found.outside, `${name}: things past the sides of a ${found.width} px screen`).toEqual([]);
}

/**
 * Every control is at least `least` px each way, or has room around it, as WCAG 2.5.8 asks:
 * a circle `least` px across, centred on it, touches no other control and no other small control's circle.
 * Links inside a sentence follow the size of the text, so they do not count.
 */
export async function targetSizes(page: Page, name: string, least = 24) {
  const small = await page.evaluate((least) => {
    const controls = [...document.querySelectorAll<HTMLElement>("a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=checkbox], [role=radio], [role=switch], [role=menuitem], [role=option], [role=separator][tabindex]")]
      .filter((element) => {
        if (element.closest("[hidden], [inert], [aria-hidden='true']")) return false;
        const box = element.getBoundingClientRect(), style = getComputedStyle(element);
        // A control can be hidden on purpose, such as a file input behind its button, or the skip link until it has focus.
        return box.width > 1 && box.height > 1 && style.visibility !== "hidden" && style.opacity !== "0" && box.bottom + scrollY > 0 && box.right + scrollX > 0;
      });
    const inSentence = (element: HTMLElement) => element.tagName === "A" && getComputedStyle(element).display === "inline"
      && [...element.parentElement!.childNodes].some((node) => node !== element && node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== "");
    // A box ticked through its label is as big as the label.
    const area = (element: HTMLElement) => ((element.matches("input[type=checkbox], input[type=radio]") && (element as HTMLInputElement).labels?.[0]) || element).getBoundingClientRect();
    const boxes = controls.map((element) => ({ element, box: area(element) }));
    const undersized = (box: DOMRect) => box.width < least - 0.5 || box.height < least - 0.5;
    const centre = (box: DOMRect) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    const reach = (point: { x: number; y: number }, box: DOMRect) => Math.hypot(Math.max(box.left - point.x, 0, point.x - box.right), Math.max(box.top - point.y, 0, point.y - box.bottom));
    return boxes.filter(({ element, box }) => undersized(box) && !inSentence(element)).filter(({ element, box }) => {
      const here = centre(box);
      return boxes.some((other) => other.element !== element && !other.element.contains(element) && !element.contains(other.element)
        && (undersized(other.box) ? Math.hypot(here.x - centre(other.box).x, here.y - centre(other.box).y) < least : reach(here, other.box) < least / 2));
    }).map(({ element, box }) => `${(element.getAttribute("aria-label") || element.textContent || element.tagName).trim().replace(/\s+/g, " ").slice(0, 40)} (${Math.round(box.width)} × ${Math.round(box.height)})`);
  }, least);
  expect(small, `controls under ${least} px with no room around them on ${name}`).toEqual([]);
}

/**
 * Press Tab `count` times. Every stop shows a focus mark (WCAG 2.4.7)
 * and is not hidden under something else, such as a sticky header (2.4.11).
 */
export async function tabThrough(page: Page, name: string, count: number) {
  const problems: string[] = [], stops = new Set<string>();
  for (let index = 0; index < count; index++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      if (!element || element === document.body) return null;
      const style = getComputedStyle(element), box = element.getBoundingClientRect();
      let marked = (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== "none";
      // Some controls show focus by changing colour instead, such as the line beside the CV form.
      // Compare how it looks with and without focus.
      if (!marked) {
        const look = () => [element, ...[...element.children].slice(0, 3)].flatMap((part) => [getComputedStyle(part), getComputedStyle(part, "::before"), getComputedStyle(part, "::after")])
          .map(({ backgroundColor, borderColor, color, boxShadow, outlineStyle, textDecorationLine }) => [backgroundColor, borderColor, color, boxShadow, outlineStyle, textDecorationLine].join(" ")).join("|");
        const focused = look();
        element.blur();
        const plain = look();
        element.focus({ preventScroll: true });
        marked = focused !== plain;
      }
      const shows = (hit: Element | null) => !!hit && (hit === element || element.contains(hit) || (hit.tagName === "LABEL" && hit.contains(element)));
      const shown = [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.15], [0.5, 0.85]].some(([x, y]) => shows(document.elementFromPoint(box.left + box.width * x, box.top + box.height * y)));
      return { name: (element.getAttribute("aria-label") || element.textContent || element.getAttribute("name") || element.tagName).trim().replace(/\s+/g, " ").slice(0, 40), marked, shown, key: element.outerHTML.slice(0, 160) };
    });
    if (!stop) continue;
    stops.add(stop.key);
    if (!stop.marked) problems.push(`${stop.name}: no focus mark`);
    if (!stop.shown) problems.push(`${stop.name}: hidden under something else`);
  }
  expect([...new Set(problems)], `keyboard focus on ${name}`).toEqual([]);
  return stops.size;
}

type Loading = { shift: number; paint: number };
/** Count layout shifts and time the largest paint from the start of loading. Call it before going to the page. */
export async function watchLoading(page: Page) {
  await page.addInitScript(() => {
    const seen = { shift: 0, paint: 0 };
    (globalThis as unknown as { loading: Loading }).loading = seen;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!entry.hadRecentInput) seen.shift += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((list) => { seen.paint = list.getEntries().at(-1)!.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
  });
}
export const loading = (page: Page) => page.evaluate(() => (globalThis as unknown as { loading: Loading }).loading);

/** Visible text smaller than `least` px, and fields under 16 px, which make phones zoom in when they are touched. */
export const smallText = (page: Page, least = 12) => page.evaluate((least) => {
  const tiny = new Set<string>(), zooms = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || !node.textContent!.trim() || parent.closest("[hidden], [aria-hidden='true'], script, style, .visually-hidden, .skip")) continue;
    const box = parent.getBoundingClientRect(), size = parseFloat(getComputedStyle(parent).fontSize);
    if (box.width < 2 || box.height < 2 || getComputedStyle(parent).visibility === "hidden") continue;
    // Text at size 0 is hidden on purpose, as a name for screen readers beside a picture.
    if (size > 0 && size < least) tiny.add(`${node.textContent!.trim().slice(0, 30)} (${size}px)`);
  }
  for (const field of document.querySelectorAll<HTMLElement>("input:not([type=checkbox], [type=radio], [type=file], [type=range], [type=color], [type=hidden]), select, textarea, [contenteditable='true']")) {
    const box = field.getBoundingClientRect();
    if (box.width > 1 && box.height > 1 && parseFloat(getComputedStyle(field).fontSize) < 16)
      zooms.add(`${field.getAttribute("aria-label") || (field as HTMLInputElement).labels?.[0]?.textContent?.trim().slice(0, 30) || field.tagName} (${getComputedStyle(field).fontSize})`);
  }
  return { tiny: [...tiny].slice(0, 8), zooms: [...zooms].slice(0, 8) };
}, least);
