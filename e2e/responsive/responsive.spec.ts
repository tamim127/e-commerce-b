/**
 * Responsive checks: no horizontal page overflow and the primary navigation is reachable at common widths.
 * The width sweep runs once (chromium-desktop); the mobile project runs the real-device emulation check.
 */
import { expect, settle, test } from "../support/fixtures";
import { STATIC_PAGES, dynamicPages } from "../support/pages";

const WIDTHS = [320, 375, 414, 768, 1024, 1280, 1440];

async function horizontalOverflow(page: import("@playwright/test").Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test.describe("responsive", () => {
  for (const width of WIDTHS) {
    test(`RESP-01 ${width}px: no horizontal overflow on key pages`, async ({ page, request }, info) => {
      test.skip(info.project.name !== "chromium-desktop", "sweep runs once, on chromium-desktop");
      test.setTimeout(180_000);
      const { category, product } = await dynamicPages(page, request);
      const pages = [...STATIC_PAGES.slice(0, 8), category, product, "/checkout"];
      const failures: string[] = [];
      await page.setViewportSize({ width, height: 900 });
      for (const path of pages) {
        await page.goto(path, { waitUntil: "load" });
        await page.waitForTimeout(400);
        const overflow = await horizontalOverflow(page);
        if (overflow > 1) failures.push(`${width}px ${path}: +${overflow}px`);
      }
      expect(failures).toEqual([]);
    });
  }

  test("RESP-02 mobile emulation: tab bar / menu reachable and no overflow", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile projects only");
    await page.goto("/");
    await settle(page);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
    await expect(page.getByRole("button", { name: "মেনু খুলুন" }).first()).toBeVisible();
    await page.getByRole("button", { name: "মেনু খুলুন" }).first().click();
    await expect(page.getByRole("dialog").first()).toBeVisible();
  });
});
