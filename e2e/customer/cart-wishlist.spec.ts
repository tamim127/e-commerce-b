/**
 * Journeys: add to cart (product page), update quantity, remove, server-side persistence of the guest cart,
 * merge on login, wishlist add/remove persisted for a signed-in customer.
 */
import { api, json, newCustomer, pickSimpleProduct, type Cart } from "../support/api";
import { IS_BACKEND_MODE } from "../support/env";
import { expect, main, requireBackend, settle, test } from "../support/fixtures";
import { addCurrentProductToCart } from "../support/ui";

test.describe("cart", () => {
  test("J-CART-01 add to cart from the product page, change quantity, remove", async ({ page, request, consoleErrors }) => {
    let slug: string;
    let name: string;
    if (IS_BACKEND_MODE) {
      const p = await pickSimpleProduct(request);
      slug = p.slug;
      name = p.name;
      await page.goto(`/product/${slug}`);
    } else {
      await page.goto("/");
      await main(page).getByTestId("product-card").first().getByRole("link").first().click();
      await expect(page).toHaveURL(/\/product\//);
      slug = page.url().split("/product/")[1];
      name = (await main(page).getByRole("heading", { level: 1 }).innerText()).trim();
    }
    await addCurrentProductToCart(page);

    await page.goto("/cart");
    const line = main(page).getByRole("group", { name: `${name} এর পরিমাণ` });
    await expect(line).toBeVisible();
    await line.getByRole("button", { name: "পরিমাণ বাড়ান" }).click();
    await expect(line).toContainText("২");

    if (IS_BACKEND_MODE) {
      await expect.poll(async () => (await api.cart(page.request)).lines.find((l) => l.product.slug === slug)?.quantity).toBe(2);
      // Guest cart is server-side: reload keeps it.
      await page.reload();
      await expect(main(page).getByRole("group", { name: `${name} এর পরিমাণ` })).toContainText("২");
    }

    await main(page).getByRole("button", { name: `${name} কার্ট থেকে সরান` }).click();
    await expect(main(page).getByRole("group", { name: `${name} এর পরিমাণ` })).toHaveCount(0);
    if (IS_BACKEND_MODE) await expect.poll(async () => (await api.cart(page.request)).itemCount).toBe(0);
    expect(consoleErrors).toEqual([]);
  });

  test("J-CART-02 cart totals are computed by the server (subtotal = sum of lines)", async ({ page }) => {
    requireBackend();
    const p = await pickSimpleProduct(page.request);
    const cart = await api.addToCart(page.request, p.id, 3);
    const sum = cart.lines.reduce((s, l) => s + l.lineTotal, 0);
    expect(cart.subtotal).toBeCloseTo(sum, 2);
    for (const l of cart.lines) expect(l.lineTotal).toBeCloseTo(l.unitPrice * l.quantity, 2);
    expect(Number.isInteger(Math.round(cart.subtotal * 100))).toBe(true);
  });

  test("J-CART-03 guest cart is merged into the customer cart on login", async ({ page, request }) => {
    requireBackend();
    const c = newCustomer("merge");
    await api.register(request, c);
    const p = await pickSimpleProduct(page.request);
    await api.addToCart(page.request, p.id, 1);
    await api.login(page.request, c.email, c.password);
    const cart = await api.cart(page.request);
    expect(cart.lines.some((l) => l.product.id === p.id)).toBe(true);
  });

  test("J-CART-04 quantity above stock is rejected with OUT_OF_STOCK or capped", async ({ page }) => {
    requireBackend();
    const p = await pickSimpleProduct(page.request);
    const res = await api.post(page.request, "/cart/items", { productId: p.id, quantity: 100000 });
    if (res.status() < 300) {
      const cart = (await res.json()) as Cart;
      const line = cart.lines.find((l) => l.product.id === p.id)!;
      expect(line.quantity).toBeLessThan(100000);
    } else {
      expect([400, 409]).toContain(res.status());
    }
  });
});

test.describe("wishlist", () => {
  test("J-WISH-01 signed-in customer adds and removes a wishlist item; persisted server-side", async ({ page, request }) => {
    requireBackend();
    const c = newCustomer("wish");
    await api.register(request, c);
    await api.login(page.request, c.email, c.password);
    const p = await pickSimpleProduct(page.request);
    await page.goto(`/product/${p.slug}`);
    await settle(page);
    await main(page).getByRole("button", { name: "উইশলিস্টে যোগ করুন" }).first().click();
    await expect.poll(async () => JSON.stringify(await json(await api.get(page.request, "/me/wishlist"), 200))).toContain(p.id);

    await page.goto("/wishlist");
    // Wait for /auth/me to settle first: a removal made before the browser knows the session is lost (FS-004).
    await settle(page);
    await expect(main(page).getByText(p.name).first()).toBeVisible();
    await main(page).getByRole("button", { name: `${p.name} উইশলিস্ট থেকে সরান` }).first().click();
    await expect.poll(async () => JSON.stringify(await json(await api.get(page.request, "/me/wishlist"), 200))).not.toContain(p.id);
  });

  test("J-WISH-02 wishlist API requires a session", async ({ request }) => {
    requireBackend();
    expect((await api.get(request, "/me/wishlist")).status()).toBe(401);
  });
});
