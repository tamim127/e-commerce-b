/**
 * Regression checks for defects found by the full-stack suite (engineering/DEFECTS.md). Each test reproduces the
 * original scenario, including the timing that triggered it (no extra waiting where the bug needed none).
 */
import { api, json, newCustomer, pickSimpleProduct } from "../support/api";
import { expect, main, requireBackend, settle, test } from "../support/fixtures";

test.describe("defect regressions", () => {
  test("FS-004 wishlist removal right after page load is kept on the account", async ({ page, request }) => {
    requireBackend();
    const c = newCustomer("fs004");
    await api.register(request, c);
    await api.login(page.request, c.email, c.password);
    const p = await pickSimpleProduct(page.request);
    await page.goto(`/product/${p.slug}`);
    await settle(page);
    await main(page).getByRole("button", { name: "উইশলিস্টে যোগ করুন" }).first().click();
    await expect.poll(async () => JSON.stringify(await json(await api.get(page.request, "/me/wishlist"), 200))).toContain(p.id);

    // Click as soon as the button exists: before /auth/me has resolved is the case that used to lose the removal.
    await page.goto("/wishlist", { waitUntil: "commit" });
    await main(page).getByRole("button", { name: `${p.name} উইশলিস্ট থেকে সরান` }).first().click();
    await expect.poll(async () => JSON.stringify(await json(await api.get(page.request, "/me/wishlist"), 200))).not.toContain(p.id);
    await page.waitForTimeout(2_000); // the sign-in merge must not bring it back
    expect(JSON.stringify(await json(await api.get(page.request, "/me/wishlist"), 200))).not.toContain(p.id);
  });

  test("FS-006 guest account pages have exactly one h1", async ({ page }) => {
    for (const path of ["/account", "/account/orders"]) {
      await page.goto(path);
      await settle(page);
      // Accessibility tree: after the client redirect to /login Next keeps the previous route hidden in the DOM.
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    }
  });

  test("FS-007 mega menu stays closed after clicking a category in the bar", async ({ page, isMobile }) => {
    test.skip(isMobile || (page.viewportSize()?.width ?? 0) < 1024, "desktop category bar only");
    await page.goto("/");
    await settle(page);
    const link = page.locator("header nav[aria-label='প্রধান নেভিগেশন'] a[href^='/category/']").first();
    await link.hover();
    await link.click();
    await page.waitForURL(/\/category\//);
    await settle(page);
    await page.waitForTimeout(1_500); // longer than the hover open delay; the pointer stays on the link
    await expect(page.locator("#mega-panel")).toBeHidden();
  });

  test("FS-008 leaving the product page while add-to-cart is in flight gives exactly one line, quantity 1", async ({ page }) => {
    requireBackend();
    const p = await pickSimpleProduct(page.request);
    await page.goto(`/product/${p.slug}`);
    await settle(page);
    await page.locator('[data-testid="add-to-cart"]:visible, [data-testid="add-to-cart-sticky"]:visible').first().click();
    await page.goto("/cart"); // no wait: this used to abort the add and duplicate or drop the line
    await settle(page);
    const qty = async () => (await api.cart(page.request)).lines.filter((l) => l.product.slug === p.slug).map((l) => l.quantity);
    await expect.poll(qty).toEqual([1]);
    await page.waitForTimeout(2_000); // later start-up syncs must not add it again
    expect(await qty()).toEqual([1]);
    await page.goto("/checkout");
    await expect(page.getByTestId("place-order")).toBeVisible();
  });
});
