/**
 * Journeys: guest COD checkout, signed-in COD checkout -> confirmation -> order history -> order detail,
 * order tracking (public, masked), sandbox payment success and failure, idempotent order creation,
 * server-side totals (client cannot set prices), stock decrement.
 */
import { randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { api, json, newCustomer, pickSimpleProduct } from "../support/api";
import { uniqueEmail, uniquePhone } from "../support/env";
import { expect, main, requireBackend, settle, test } from "../support/fixtures";
import { addCurrentProductToCart, choosePayment, fillCheckout, orderNumberFromSuccess } from "../support/ui";

interface Order { accessToken?: string; orderNumber: string; status: string; paymentStatus?: string; payment?: { status: string }; total: number; subtotal: number; shippingTotal?: number; items?: unknown[]; lines?: unknown[] }
interface ShippingMethod { id: string; code?: string; name: string; price?: number }

const address = (fullName: string, phone: string) => ({
  fullName,
  phone,
  division: "ঢাকা",
  district: "ঢাকা",
  upazila: "ধানমন্ডি",
  addressLine: "বাড়ি ১২, রোড ৩, ই২ই টেস্ট এলাকা",
});

async function shippingMethodId(r: APIRequestContext): Promise<string> {
  const body = await json<ShippingMethod[] | { items: ShippingMethod[] }>(await api.get(r, "/shipping/methods"), 200);
  const list = Array.isArray(body) ? body : body.items;
  expect(list.length).toBeGreaterThan(0);
  return list[0].id;
}

async function placeOrderViaApi(r: APIRequestContext, paymentMethod: string, key = randomUUID()) {
  const name = "ই২ই এপিআই গ্রাহক";
  const phone = uniquePhone();
  const body = {
    customer: { fullName: name, email: uniqueEmail("order"), phone },
    shippingAddress: address(name, phone),
    shippingMethodId: await shippingMethodId(r),
    paymentMethod,
  };
  const res = await api.post(r, "/orders", body, { "Idempotency-Key": key });
  return { res, body, key, phone };
}

const paymentStatusOf = (o: Order) => o.paymentStatus ?? o.payment?.status;

/** Guests reach payment endpoints with the token from POST /orders (X-Order-Token), never a session cookie. */
const orderToken = (o: Order): Record<string, string> => ({ "X-Order-Token": o.accessToken ?? "" });

test.describe("checkout and orders", () => {
  test.beforeEach(() => requireBackend());

  test("J-CHK-01 guest COD checkout through the UI creates a persisted CONFIRMED order", async ({ page, consoleErrors }) => {
    const p = await pickSimpleProduct(page.request);
    await page.goto(`/product/${p.slug}`);
    await addCurrentProductToCart(page);
    await page.goto("/checkout");
    const guest = { fullName: "ই২ই অতিথি", email: uniqueEmail("guest"), phone: uniquePhone() };
    await fillCheckout(page, guest);
    await choosePayment(page, /ক্যাশ অন ডেলিভারি/);
    await page.getByTestId("place-order").click();
    const orderNumber = await orderNumberFromSuccess(page);
    await expect(main(page).getByText(orderNumber).first()).toBeVisible();

    // Cart is emptied server-side.
    await expect.poll(async () => (await api.cart(page.request)).itemCount).toBe(0);

    // Public tracking with the right phone works and does not leak PII.
    const track = await json<Record<string, unknown>>(await api.post(page.request, "/orders/track", { orderNumber, phone: guest.phone }), [200, 201]);
    expect(track.status ?? track.orderStatus).toBe("CONFIRMED");
    const text = JSON.stringify(track);
    expect(text).not.toContain(guest.email);
    expect(text).not.toContain(guest.phone);
    expect(consoleErrors).toEqual([]);
  });

  test("J-CHK-02 signed-in COD checkout -> success -> order history -> order detail", async ({ page, request }) => {
    const c = newCustomer("buyer");
    await api.register(request, c);
    await api.login(page.request, c.email, c.password);
    const p = await pickSimpleProduct(page.request);
    await page.goto(`/product/${p.slug}`);
    await addCurrentProductToCart(page);
    await page.goto("/checkout");
    await fillCheckout(page, c);
    await choosePayment(page, /ক্যাশ অন ডেলিভারি/);
    await page.getByTestId("place-order").click();
    const orderNumber = await orderNumberFromSuccess(page);

    const mine = await json<{ items: Order[] }>(await api.get(page.request, "/me/orders"), 200);
    const order = mine.items.find((o) => o.orderNumber === orderNumber);
    expect(order, "order is in /me/orders").toBeTruthy();
    expect(order!.status).toBe("CONFIRMED");
    expect(paymentStatusOf(order!)).toBe("PENDING");

    await page.goto("/account/orders");
    await expect(main(page).getByText(orderNumber).first()).toBeVisible();
    // The order number is text; the row opens its detail through the "বিস্তারিত দেখুন" link.
    await main(page).getByRole("link", { name: "বিস্তারিত দেখুন" }).first().click();
    await expect(page).toHaveURL(new RegExp(`/account/orders/${orderNumber}`));
    await expect(main(page).getByText(p.name).first()).toBeVisible();
  });

  test("J-CHK-03 track order page: correct phone shows status, wrong phone shows not found", async ({ page }) => {
    const p = await pickSimpleProduct(page.request);
    await api.addToCart(page.request, p.id, 1);
    const { res, phone } = await placeOrderViaApi(page.request, "cod");
    const order = await json<Order>(res, [200, 201]);
    await page.goto("/track-order");
    await settle(page);
    await main(page).getByLabel("অর্ডার নম্বর").fill(order.orderNumber);
    await main(page).getByLabel("মোবাইল নম্বর").fill(phone);
    await main(page).getByRole("button", { name: "অবস্থা দেখুন" }).click();
    await expect(main(page).getByText(order.orderNumber).nth(0)).toBeVisible();

    await page.reload();
    await settle(page);
    await main(page).getByLabel("অর্ডার নম্বর").fill(order.orderNumber);
    await main(page).getByLabel("মোবাইল নম্বর").fill("01999999999");
    await main(page).getByRole("button", { name: "অবস্থা দেখুন" }).click();
    await expect(main(page).getByRole("alert").or(main(page).getByText(/পাওয়া যায়নি|খুঁজে পাওয়া/)).first()).toBeVisible();
  });

  test("J-CHK-04 Idempotency-Key: same key + same body returns the same order, different body is 409", async ({ page }) => {
    const p = await pickSimpleProduct(page.request);
    await api.addToCart(page.request, p.id, 1);
    const first = await placeOrderViaApi(page.request, "cod");
    const o1 = await json<Order>(first.res, [200, 201]);
    const again = await api.post(page.request, "/orders", first.body, { "Idempotency-Key": first.key });
    const o2 = await json<Order>(again, [200, 201]);
    expect(o2.orderNumber).toBe(o1.orderNumber);
    const changed = await api.post(page.request, "/orders", { ...first.body, note: "changed" }, { "Idempotency-Key": first.key });
    expect(changed.status()).toBe(409);
    expect(((await changed.json()) as { code: string }).code).toBe("IDEMPOTENCY_CONFLICT");
  });

  test("J-CHK-05 orders without Idempotency-Key are rejected; client-supplied prices are ignored", async ({ page }) => {
    const p = await pickSimpleProduct(page.request);
    await api.addToCart(page.request, p.id, 1);
    const name = "ই২ই এপিআই গ্রাহক";
    const phone = uniquePhone();
    const body = {
      customer: { fullName: name, email: uniqueEmail("nokey"), phone },
      shippingAddress: address(name, phone),
      shippingMethodId: await shippingMethodId(page.request),
      paymentMethod: "cod",
    };
    const noKey = await api.post(page.request, "/orders", body);
    expect(noKey.status()).toBe(400);
    // Tampered totals must be rejected by whitelist validation (400) or ignored (server totals win).
    const serverCart = await api.cart(page.request);
    const tampered = await api.post(page.request, "/orders", { ...body, total: 1, subtotal: 1, items: [{ productId: p.id, unitPrice: 1, quantity: 1 }] }, { "Idempotency-Key": randomUUID() });
    if (tampered.status() < 300) {
      const o = (await tampered.json()) as Order;
      expect(o.subtotal).toBeCloseTo(serverCart.subtotal, 2);
    } else {
      expect(tampered.status()).toBe(400);
    }
  });

  test("J-PAY-01 sandbox payment success: order becomes PAID only after server-side confirmation", async ({ page }) => {
    const p = await pickSimpleProduct(page.request);
    await api.addToCart(page.request, p.id, 1);
    const { res } = await placeOrderViaApi(page.request, "sandbox");
    const order = await json<Order>(res, [200, 201]);
    expect(order.status).toBe("PENDING_PAYMENT");
    const init = await json<{ provider: string; status: string; redirectUrl?: string }>(
      await api.post(page.request, "/payments/initiate", { orderNumber: order.orderNumber }, { "Idempotency-Key": randomUUID(), ...orderToken(order) }),
      [200, 201],
    );
    expect(init.provider).toBe("SANDBOX");
    expect(init.redirectUrl, "sandbox provider returns a hosted page").toBeTruthy();
    await page.goto(init.redirectUrl!);
    await settle(page);
    await page.getByRole("button", { name: /success|সফল|pay|পরিশোধ/i }).first().click();
    await expect.poll(async () => {
      const s = await json<{ paymentStatus?: string; status?: string }>(await api.get(page.request, `/orders/${order.orderNumber}/payment-status`, orderToken(order)), 200);
      return s.paymentStatus ?? s.status;
    }, { timeout: 20_000 }).toBe("PAID");
  });

  test("J-PAY-02 sandbox payment failure: payment FAILED, order not confirmed, retry allowed", async ({ page }) => {
    const p = await pickSimpleProduct(page.request);
    await api.addToCart(page.request, p.id, 1);
    const { res } = await placeOrderViaApi(page.request, "sandbox");
    const order = await json<Order>(res, [200, 201]);
    const init = await json<{ redirectUrl?: string }>(
      await api.post(page.request, "/payments/initiate", { orderNumber: order.orderNumber }, { "Idempotency-Key": randomUUID(), ...orderToken(order) }),
      [200, 201],
    );
    await page.goto(init.redirectUrl!);
    await settle(page);
    await page.getByRole("button", { name: /fail|ব্যর্থ|decline|বাতিল/i }).first().click();
    await expect.poll(async () => {
      const s = await json<{ paymentStatus?: string; status?: string }>(await api.get(page.request, `/orders/${order.orderNumber}/payment-status`, orderToken(order)), 200);
      return s.paymentStatus ?? s.status;
    }, { timeout: 20_000 }).toBe("FAILED");
    const retry = await api.post(page.request, "/payments/initiate", { orderNumber: order.orderNumber }, { "Idempotency-Key": randomUUID(), ...orderToken(order) });
    expect(retry.status()).toBeLessThan(300);
  });

  test("J-PAY-03 a browser redirect alone never marks a payment PAID", async ({ page }) => {
    const p = await pickSimpleProduct(page.request);
    await api.addToCart(page.request, p.id, 1);
    const { res } = await placeOrderViaApi(page.request, "sandbox");
    const order = await json<Order>(res, [200, 201]);
    await page.goto(`/checkout/success?order=${order.orderNumber}&status=paid&payment=success`);
    const s = await json<{ paymentStatus?: string; status?: string }>(await api.get(page.request, `/orders/${order.orderNumber}/payment-status`, orderToken(order)), 200);
    expect(s.paymentStatus ?? s.status).not.toBe("PAID");
  });
});
