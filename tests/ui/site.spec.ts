// The website around the editor, as visitors see it on a computer, a tablet, and a phone.
import { accessible, expect, fitsWidth, loading, shoot, sitePages, smallText, tabThrough, targetSizes, test, watchLoading } from "./kit.ts";

for (const [name, path] of Object.entries(sitePages)) {
  /** Pages made from src/site/pages.ts, as opposed to the plain privacy and credits pages. */
  const made = !path.endsWith(".html");

  test.describe(`${name} page`, () => {
    test("is built to be read: one main heading, a title, a description, and landmarks", async ({ page }, info) => {
      test.skip(info.project.name !== "desktop", "The structure is the same on every screen.");
      await page.goto(path);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page).toHaveTitle(/FrameLab/);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /\S{3,}( \S+){5,}/);
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.locator("header")).toHaveCount(1);
      // Heading levels go down one at a time, so the outline makes sense to a screen reader.
      const levels = await page.locator("h1, h2, h3, h4, h5, h6").evaluateAll((headings) => headings.map((heading) => Number(heading.tagName[1])));
      expect(levels[0]).toBe(1);
      expect(levels.filter((level, index) => index && level - levels[index - 1] > 1), `heading levels ${levels.join(" ")}`).toEqual([]);
    });

    test("fits the screen, with nothing reaching past its sides", async ({ page }, info) => {
      await page.goto(path);
      await fitsWidth(page, name);
      await shoot(page, info, name, true);
    });

    test("passes the accessibility checks in the light theme", async ({ page }, info) => {
      await page.emulateMedia({ colorScheme: "light" });
      await page.goto(path);
      await accessible(page, info, name);
    });

    test("passes the accessibility checks in the dark theme", async ({ page }, info) => {
      test.skip(info.project.name === "tablet", "The phone and the computer cover the dark theme.");
      await page.emulateMedia({ colorScheme: "dark" });
      await page.goto(path);
      if (made) await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await accessible(page, info, `${name} (dark)`);
      await shoot(page, info, `${name}-dark`);
    });

    test("has controls big enough for a finger", async ({ page, hasTouch }) => {
      test.skip(!hasTouch, "Only touch screens need room for a finger.");
      await page.goto(path);
      await targetSizes(page, name);
    });

    test("keeps text readable, and fields big enough that phones do not zoom in on them", async ({ page }) => {
      await page.goto(path);
      const { tiny, zooms } = await smallText(page);
      expect(tiny, "text under 12 px").toEqual([]);
      expect(zooms, "fields under 16 px").toEqual([]);
    });

    test("loads every picture, each with a text alternative", async ({ page }, info) => {
      test.skip(info.project.name !== "desktop", "The pictures are the same on every screen.");
      await page.goto(path);
      // Scroll down the page so that pictures that load late come in.
      await page.evaluate(async () => {
        for (let top = 0; top < document.documentElement.scrollHeight; top += innerHeight / 2) {
          scrollTo(0, top);
          await new Promise((done) => setTimeout(done, 60));
        }
      });
      await page.waitForLoadState("networkidle");
      const pictures = await page.locator("img").evaluateAll((images) => (images as HTMLImageElement[]).filter((image) => !image.closest("[hidden]"))
        .map((image) => ({ src: image.getAttribute("src"), alt: image.getAttribute("alt"), loaded: image.complete && image.naturalWidth > 0 })));
      expect(pictures.filter(({ alt }) => alt === null).map(({ src }) => src), "pictures with no alt text").toEqual([]);
      expect(pictures.filter(({ loaded }) => !loaded).map(({ src }) => src), "pictures that did not load").toEqual([]);
    });

    test("loads without things jumping around", async ({ page }, info) => {
      test.skip(info.project.name === "tablet", "The phone and the computer cover loading.");
      await watchLoading(page);
      await page.goto(path);
      await page.waitForTimeout(1000);
      const { shift, paint } = await loading(page);
      info.annotations.push({ type: "loading", description: `${name}: layout shift ${shift.toFixed(3)}, largest paint ${Math.round(paint)} ms` });
      expect(shift, "layout shift; under 0.1 is good").toBeLessThan(0.1);
      expect(paint, "largest paint in ms, from a server on this computer").toBeLessThan(2500);
    });

    test("still fits when the text is spaced out for easier reading", async ({ page }, info) => {
      test.skip(info.project.name === "tablet", "The phone and the computer cover text spacing.");
      await page.goto(path);
      // The spacing WCAG 1.4.12 asks pages to allow.
      await page.addStyleTag({ content: "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important } p { margin-bottom: 2em !important }" });
      await fitsWidth(page, `${name} with wider text spacing`);
      const cut = await page.locator("a, button, h1, h2, h3, label, summary, dt, dd").evaluateAll((elements) => elements.filter((element) => {
        const style = getComputedStyle(element), box = element.getBoundingClientRect();
        return box.width > 1 && style.overflow !== "visible" && (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1);
      }).map((element) => element.textContent!.trim().slice(0, 40)));
      expect(cut, "words cut off").toEqual([]);
    });

    test("works with a keyboard: a skip link first, then a visible mark on every stop", async ({ page }, info) => {
      test.skip(info.project.name !== "desktop", "Keyboards are checked on the computer.");
      await page.goto(path);
      if (made) {
        await page.keyboard.press("Tab");
        const skip = page.getByRole("link", { name: "Skip to content" });
        await expect(skip).toBeFocused();
        await expect(skip).toBeInViewport();
        await page.keyboard.press("Enter");
        await page.keyboard.press("Tab");
        expect(await page.evaluate(() => !!document.activeElement?.closest("main")), "after the skip link, Tab goes into the content").toBe(true);
        await page.goto(path);
      }
      const stops = await tabThrough(page, name, 30);
      expect(stops, "different places Tab reached").toBeGreaterThan(made ? 5 : 1);
    });
  });
}

test.describe("landing page", () => {
  test("shows the same CV in another template, by mouse or keyboard", async ({ page }) => {
    await page.goto(sitePages.landing);
    const looks = page.getByRole("group", { name: "See the same CV in another template" }), picture = page.locator("#same");
    await expect(looks).toBeVisible();
    await looks.getByRole("button", { name: "Executive" }).click();
    await expect(looks.getByRole("button", { name: "Executive" })).toHaveAttribute("aria-pressed", "true");
    await expect(looks.getByRole("button", { name: "Classic" })).toHaveAttribute("aria-pressed", "false");
    await expect(picture).toHaveAttribute("src", /cv-executive\.webp$/);
    await expect(picture).toHaveAttribute("alt", "The same CV in the Executive template");
    await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
    await looks.getByRole("button", { name: "Data analyst" }).focus();
    await page.keyboard.press("Space");
    await expect(picture).toHaveAttribute("src", /cv-data\.webp$/);
    await expect(looks.getByRole("button", { name: "Data analyst" })).toHaveAttribute("aria-pressed", "true");
  });

  test("opens and closes each question with the keyboard", async ({ page }) => {
    await page.goto(sitePages.landing);
    const question = page.locator("details").first();
    await question.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(question).toHaveAttribute("open", "");
    await expect(question.locator("p")).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(question).not.toHaveAttribute("open", "");
  });

  test("has its main button on the first screen, leading to the start page", async ({ page }) => {
    await page.goto(sitePages.landing);
    const create = page.locator(".hero").getByRole("link", { name: "Create my CV" });
    await expect(create).toBeInViewport();
    await create.click();
    await expect(page).toHaveURL(/\/start\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Start your CV");
  });
});

test.describe("start page", () => {
  test("suggests templates for the job, explains the paper for the country, and keeps the answers in the address", async ({ page }) => {
    await page.goto(sitePages.start);
    const shown = page.locator("#suggestions .card:not([hidden])"), ids = () => shown.evaluateAll((cards) => cards.map((card) => (card as HTMLElement).dataset.id));
    await expect(shown).toHaveCount(3);
    const before = await ids();
    await page.getByLabel("Kind of job").selectOption("Healthcare");
    await expect.poll(ids).not.toEqual(before);
    await expect(shown.first()).toHaveAttribute("data-industry", "Healthcare");
    await page.getByLabel("Country").selectOption({ label: "United States" });
    await expect(page.locator("#advice")).toHaveText(/US Letter/);
    await expect(page.locator("#advice")).toHaveAttribute("role", "status");
    // A template opens filled in, as its picture shows, unless the person asks for an empty form.
    await expect(page.getByLabel("An example to change")).toBeChecked();
    await page.getByLabel("An empty form").check();
    await expect(shown.first().locator(".use")).toHaveText("Use this template");
    await expect(shown.first().locator("a")).not.toHaveAttribute("href", /words=example/);
    await page.getByLabel("An example to change").check();
    await expect(shown.first().locator(".use")).toHaveText("Start from this example");
    await expect(shown.first().locator("a")).toHaveAttribute("href", /words=example/);
    await expect(shown.first().locator("a")).toHaveAttribute("href", /paper=letter/);
    await expect(page).toHaveURL(/industry=Healthcare/);
    // Coming back to the address shows the same answers.
    await page.reload();
    await expect(page.getByLabel("Kind of job")).toHaveValue("Healthcare");
    await expect(page.getByLabel("An example to change")).toBeChecked();
  });
});

test.describe("template gallery", () => {
  test("filters by job, career stage and ATS, says how many match, and recovers when none do", async ({ page }) => {
    await page.goto(sitePages.gallery);
    const shown = page.locator("#gallery .card:not([hidden])"), count = page.locator("#count");
    const total = await shown.count();
    await expect(count).toHaveText(`${total} templates`);
    await expect(count).toHaveAttribute("role", "status");
    await page.getByLabel("ATS-friendly only").check();
    const ats = await shown.count();
    expect(ats).toBeGreaterThan(0);
    expect(ats).toBeLessThan(total);
    await expect(count).toHaveText(ats === 1 ? "1 template" : `${ats} templates`);
    await page.getByLabel("ATS-friendly only").uncheck();
    // A job and a career stage that no template has together.
    const [industry, level] = await page.evaluate(() => {
      const pairs = new Set([...document.querySelectorAll<HTMLElement>("#gallery .card")].map(({ dataset }) => `${dataset.industry}|${dataset.level}`));
      const values = (name: string) => [...document.querySelectorAll<HTMLOptionElement>(`#filters select[name="${name}"] option`)].map(({ value }) => value).filter(Boolean);
      for (const industry of values("industry")) for (const level of values("level")) if (!pairs.has(`${industry}|${level}`)) return [industry, level];
      return ["", ""];
    });
    expect(industry, "a job and a career stage with no template").not.toBe("");
    await page.getByLabel("Kind of job").selectOption(industry);
    await page.getByLabel("Career stage").selectOption(level);
    await expect(shown).toHaveCount(0);
    await expect(count).toHaveText("0 templates");
    await expect(page.locator("#none")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(shown).toHaveCount(total);
    await expect(page.getByLabel("Kind of job")).toBeFocused();
    await expect(page).toHaveURL(/\/cv-templates\/$/);
  });

  test("leads from a card to its template page, and from there into the editor", async ({ page }) => {
    await page.goto(sitePages.gallery);
    await page.locator("#gallery .card a").first().click();
    await expect(page).toHaveURL(/\/cv-templates\/[a-z0-9-]+\/$/);
    await expect(page.getByRole("navigation", { name: "Where you are" })).toBeVisible();
    // The template opens as it is shown, filled in, with an empty form a click away.
    await expect(page.getByRole("link", { name: "Use this template" })).toHaveAttribute("href", /\/editor\/\?new=cv&template=.*words=example/);
    await expect(page.getByRole("link", { name: "Start with an empty form" })).not.toHaveAttribute("href", /words=example/);
  });
});

test.describe("every page made from the website's template", () => {
  test("has the same header, with the current page marked", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "The header is the same on every screen.");
    for (const path of [sitePages.landing, sitePages.gallery, sitePages.template, sitePages.industry]) {
      await page.goto(path);
      const main = page.getByRole("navigation", { name: "Main" });
      await expect(main.getByRole("link", { name: "Templates" })).toBeVisible();
      await expect(main.getByRole("link", { name: "Create my CV" })).toBeVisible();
      if (path === sitePages.gallery) await expect(main.getByRole("link", { name: "Templates" })).toHaveAttribute("aria-current", "page");
      else await expect(main.getByRole("link", { name: "Templates" })).not.toHaveAttribute("aria-current", "page");
    }
  });
});

test("an unknown address gets a page that says so, with ways back", async ({ page, errors }) => {
  errors.allow(/404/);
  const response = await page.goto("/no-such-page/");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page does not exist");
  await expect(page.getByRole("link", { name: "Go to the home page" })).toBeVisible();
  await expect(page.getByRole("link", { name: "open the editor" })).toBeVisible();
});
