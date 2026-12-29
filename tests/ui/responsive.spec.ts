// The website and the editor at the widths people use, from a small phone to a wide monitor.
// One browser window is resized, as when a window is dragged wider or a tablet is turned.
import { editorReady, expect, fitsWidth, openEditor, shoot, sitePages, test } from "./kit.ts";

const widths = [320, 360, 390, 600, 768, 1024, 1280, 1920];

test.describe("screen sizes", () => {
  test.skip(({ isMobile }) => isMobile, "One window is resized to every width.");

  test("every website page fits every width", async ({ page }, info) => {
    for (const [name, path] of Object.entries(sitePages)) {
      await page.goto(path);
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await fitsWidth(page, `${name} at ${width} px`, true);
      }
    }
    await page.goto(sitePages.landing);
    for (const width of [320, 768, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await shoot(page, info, `landing-${width}`);
    }
  });

  test("lines of text stay short enough to read on a wide screen", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    for (const [name, path] of Object.entries(sitePages)) {
      await page.goto(path);
      // Under 100 characters a line: past that, the eye loses its way back to the start of the next line.
      // Typographers advise 45 to 90, and WCAG 1.4.8 (level AAA) 80. The site's text runs up to 95.
      // The letters on each line are counted where they are drawn, so the font's width does not matter.
      const long = await page.locator("main :is(p, li, dd)").evaluateAll((blocks) => blocks.flatMap((block) => {
        if (block.querySelector("p, li, dd") || !block.checkVisibility()) return [];
        const size = parseFloat(getComputedStyle(block).fontSize), lines: { middle: number; count: number }[] = [];
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT), range = document.createRange();
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (let index = 0; index < node.textContent!.length; index++) {
            range.setStart(node, index);
            range.setEnd(node, index + 1);
            const box = range.getClientRects()[0];
            if (!box?.width) continue;
            const middle = (box.top + box.bottom) / 2, line = lines.find((line) => Math.abs(line.middle - middle) < size / 2);
            if (line) line.count++;
            else lines.push({ middle, count: 1 });
          }
        }
        const most = Math.max(0, ...lines.map((line) => line.count));
        return most >= 100 ? [`${block.textContent!.trim().slice(0, 40)}… ${most} characters`] : [];
      }));
      expect.soft(long, `long lines on ${name}`).toEqual([]);
    }
  });

  test("the editor shares the screen between the form and the page from 600 px, and takes turns below", async ({ page }, info) => {
    await openEditor(page);
    for (const width of [320, 390, 599, 600, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(150);
      await fitsWidth(page, `the editor at ${width} px`, true);
      const shown = await page.evaluate(() => ["cv-form", "cv-sheets"].map((name) => {
        const box = document.querySelector(`.${name}`)!.getBoundingClientRect();
        return box.width > 0 && box.height > 0 ? Math.round(box.width) : 0;
      }));
      if (width < 600) {
        expect.soft(shown[1], `at ${width} px the page waits for its button`).toBe(0);
        expect.soft(shown[0], `at ${width} px the form takes the width`).toBeGreaterThan(width - 40);
      } else {
        expect.soft(shown[0], `at ${width} px the form has room`).toBeGreaterThanOrEqual(280);
        expect.soft(shown[1], `at ${width} px the page has room`).toBeGreaterThanOrEqual(240);
      }
      if (width === 320 || width === 600 || width === 1920) await shoot(page, info, `editor-${width}`);
    }
    // Opened at a size, not only resized to it.
    await page.setViewportSize({ width: 600, height: 800 });
    await page.reload();
    await editorReady(page);
    await fitsWidth(page, "the editor opened at 600 px");
  });
});
