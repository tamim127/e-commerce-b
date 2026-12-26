/**
 * Store-wide sale (FLASH_SALE campaign, 30% off every active product). The campaign is created with the owner's own tool,
 * backend/scripts/create-sale-campaign.mjs (--apply, against the API's database), which then revalidates the storefront.
 * Checks: home hero + sale strip (real numbers, countdown, CTA), header links stay clickable, product card badge,
 * product page, /sale listing, cart and checkout totals equal the API's discounted price, axe on the pages with the
 * banner, and that nothing sale-related remains once the campaign is gone.
 *
 * The campaign is store-wide: run this file with ONE worker (`--workers=1`), so the projects do not create and remove
 * the same campaign at the same time. Needs the backend (E2E_MODE=production) and E2E_DATABASE_URL when reusing servers.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import type { Page } from "@playwright/test";
import { api, json, pickSimpleProduct } from "../support/api";
import { BACKEND, BASE_URL, DATABASE_URL, REVALIDATE_SECRET } from "../support/env";
import { axeScan, expect, main, requireBackend, settle, test } from "../support/fixtures";
import { withDb } from "../support/outbox";
import { addCurrentProductToCart } from "../support/ui";
import { formatPrice } from "../../src/lib/format";

const NAME = "E2E নিউ ইয়ার মেগা সেল";
const SCRIPT = path.join(BACKEND, "scripts", "create-sale-campaign.mjs");

interface ActiveCampaigns {
  flashSale: null | { id: string; name: string; endsAt: string; products: Array<{ id: string; slug: string; price: number; listPrice: number }> };
}

async function revalidate(): Promise<number> {
  const res = await fetch(`${BASE_URL}/api/revalidate`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-revalidate-secret": REVALIDATE_SECRET },
    body: JSON.stringify({ tags: ["campaigns", "products", "catalog"] }),
  });
  return res.status;
}

async function removeCampaign() {
  await withDb((db) => db.query("DELETE FROM campaigns WHERE name = $1", [NAME]));
  expect(await revalidate(), "storefront revalidation (set E2E_REVALIDATE_SECRET when reusing servers)").toBe(200);
}

function createCampaign() {
  const ends = new Date(Date.now() + 3 * 86400_000 + 5 * 3600_000).toISOString().replace(/\.\d{3}Z$/, "Z");
  const res = spawnSync(process.execPath, [SCRIPT, "--name", NAME, "--percent", "30", "--starts", "now", "--ends", ends, "--apply"], {
    cwd: BACKEND,
    encoding: "utf8",
    env: {
      ...process.env,
      DATABASE_URL,
      STOREFRONT_REVALIDATE_URL: `${BASE_URL}/api/revalidate`,
      STOREFRONT_REVALIDATE_SECRET: REVALIDATE_SECRET,
      // The suite's API runs with NODE_ENV=test (no read cache). Against an API with its 30 s cache use 35.
      SALE_REVALIDATE_DELAY_S: process.env.E2E_SALE_REVALIDATE_DELAY_S ?? "0",
    },
  });
  expect(res.status, `${res.stdout}\n${res.stderr}`).toBe(0);
  expect(res.stdout).toContain("storefront revalidation: HTTP 200");
  return res.stdout;
}

/** Every visible link/button of the sticky header must receive a click at its own centre (no overlay on top). */
async function expectHeaderClickable(page: Page) {
  const targets = page.locator("header a:visible, header button:visible");
  const count = await targets.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < Math.min(count, 12); i += 1) await targets.nth(i).click({ trial: true, timeout: 5_000 });
  // Trial clicks hover the header; move away so a hover-opened mega menu closes again.
  const vp = page.viewportSize();
  await page.mouse.move(5, (vp?.height ?? 600) - 5);
  await page.keyboard.press("Escape");
}

test.describe("store-wide sale @sale", () => {
  test.describe.configure({ mode: "serial" });
  let sale: NonNullable<ActiveCampaigns["flashSale"]>;

  test.beforeEach(async ({ page }) => {
    // The welcome-offer popup (separate feature, opens after 4 s) is marked as already shown, so it cannot cover the sale UI.
    await page.addInitScript(() => window.localStorage.setItem("kroybela-welcome-offer", String(Date.now())));
  });

  test.beforeAll(async ({ request }) => {
    requireBackend();
    await withDb((db) => db.query("DELETE FROM campaigns WHERE name = $1", [NAME]));
    const out = createCampaign();
    expect(out).toContain("discount: 30%");
    const active = await json<ActiveCampaigns>(await api.get(request, "/campaigns/active"), 200);
    expect(active.flashSale?.name).toBe(NAME);
    sale = active.flashSale!;
    expect(sale.products.length).toBeGreaterThan(0);
    for (const p of sale.products) expect(Math.round(((p.listPrice - p.price) / p.listPrice) * 100), p.slug).toBe(30);
  });

  test.afterAll(async () => {
    if (process.env.E2E_MODE === "demo") return;
    await removeCampaign().catch(() => undefined);
  });

  test("SALE-01 home: hero with real discount, countdown and CTA; slim strip; header stays clickable", async ({ page, consoleErrors }) => {
    await page.goto("/");
    const hero = page.getByTestId("sale-hero");
    await expect(hero).toBeVisible();
    await expect(hero.getByTestId("sale-hero-headline")).toContainText("পণ্যে");
    await expect(hero.getByTestId("sale-hero-headline")).toContainText("৩০%");
    await expect(hero.getByTestId("sale-hero-name")).toHaveText(NAME);
    const timer = hero.getByRole("timer").first();
    await expect(timer).toHaveAttribute("aria-label", /সেল শেষ হতে বাকি: ৩ দিন/);
    await expect(hero.getByTestId("sale-hero-cta")).toHaveAttribute("href", "/sale");

    const strip = page.getByTestId("sale-strip");
    await expect(strip).toBeVisible();
    await expect(strip).toContainText("৩০% ছাড়");
    await settle(page);
    await expectHeaderClickable(page);

    // Dismissed for the session only.
    await strip.getByRole("button", { name: "সেলের ঘোষণা বন্ধ করুন" }).click();
    await expect(strip).toBeHidden();
    await page.reload();
    await settle(page);
    await expect(page.getByTestId("sale-hero")).toBeVisible();
    await expect(page.getByTestId("sale-strip")).toBeHidden();
    await expectHeaderClickable(page);

    await hero.getByTestId("sale-hero-cta").click();
    await expect(page).toHaveURL(/\/sale$/);
    expect(consoleErrors).toEqual([]);
  });

  test("SALE-02 reduced motion: banner shown without animation", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const photo = page.locator(".kb-sale-photo").first();
    await expect(photo).toBeVisible();
    expect(await photo.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });

  test("SALE-03 /sale lists the campaign; card badge and product page show the API's sale price", async ({ page, request }) => {
    const simple = await pickSimpleProduct(request);
    const priced = sale.products.find((p) => p.id === simple.id);
    expect(priced, "the simple product is in the campaign").toBeTruthy();

    await page.goto("/sale");
    await expect(main(page).getByRole("heading", { level: 1, name: NAME })).toBeVisible();
    await expect(page.getByTestId("sale-page-headline")).toContainText("৩০% ছাড়");
    await expect(main(page).getByText(new RegExp(`${toBn(sale.products.length)}\\s*টি পণ্য`)).first()).toBeVisible();
    const card = main(page).getByTestId("product-card").first();
    await expect(card.getByTestId("sale-badge")).toHaveText(/-৩০%/);
    await expect(card.getByTestId("sale-price").locator("s")).toBeVisible();

    await page.goto(`/product/${simple.slug}`);
    const price = main(page).getByTestId("sale-price").first();
    await expect(price).toContainText(formatPrice(priced!.price));
    await expect(price.locator("s")).toContainText(formatPrice(priced!.listPrice));
    await expect(price).toContainText("৩০% ছাড়");
    await expect(main(page).getByRole("timer").first()).toBeVisible();

    // "Bought together" box: this product's struck price is its list price, not its compare-at price.
    const bundle = main(page).getByTestId("bought-together");
    if (await bundle.isVisible()) {
      await expect(bundle.locator("li .line-through").first()).toHaveText(formatPrice(priced!.listPrice));
    }
  });

  test("SALE-04 cart and checkout totals equal the discounted price", async ({ page, request }) => {
    const simple = await pickSimpleProduct(request);
    const priced = sale.products.find((p) => p.id === simple.id)!;
    await page.goto(`/product/${simple.slug}`);
    await addCurrentProductToCart(page);

    const cart = await api.cart(page.request);
    const line = cart.lines.find((l) => l.product.id === simple.id)!;
    expect(line.unitPrice).toBe(priced.price);
    expect(cart.subtotal).toBe(priced.price * line.quantity);

    await page.goto("/cart");
    await expect(main(page)).toContainText(formatPrice(priced.price));
    await expect(main(page).getByText(/সাবটোটাল/).first().locator("xpath=..")).toContainText(formatPrice(cart.subtotal));

    const quote = await json<{ subtotal: number }>(await api.post(page.request, "/checkout/quote", { shippingMethodId: "standard" }), 200);
    expect(quote.subtotal).toBe(cart.subtotal);
    await page.goto("/checkout");
    await settle(page);
    await expect(main(page).locator("dt", { hasText: "সাবটোটাল" }).locator("xpath=..")).toContainText(formatPrice(cart.subtotal));
  });

  test("SALE-05 axe: home and /sale with the banner have no critical/serious violations @a11y", async ({ page }) => {
    for (const path of ["/", "/sale"]) {
      await page.goto(path);
      await settle(page);
      await expect(page.getByTestId(path === "/" ? "sale-hero" : "sale-page-header")).toBeVisible();
      const violations = await axeScan(page);
      test.info().annotations.push({ type: `axe ${path} (sale)`, description: JSON.stringify(violations) });
      const blocking = violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      expect(blocking, `${path}: ${JSON.stringify(blocking, null, 1)}`).toEqual([]);
    }
  });

  test("SALE-06 without a campaign nothing sale-related renders", async ({ page }) => {
    await removeCampaign();
    await page.goto("/");
    await expect(main(page).getByTestId("product-card").first()).toBeVisible();
    await expect(page.getByTestId("sale-hero")).toHaveCount(0);
    await expect(page.getByTestId("sale-strip")).toHaveCount(0);
    await expect(page.getByTestId("sale-badge")).toHaveCount(0);
    await page.goto("/sale");
    await expect(main(page).getByRole("heading", { level: 1, name: "এই মুহূর্তে কোনো সেল চলছে না" })).toBeVisible();
  });
});

function toBn(n: number): string {
  return String(n).replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
}
