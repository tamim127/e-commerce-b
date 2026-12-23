/**
 * Accessibility: axe-core WCAG 2.1 A/AA on every customer page (guest pages, dynamic category/product pages,
 * checkout with a cart, signed-in account pages). Critical and serious violations fail the test; moderate and
 * minor ones are attached to the report.
 */
import { api, pickSimpleProduct } from "../support/api";
import { IS_BACKEND_MODE } from "../support/env";
import { axeScan, expect, settle, test } from "../support/fixtures";
import { ACCOUNT_PAGES, STATIC_PAGES, dynamicPages, signInFresh } from "../support/pages";
import { addCurrentProductToCart } from "../support/ui";

async function assertAccessible(page: import("@playwright/test").Page, path: string) {
  await settle(page);
  const violations = await axeScan(page);
  test.info().annotations.push({ type: `axe ${path}`, description: JSON.stringify(violations) });
  const blocking = violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(blocking, `${path}: ${JSON.stringify(blocking, null, 1)}`).toEqual([]);
}

test.describe("accessibility (axe) @a11y", () => {
  for (const path of STATIC_PAGES) {
    test(`A11Y ${path}`, async ({ page }) => {
      await page.goto(path);
      await assertAccessible(page, path);
    });
  }

  test("A11Y category and product pages", async ({ page, request }) => {
    const { category, product } = await dynamicPages(page, request);
    await page.goto(category);
    await assertAccessible(page, category);
    await page.goto(product);
    await assertAccessible(page, product);
  });

  test("A11Y checkout with a cart and cart with items", async ({ page, request }) => {
    if (IS_BACKEND_MODE) {
      const p = await pickSimpleProduct(request);
      await page.goto(`/product/${p.slug}`);
    } else {
      const { product } = await dynamicPages(page, request);
      await page.goto(product);
    }
    await addCurrentProductToCart(page);
    await page.goto("/cart");
    await assertAccessible(page, "/cart (items)");
    await page.goto("/checkout");
    await assertAccessible(page, "/checkout");
    // Submitting empty shows errors; error state must also be accessible.
    await page.getByTestId("place-order").click();
    await assertAccessible(page, "/checkout (errors)");
  });

  test("A11Y signed-in account pages", async ({ page }) => {
    test.skip(!IS_BACKEND_MODE, "needs the real backend for a session");
    await signInFresh(page, "a11y");
    expect((await api.me(page.request)).status()).toBe(200);
    for (const path of ACCOUNT_PAGES) {
      await page.goto(path);
      await assertAccessible(page, path);
    }
  });
});
