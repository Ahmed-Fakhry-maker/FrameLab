// Ways around the CV page with a mouse, a finger, and a keyboard: the line between the form and the page,
// dragging and pinching a zoomed page, and swiping between the form and the page on a phone.
import type { Page } from "@playwright/test";
import { editorReady, expect, openEditor, takesTurns, test } from "./kit.ts";

/** Fingers on the screen, through Chrome's own touch input, so the page gets real touch and pointer events. */
async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  // Each move comes a 60th of a second after the last, as from a real finger, however long a busy page takes
  // to answer. Otherwise a swipe on a slow computer could take longer than the editor allows for one.
  let time = 0;
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number }[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(({ x, y }, id) => ({ x, y, id })), timestamp: time });
  /** Move fingers from one place to another in small steps. */
  return async (from: { x: number; y: number }[], to: { x: number; y: number }[], steps = 8) => {
    time = Date.now() / 1000;
    await touch("touchStart", from);
    for (let step = 1; step <= steps; step++) {
      time += 1 / 60;
      await touch("touchMove", from.map(({ x, y }, index) => ({ x: x + (to[index].x - x) * step / steps, y: y + (to[index].y - y) * step / steps })));
    }
    time += 1 / 60;
    await touch("touchEnd", []);
  };
}
const formWidth = async (page: Page) => (await page.locator(".cv-form").boundingBox())!.width;

test.describe("line between the form and the page", () => {
  test("moves with a mouse drag, the arrow keys, Home and End, and goes back with a double click", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "A mouse is checked on the computer.");
    await openEditor(page);
    const line = page.getByRole("separator", { name: "Form width" });
    await expect(line).toBeVisible();
    await expect(line).toHaveCSS("cursor", "col-resize");
    const start = await formWidth(page), box = (await line.boundingBox())!;
    expect(box.width, "the line is wide enough to catch").toBeGreaterThanOrEqual(8);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    expect(Math.abs(await formWidth(page) - (start + 120)), "the form follows the mouse").toBeLessThanOrEqual(3);
    await expect(line).toBeFocused();
    const share = Number(await line.getAttribute("aria-valuenow"));
    expect(share, "a screen reader hears how much of the screen the form takes").toBeGreaterThan(0);
    // Remembered after the page is opened again.
    const dragged = await formWidth(page);
    await page.reload();
    await editorReady(page);
    expect(Math.abs(await formWidth(page) - dragged), "the width is remembered").toBeLessThanOrEqual(2);
    await line.focus();
    await page.keyboard.press("ArrowLeft");
    expect(Math.abs(await formWidth(page) - (dragged - 24)), "the left arrow takes 24 px").toBeLessThanOrEqual(2);
    await expect.poll(async () => Number(await line.getAttribute("aria-valuenow"))).toBeLessThan(share);
    await page.keyboard.press("Home");
    expect(Math.round(await formWidth(page)), "Home makes the form as narrow as it goes").toBe(280);
    await page.keyboard.press("End");
    const pages = (await page.getByRole("region", { name: "CV pages" }).boundingBox())!;
    expect(Math.round(pages.width), "End leaves the page its least room").toBeGreaterThanOrEqual(239);
    await line.dblclick();
    expect(Math.abs(await formWidth(page) - start), "a double click puts it back").toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => localStorage.getItem("framelab-cv-form-width")), "and forgets the width").toBeNull();
  });

  test("follows a finger on a tablet", async ({ page, hasTouch }) => {
    await openEditor(page);
    test.skip(!hasTouch || await takesTurns(page), "Tablets and phones held sideways show the line under a finger.");
    const line = page.getByRole("separator", { name: "Form width" }), box = (await line.boundingBox())!, start = await formWidth(page);
    const swipe = await fingers(page);
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await swipe([at], [{ x: at.x + 90, y: at.y }]);
    expect(Math.abs(await formWidth(page) - (start + 90)), "the form follows the finger").toBeLessThanOrEqual(4);
  });
});

test.describe("zoomed page", () => {
  test("drags in any direction with a mouse, and a click that hardly moves still picks a field", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "A mouse is checked on the computer.");
    await openEditor(page);
    const view = page.getByRole("region", { name: "CV pages" });
    await page.getByRole("combobox", { name: "Page size" }).selectOption("200");
    await expect(view).toHaveClass(/zoomed/);
    await expect(view).toHaveCSS("cursor", "grab");
    await view.evaluate((box) => box.scrollTo(0, 0));
    // A click on words that hardly moves goes to their field. Words show a box when the pointer is over them.
    const sheet = (await page.locator(".cv-sheet").first().boundingBox())!, frame = (await view.boundingBox())!;
    let over: { x: number; y: number } | null = null;
    for (const y of [0.04, 0.06, 0.08, 0.1, 0.12]) for (const x of [0.3, 0.5, 0.2, 0.4]) {
      if (over) break;
      const point = { x: sheet.x + sheet.width * x, y: sheet.y + sheet.height * y };
      if (point.y < frame.y + 10 || point.y > frame.y + frame.height - 10 || point.x < frame.x + 10 || point.x > frame.x + frame.width - 10) continue;
      await page.mouse.move(point.x, point.y);
      if (await page.locator(".cv-sheet.over > i").count()) over = point;
    }
    expect(over, "words on the page show a box under the pointer").not.toBeNull();
    await page.mouse.down();
    await page.mouse.move(over!.x + 2, over!.y + 1);
    await page.mouse.up();
    await expect.poll(() => page.evaluate(() => !!(document.activeElement as HTMLElement | null)?.dataset.field), "the click went to a field").toBe(true);
    await expect(view, "picking a field keeps the page's size").toHaveClass(/zoomed/);
    const middle = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 };
    const scrolled = () => view.evaluate((box) => ({ left: box.scrollLeft, top: box.scrollTop }));
    const before = await scrolled();
    await page.mouse.move(middle.x, middle.y);
    await page.mouse.down();
    await page.mouse.move(middle.x - 150, middle.y - 120, { steps: 10 });
    await expect(view, "the page shows it is being dragged").toHaveClass(/panning/);
    await page.mouse.up();
    const after = await scrolled();
    expect(after.left - before.left, "dragged sideways").toBeGreaterThan(120);
    expect(after.top - before.top, "dragged down the page").toBeGreaterThan(90);
    await expect(view).not.toHaveClass(/panning/);
  });

  test("zooms one step with Ctrl and the mouse wheel", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "A mouse is checked on the computer.");
    await openEditor(page);
    const view = page.getByRole("region", { name: "CV pages" }), size = page.getByRole("combobox", { name: "Page size" });
    const frame = (await view.boundingBox())!;
    await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -100);
    await page.keyboard.up("Control");
    await expect(size).not.toHaveValue("fit");
    const zoomed = Number(await size.inputValue());
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 100);
    await page.keyboard.up("Control");
    await expect.poll(async () => Number(await size.inputValue()) || 0).toBeLessThan(zoomed);
  });

  test("grows and shrinks between two fingers on a touch screen", async ({ page, hasTouch }) => {
    test.skip(!hasTouch, "Pinching needs a touch screen.");
    await openEditor(page);
    if (await takesTurns(page)) await page.getByRole("button", { name: "See the page" }).click();
    const view = page.getByRole("region", { name: "CV pages" }), frame = (await view.boundingBox())!;
    const middle = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 3 };
    const width = () => page.locator(".cv-sheet").first().evaluate((sheet) => sheet.getBoundingClientRect().width);
    const before = await width();
    const pinch = await fingers(page);
    await pinch([{ x: middle.x - 30, y: middle.y }, { x: middle.x + 30, y: middle.y }], [{ x: middle.x - 120, y: middle.y }, { x: middle.x + 120, y: middle.y }], 10);
    await expect.poll(width, "two fingers apart make the page bigger").toBeGreaterThan(before * 1.3);
    await expect(view).toHaveClass(/zoomed/);
    // Only the page grows, not the whole screen.
    expect(await page.evaluate(() => visualViewport?.scale ?? 1)).toBe(1);
    // At once, as people do, while the page is still being drawn again at its new size.
    await pinch([{ x: middle.x - 120, y: middle.y }, { x: middle.x + 120, y: middle.y }], [{ x: middle.x - 10, y: middle.y }, { x: middle.x + 10, y: middle.y }], 10);
    await expect(view, "pinched smaller than the screen, it fits again").not.toHaveClass(/zoomed/);
  });
});

test.describe("phone held upright", () => {
  test("a swipe left shows the page, and a swipe right brings back the form", async ({ page, hasTouch }) => {
    test.skip(!hasTouch, "Swiping needs a touch screen.");
    await openEditor(page);
    test.skip(!(await takesTurns(page)), "Wider screens show both at once.");
    const editor = page.locator(".cv-editor"), swipe = await fingers(page);
    // Start on the step names, where a finger has nothing else to do.
    const steps = (await page.locator(".cv-steps").boundingBox())!, y = steps.y + steps.height / 2;
    await swipe([{ x: steps.x + steps.width * 0.85, y }], [{ x: steps.x + steps.width * 0.15, y }]);
    await expect(editor).toHaveClass(/show-page/);
    await expect(page.getByRole("region", { name: "CV pages" })).toBeVisible();
    const view = (await page.getByRole("region", { name: "CV pages" }).boundingBox())!, middle = view.y + view.height / 2;
    await swipe([{ x: view.x + view.width * 0.15, y: middle }], [{ x: view.x + view.width * 0.85, y: middle }]);
    await expect(editor).not.toHaveClass(/show-page/);
    await expect(page.locator(".cv-form")).toBeVisible();
    await expect(page, "a swipe to the right does not leave the editor").toHaveURL(/\/editor\//);
  });

  test("a swipe that starts in a field leaves the field alone", async ({ page, hasTouch }) => {
    test.skip(!hasTouch, "Swiping needs a touch screen.");
    await openEditor(page);
    test.skip(!(await takesTurns(page)), "Wider screens show both at once.");
    const field = (await page.locator(".cv-form").getByLabel("Full name", { exact: true }).boundingBox())!, y = field.y + field.height / 2;
    const swipe = await fingers(page);
    await swipe([{ x: field.x + field.width * 0.9, y }], [{ x: field.x + field.width * 0.1, y }]);
    await expect(page.locator(".cv-editor")).not.toHaveClass(/show-page/);
  });
});
