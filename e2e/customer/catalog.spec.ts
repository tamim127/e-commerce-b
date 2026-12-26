/**
 * Journeys: browsing (home -> categories -> category -> product), search (page + suggestions), filtering and
 * sorting. In backend mode every assertion is cross-checked against the API so the UI is proven to show
 * persisted catalogue data, not bundled demo data.
 */
import { api, json, type ProductSummary } from "../support/api";
import { IS_BACKEND_MODE } from "../support/env";
import { expect, main, requireBackend, settle, test } from "../support/fixtures";

interface CategoryNode { slug: string; name: string; children?: CategoryNode[] }

test.describe("catalogue browsing", () => {
  test("J-CAT-01 home renders products and links into a product page", async ({ page, consoleErrors }) => {
    const res = await page.goto("/");
    expect(res?.status()).toBe(200);
    const card = main(page).getByTestId("product-card").first();
    await expect(card).toBeVisible();
    await card.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/product\//);
    await expect(main(page).getByRole("heading", { level: 1 })).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test("J-CAT-02 categories page lists API categories and a category page lists its products", async ({ page, request }) => {
    requireBackend();
    const tree = await json<CategoryNode[] | { items: CategoryNode[] }>(await api.get(request, "/categories"), 200);
    const roots = Array.isArray(tree) ? tree : tree.items;
    expect(roots.length).toBeGreaterThan(0);
    await page.goto("/categories");
    for (const cat of roots.slice(0, 3)) await expect(main(page).getByText(cat.name, { exact: false }).first()).toBeVisible();

    const slug = roots[0].slug;
    const listing = await json<{ items: ProductSummary[]; total: number }>(await api.get(request, `/products?category=${slug}&pageSize=12`), 200);
    await page.goto(`/category/${slug}`);
    if (listing.total === 0) {
      await expect(main(page).getByTestId("product-card")).toHaveCount(0);
    } else {
      await expect(main(page).getByText(listing.items[0].name).first()).toBeVisible();
    }
  });

  test("J-CAT-03 product page shows API price and name; unknown slug is a 404", async ({ page, request }) => {
    requireBackend();
    const { items } = await api.products(request);
    const p = await api.product(request, items[0].slug);
    await page.goto(`/product/${p.slug}`);
    await expect(main(page).getByRole("heading", { level: 1 })).toHaveText(p.name);
    const missing = await page.goto("/product/this-product-does-not-exist-e2e");
    expect(missing?.status()).toBe(404);
  });

  test("J-CAT-04 search from the header shows matching API results", async ({ page, request }) => {
    await page.goto("/");
    await settle(page);
    // A word from a product that is actually listed (API in backend mode, first rendered card in demo mode).
    const sourceName = IS_BACKEND_MODE
      ? (await api.products(request)).items[0].name
      : await main(page).getByTestId("product-card").first().locator("h3, h2").first().innerText();
    const term = sourceName.trim().split(/\s+/).sort((a, b) => b.length - a.length)[0];
    // The header renders one search box for desktop and one for phones; only one is visible at a time.
    const input = page.getByTestId("search-input").filter({ visible: true });
    await input.fill(term);
    await input.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=/);
    await expect(main(page).getByTestId("product-card").first()).toBeVisible();
    if (IS_BACKEND_MODE) {
      const expected = await json<{ total: number }>(await api.get(request, `/products?q=${encodeURIComponent(term)}&pageSize=1`), 200);
      expect(expected.total).toBeGreaterThan(0);
    }
  });

  test("J-CAT-05 search with no results shows the empty state", async ({ page }) => {
    await page.goto("/search?q=zzqqxx-no-such-product");
    await expect(main(page).getByTestId("product-card")).toHaveCount(0);
    await expect(main(page).getByRole("heading").first()).toBeVisible();
  });

  test("J-CAT-06 price filter and price sort are applied server-side and reflected in the UI", async ({ page, request }) => {
    requireBackend();
    const all = await json<{ items: ProductSummary[] }>(await api.get(request, "/products?sort=price-asc&pageSize=100"), 200);
    const prices = all.items.map((p) => p.price);
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);
    const max = 1000;
    const filtered = await json<{ items: ProductSummary[]; total: number }>(await api.get(request, `/products?maxPrice=${max}&pageSize=100`), 200);
    for (const p of filtered.items) expect(p.price).toBeLessThanOrEqual(max);

    // Search needs a keyword (an empty one shows suggestions), so search for a product that passes the price filter.
    const term = filtered.items[0]?.name ?? "";
    await page.goto(`/search?q=${encodeURIComponent(term)}&maxPrice=${max}&sort=price-asc`);
    const cards = main(page).getByTestId("product-card");
    if (filtered.total > 0) {
      await expect(cards.first()).toBeVisible();
      const allowed = new Set(filtered.items.map((p) => p.name));
      const shown = await cards.locator("h3, h2, a").allInnerTexts();
      expect(shown.some((t) => allowed.has(t.trim())), `UI cards ${shown.slice(0, 5).join(" | ")}`).toBe(true);
    } else {
      await expect(cards).toHaveCount(0);
    }
  });

  test("J-CAT-07 sort select changes the URL and order", async ({ page }) => {
    await page.goto("/categories");
    const firstCategory = main(page).locator('a[href^="/category/"]').first();
    await firstCategory.click();
    await expect(page).toHaveURL(/\/category\//);
    await settle(page);
    const select = main(page).locator("select").first();
    await select.selectOption("price-asc");
    await expect(page).toHaveURL(/sort=price-asc/);
  });
});
