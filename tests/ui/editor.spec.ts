// The CV editor as people use it: the form beside the page, the steps, the fields, the zoom,
// themes, Arabic, and dialogs, on a computer, a tablet, and a phone.
import { accessible, editorReady, expect, fitsWidth, openEditor, shoot, smallText, tabThrough, takesTurns, targetSizes, test } from "./kit.ts";

test.describe("CV editor", () => {
  test("opens an example CV with the form and the page laid out for the screen", async ({ page }, info) => {
    await openEditor(page);
    const form = page.locator(".cv-form"), pages = page.getByRole("region", { name: "CV pages" });
    await expect(form).toBeVisible();
    await expect(page.getByRole("heading", { name: "CV editor" })).toBeAttached();
    await expect(page.locator(".flat-status [role=status]")).toHaveText("1 page");
    if (await takesTurns(page)) {
      await expect(pages).toBeHidden();
      await expect(page.getByRole("button", { name: "See the page" })).toBeVisible();
    } else {
      await expect(pages).toBeVisible();
      const [formBox, pagesBox] = [(await form.boundingBox())!, (await pages.boundingBox())!];
      expect(formBox.x + formBox.width, "the form ends before the page starts").toBeLessThanOrEqual(pagesBox.x + 1);
      expect(formBox.width, "room for the form").toBeGreaterThanOrEqual(280);
      expect(pagesBox.width, "room for the page").toBeGreaterThanOrEqual(240);
    }
    await fitsWidth(page, "the editor");
    await shoot(page, info, "editor");
  });

  test("moves between the four steps like tabs, by mouse and keyboard", async ({ page }) => {
    await openEditor(page);
    const tabs = page.getByRole("tablist", { name: "Steps" }).getByRole("tab"), panel = page.getByRole("tabpanel");
    await expect(tabs).toHaveText(["Content", "Design", "Letters", "Finish"]);
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
    // Only the chosen step is in the Tab order; arrows move between steps.
    await expect(tabs.nth(0)).toHaveAttribute("tabindex", "0");
    await expect(tabs.nth(1)).toHaveAttribute("tabindex", "-1");
    await tabs.nth(0).focus();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(panel).toHaveAttribute("aria-labelledby", "cv-tab-design");
    await page.keyboard.press("End");
    await expect(tabs.nth(3)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowLeft");
    await expect(tabs.nth(0), "the first step has nothing before it").toHaveAttribute("aria-selected", "true");
    await page.getByRole("button", { name: "Next: Design" }).click();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".cv-steps"), "Next shows the new step from its top").toBeInViewport();
  });

  test("asks for contact details with the right keyboards and autofill", async ({ page }) => {
    await openEditor(page, { example: false });
    const field = (label: string) => page.locator(".cv-form").getByLabel(label, { exact: true });
    await expect(field("Full name")).toHaveAttribute("autocomplete", "name");
    await expect(field("Email")).toHaveAttribute("type", "email");
    await expect(field("Email")).toHaveAttribute("autocomplete", "email");
    await expect(field("Phone")).toHaveAttribute("type", "tel");
    await expect(field("Phone")).toHaveAttribute("autocomplete", "tel");
    await expect(field("City and country")).toHaveAttribute("autocomplete", "address-level2");
    await page.getByRole("button", { name: "Add a link" }).click();
    const address = page.locator(".cv-link input").first();
    await expect(address).toBeFocused();
    await expect(address).toHaveAttribute("inputmode", "url");
    await expect(address).toHaveAttribute("autocapitalize", "none");
    await expect(address).toHaveAttribute("spellcheck", "false");
  });

  test("explains a mistake next to the field, in words a screen reader reads with it", async ({ page }) => {
    await openEditor(page, { example: false });
    await page.getByRole("button", { name: "Add a link" }).click();
    const address = page.locator(".cv-link input").first();
    await address.pressSequentially("sam");
    await expect(address).toHaveAttribute("aria-invalid", "true");
    const message = page.locator(".cv-link .field-error");
    await expect(message).toBeVisible();
    const words = (await message.innerText()).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    await expect(address).toHaveAccessibleName(new RegExp(words));
    // A year needs four digits. The message shows once the field is left, and is read with the field.
    await page.locator(".cv-row-title", { hasText: /^Experience/ }).click();
    await page.getByRole("button", { name: "Add a job" }).click();
    const year = page.getByRole("textbox", { name: "Start year" });
    await year.fill("21");
    await year.blur();
    await expect(year).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator(".cv-date .field-error")).toHaveText("Use four digits, such as 2021.");
    await expect(year).toHaveAccessibleDescription("Use four digits, such as 2021.");
  });

  test("undo and redo follow each change", async ({ page }) => {
    await openEditor(page);
    const undo = page.getByRole("button", { name: "Undo (Ctrl Z)" }), redo = page.getByRole("button", { name: "Redo (Ctrl Shift Z)" });
    const name = page.locator(".cv-form").getByLabel("Full name", { exact: true });
    const before = await name.inputValue();
    await name.fill("Ada Lovelace");
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(name).toHaveValue(before);
    await expect(redo).toBeEnabled();
    await redo.click();
    await expect(name).toHaveValue("Ada Lovelace");
  });

  test("changes the page size with the zoom controls, and says when it can go no further", async ({ page }) => {
    await openEditor(page);
    if (await takesTurns(page)) await page.getByRole("button", { name: "See the page" }).click();
    const size = page.getByRole("combobox", { name: "Page size" }), larger = page.getByRole("button", { name: "Larger" }), smaller = page.getByRole("button", { name: "Smaller" });
    const view = page.getByRole("region", { name: "CV pages" });
    await expect(size).toBeVisible();
    await expect(size).toHaveValue("fit");
    await size.selectOption("200");
    await expect(larger).toHaveAttribute("aria-disabled", "true");
    await expect(view).toHaveClass(/zoomed/);
    expect(await view.evaluate((box) => box.scrollWidth > box.clientWidth), "a zoomed page is wider than its view").toBe(true);
    await smaller.click();
    await expect(size).toHaveValue("175");
    await expect(larger).toHaveAttribute("aria-disabled", "false");
    await size.selectOption("50");
    await expect(smaller).toHaveAttribute("aria-disabled", "true");
    await size.selectOption("fit");
    await expect(view).not.toHaveClass(/zoomed/);
  });

  test("switches between the light and dark themes and stays readable", async ({ page }, info) => {
    test.skip(info.project.name === "tablet", "The phone and the computer cover the themes.");
    await page.emulateMedia({ colorScheme: "light" });
    await openEditor(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const toggle = page.getByRole("button", { name: "Switch to dark theme" });
    if (await toggle.isVisible()) await toggle.click();
    else { await page.getByRole("button", { name: "Project menu" }).click(); await page.locator("#project-menu").getByRole("button", { name: "Switch to dark theme" }).click(); }
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(400);
    await accessible(page, info, "the editor (dark)");
    await shoot(page, info, "editor-dark");
    await page.reload();
    await editorReady(page);
    await expect(page.locator("html"), "the chosen theme is remembered").toHaveAttribute("data-theme", "dark");
  });

  test("turns the form right to left in Arabic, and back", async ({ page }, info) => {
    await openEditor(page);
    await page.getByRole("button", { name: "العربية" }).click();
    const form = page.locator(".cv-form");
    await expect(form).toHaveAttribute("dir", "rtl");
    await expect(form).toHaveAttribute("lang", "ar");
    const tabs = page.getByRole("tablist").getByRole("tab");
    await expect(tabs.first()).not.toHaveText("Content");
    // From right to left, the next step is to the left.
    await tabs.first().focus();
    await page.keyboard.press("ArrowLeft");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await tabs.first().click();
    await fitsWidth(page, "the Arabic form");
    await accessible(page, info, "the editor in Arabic");
    await shoot(page, info, "editor-arabic");
    await page.getByRole("button", { name: "English" }).click();
    await expect(form).toHaveAttribute("dir", "ltr");
    await expect(tabs.first()).toHaveText("Content");
  });

  test("on a phone, the form and the page take turns with one button", async ({ page }, info) => {
    await openEditor(page);
    test.skip(!(await takesTurns(page)), "Wider screens show both at once.");
    const toggle = page.locator(".cv-switch"), form = page.locator(".cv-form"), pages = page.getByRole("region", { name: "CV pages" });
    await expect(toggle).toHaveAccessibleName("See the page");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(pages).toBeVisible();
    await expect(form).toBeHidden();
    await expect(toggle).toHaveAccessibleName("Back to the form");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await fitsWidth(page, "the page view");
    await accessible(page, info, "the page view on a phone");
    await shoot(page, info, "editor-phone-page");
    await toggle.click();
    await expect(form).toBeVisible();
  });

  for (const [item, title] of [["My CVs", "My CVs"], ["Import a CV", "Import a CV"]] as const) {
    test(`${item}: focus moves into the dialog, stays there, and comes back`, async ({ page }) => {
      await openEditor(page);
      const menu = page.getByRole("button", { name: "Project menu" });
      await menu.focus();
      await page.keyboard.press("Enter");
      await expect(menu).toHaveAttribute("aria-expanded", "true");
      await page.locator("#project-menu").getByRole("button", { name: item }).click();
      const dialog = page.getByRole("dialog", { name: title });
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAttribute("aria-modal", "true");
      const inside = () => dialog.evaluate((box) => box.contains(document.activeElement));
      await expect.poll(inside, "focus moves into the dialog").toBe(true);
      for (let press = 0; press < 15; press++) {
        await page.keyboard.press("Tab");
        expect(await inside(), "Tab stays in the dialog").toBe(true);
      }
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(menu, "focus comes back to where it was").toBeFocused();
    });
  }

  test("shows a focus mark on every stop, with nothing covering it", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "Keyboards are checked on the computer.");
    await openEditor(page);
    await page.locator("body").click({ position: { x: 1, y: 1 } });
    const stops = await tabThrough(page, "the editor", 45);
    expect(stops).toBeGreaterThan(20);
  });

  test("has controls big enough for a finger", async ({ page, hasTouch }) => {
    test.skip(!hasTouch, "Only touch screens need room for a finger.");
    await openEditor(page);
    await targetSizes(page, "the editor");
    if (await takesTurns(page)) {
      await page.getByRole("button", { name: "See the page" }).click();
      await targetSizes(page, "the page view");
    }
  });

  test("keeps text readable, and fields big enough that phones do not zoom in on them", async ({ page, isMobile }) => {
    await openEditor(page);
    // Like other design tools, the editor labels its fields at 11 px and counts at 10 px. Smaller fails.
    const { tiny, zooms } = await smallText(page, 10);
    expect(tiny, "text under 10 px").toEqual([]);
    if (isMobile) expect(zooms, "fields under 16 px").toEqual([]);
  });

  test("passes the accessibility checks in each step", async ({ page }, info) => {
    await openEditor(page);
    await accessible(page, info, "the Content step");
    await page.locator(".cv-row-title", { hasText: /^Experience/ }).click();
    await accessible(page, info, "an open section");
    for (const step of ["Design", "Letters", "Finish"]) {
      await page.getByRole("tab", { name: step }).click();
      await page.waitForTimeout(300);
      await accessible(page, info, `the ${step} step`);
      await shoot(page, info, `editor-${step.toLowerCase()}`);
    }
  });

  test("respects a wish for less motion", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "Motion settings are the same on every screen.");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openEditor(page);
    const moving = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("body *")].filter((element) => {
      const style = getComputedStyle(element);
      const longest = (value: string) => Math.max(...value.split(",").map((part) => parseFloat(part) * (part.trim().endsWith("ms") ? 0.001 : 1)));
      return (style.animationName !== "none" && longest(style.animationDuration) > 0.01) || longest(style.transitionDuration) > 0.01;
    }).slice(0, 5).map((element) => element.className.toString().slice(0, 60)));
    expect(moving, "things that still move").toEqual([]);
  });
});
