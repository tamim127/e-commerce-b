/**
 * Admin dashboard journeys (Agent 06): staff login, product create + edit, order status update, permission denial
 * for a support user. Needs the real backend (E2E_MODE=production) with the dev seed (admin/support @example.test,
 * password = E2E_STAFF_PASSWORD, the SEED_STAFF_PASSWORD used when seeding).
 *
 * Against already running servers:
 *   E2E_BASE_URL=http://localhost:3206 E2E_API_URL=http://localhost:4106 E2E_DB_NAME=kb_a06 E2E_STAFF_PASSWORD=... \
 *     npx playwright test e2e/admin --project=chromium-desktop
 */
import { randomUUID } from "node:crypto";
import { request as playwrightRequest, type Page } from "@playwright/test";
import { api, json, pickSimpleProduct } from "../support/api";
import { BASE_URL, STAFF_PASSWORD, uniqueEmail, uniquePhone } from "../support/env";
import { expect, requireBackend, test } from "../support/fixtures";

const ADMIN = "admin@example.test";
const SUPPORT = "support@example.test";

/** Phones collapse the admin menu into a sheet; open it when that trigger is shown. */
async function openNavIfCollapsed(page: Page) {
  const trigger = page.getByRole("button", { name: "মেনু খুলুন" });
  const nav = page.getByRole("navigation", { name: "অ্যাডমিন মেনু" });
  // Wait until the admin shell has rendered (desktop: nav, phone: trigger).
  await expect.poll(async () => (await trigger.isVisible()) || (await nav.isVisible())).toBe(true);
  if (!(await trigger.isVisible())) return;
  // A click before hydration is a no-op: retry until the sheet's navigation is shown.
  await expect(async () => {
    if (!(await nav.isVisible())) await trigger.click();
    await expect(nav).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

async function signIn(page: Page, email: string, next?: string) {
  await page.goto(next ? `/admin/login?next=${encodeURIComponent(next)}` : "/admin/login");
  await page.getByLabel("ইমেইল").fill(email);
  await page.getByLabel("পাসওয়ার্ড").fill(STAFF_PASSWORD);
  await page.getByRole("button", { name: "লগইন" }).click();
  await expect(page).not.toHaveURL(/\/admin\/login/, { timeout: 30_000 });
}

/** Places a guest order through the public API (own cookie jar) and returns its number, or null when the API refuses the payment method. */
async function placeOrder(paymentMethod: "cod" | "sandbox"): Promise<string | null> {
  const r = await playwrightRequest.newContext({ baseURL: BASE_URL });
  try {
    const product = await pickSimpleProduct(r);
    await api.addToCart(r, product.id, 1);
    const methods = await json<Array<{ id: string }> | { items: Array<{ id: string }> }>(await api.get(r, "/shipping/methods"), 200);
    const list = Array.isArray(methods) ? methods : methods.items;
    const name = "অ্যাডমিন ই২ই গ্রাহক";
    const phone = uniquePhone();
    const res = await api.post(
      r,
      "/orders",
      {
        customer: { fullName: name, email: uniqueEmail("admin-order"), phone },
        shippingAddress: { fullName: name, phone, division: "ঢাকা", district: "ঢাকা", upazila: "ধানমন্ডি", addressLine: "বাড়ি ১, রোড ১, ই২ই এলাকা" },
        shippingMethodId: list[0].id,
        paymentMethod,
      },
      { "Idempotency-Key": randomUUID() },
    );
    if (paymentMethod !== "cod" && res.status() >= 400 && res.status() < 500) return null;
    const order = await json<{ orderNumber: string }>(res, [200, 201]);
    return order.orderNumber;
  } finally {
    await r.dispose();
  }
}

test.describe("admin dashboard", () => {
  test.beforeEach(() => requireBackend());

  test("unauthenticated visit redirects to the admin login; wrong password shows an error", async ({ page }) => {
    await page.goto("/admin/orders");
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByRole("heading", { name: "অ্যাডমিন লগইন" })).toBeVisible();
    await page.getByLabel("ইমেইল").fill(ADMIN);
    await page.getByLabel("পাসওয়ার্ড").fill("definitely-wrong-1");
    await page.getByRole("button", { name: "লগইন" }).click();
    await expect(page.getByRole("alert").first()).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("admin signs in and sees live dashboard figures", async ({ page }) => {
    await signIn(page, ADMIN);
    await expect(page).toHaveURL(/\/admin$/);
    // The dashboard opens with a greeting heading; the KPI tiles name their period.
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("নিট আয় · গত ৩০ দিন")).toBeVisible();
    await expect(page.getByRole("heading", { name: "বিক্রয়ের ধারা" })).toBeVisible();
    await openNavIfCollapsed(page);
    await expect(page.getByRole("navigation", { name: "অ্যাডমিন মেনু" }).getByRole("link", { name: "প্রশাসন" })).toBeVisible();
    // noindex on admin pages
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("admin creates a product draft and edits it", async ({ page }) => {
    const suffix = Date.now().toString(36);
    await signIn(page, ADMIN, "/admin/products/new");
    await expect(page).toHaveURL(/\/admin\/products\/new/);
    await page.getByLabel("নাম (বাংলা)").fill(`ই২ই পরীক্ষার পণ্য ${suffix}`);
    await page.getByLabel("স্লাগ (URL)").fill(`e2e-admin-product-${suffix}`);
    const category = page.getByLabel("ক্যাটাগরি");
    await expect(category.locator("option").nth(1)).toBeAttached();
    await category.selectOption({ index: 1 });
    await page.getByRole("textbox", { name: "বিবরণ", exact: true }).fill("প্লেরাইট দিয়ে তৈরি একটি পরীক্ষামূলক পণ্য।");
    await page.getByRole("textbox", { name: "দাম (৳)", exact: true }).fill("499");
    await page.getByRole("button", { name: "খসড়া তৈরি করুন" }).click();

    // Success = the API returned the new id and the editor moved to /admin/products/<uuid>.
    await expect(page).toHaveURL(/\/admin\/products\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const id = page.url().split("/").pop() as string;

    await page.getByRole("textbox", { name: "দাম (৳)", exact: true }).fill("549");
    await page.getByRole("button", { name: "সংরক্ষণ করুন" }).click();
    await expect.poll(async () => {
      const res = await page.request.get(`/api/v1/admin/products/${id}`);
      return res.ok() ? ((await res.json()) as { price: number }).price : null;
    }).toBe(549);
  });

  test("admin moves a COD order to processing", async ({ page }) => {
    const orderNumber = (await placeOrder("cod"))!;
    await signIn(page, ADMIN, `/admin/orders/${encodeURIComponent(orderNumber)}`);
    await expect(page.getByText(orderNumber).first()).toBeVisible();
    await page.getByLabel("নতুন অবস্থা").selectOption("PROCESSING");
    await page.getByRole("button", { name: "অবস্থা হালনাগাদ করুন" }).click();
    await page.getByRole("button", { name: "হালনাগাদ করুন", exact: true }).click();
    await expect.poll(async () => {
      const res = await page.request.get(`/api/v1/admin/orders/${encodeURIComponent(orderNumber)}`);
      return res.ok() ? ((await res.json()) as { status: string }).status : null;
    }).toBe("PROCESSING");
  });

  test("admin reconciles a gateway payment with the provider", async ({ page }) => {
    const orderNumber = await placeOrder("sandbox");
    test.skip(orderNumber === null, "sandbox payments are disabled on this API (PAYMENT_SANDBOX_ENABLED)");
    await signIn(page, ADMIN, `/admin/orders/${encodeURIComponent(orderNumber!)}`);
    await expect(page.getByText(orderNumber!).first()).toBeVisible();
    const reconcile = page.getByRole("button", { name: /গেটওয়ের সাথে মিলিয়ে নিন/ });
    await expect(reconcile).toHaveCount(1);
    // The sandbox payment is PENDING and was never authorised, so it is not a risk hold.
    await expect(page.getByRole("button", { name: /ঝুঁকি গ্রহণ করে পরিশোধিত করুন/ })).toHaveCount(0);
    const response = page.waitForResponse((r) => /\/api\/v1\/admin\/payments\/[^/]+\/reconcile$/.test(r.url()) && r.request().method() === "POST");
    await reconcile.click();
    expect((await response).status()).toBe(200);
    await expect(page.getByRole("status").filter({ hasText: "গেটওয়ে:" })).toBeVisible();
  });

  test("support user cannot open settings or administration and the API refuses", async ({ page }) => {
    await signIn(page, SUPPORT);
    await openNavIfCollapsed(page);
    const nav = page.getByRole("navigation", { name: "অ্যাডমিন মেনু" });
    await expect(nav.getByRole("link", { name: "যোগাযোগ" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "সেটিংস" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "প্রশাসন" })).toHaveCount(0);

    await page.goto("/admin/settings");
    await expect(page.getByRole("heading", { name: "অনুমতি নেই" })).toBeVisible();

    const res = await page.request.put("/api/v1/admin/settings", { data: { storeName: "hack" }, headers: { Origin: BASE_URL } });
    expect(res.status()).toBe(403);
    const roles = await page.request.get("/api/v1/admin/roles");
    expect(roles.status()).toBe(403);
    // support holds neither payments:read nor orders:write, so gateway reconcile is refused.
    const reconcile = await page.request.post(`/api/v1/admin/payments/${randomUUID()}/reconcile`, { data: {}, headers: { Origin: BASE_URL } });
    expect(reconcile.status()).toBe(403);
  });

  test("admin prints an invoice and delivery label with a tracking QR, and opens the v2 marketing and stock tabs", async ({ page }) => {
    await signIn(page, ADMIN, "/admin/orders");
    const list = await page.request.get("/api/v1/admin/orders?pageSize=1");
    expect(list.ok()).toBe(true);
    const orderNumber = ((await list.json()) as { items: { orderNumber: string }[] }).items[0]?.orderNumber;
    test.skip(!orderNumber, "the seed has no order to print");
    const qr = page.getByRole("img", { name: "অর্ডার ট্র্যাক করার QR কোড" });

    await page.goto(`/admin/print/invoice/${encodeURIComponent(orderNumber as string)}`);
    await expect(qr).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(`অর্ডার: ${orderNumber}`)).toBeVisible();

    await page.goto(`/admin/print/label/${encodeURIComponent(orderNumber as string)}`);
    await expect(qr).toBeVisible({ timeout: 30_000 });

    await page.goto("/admin/marketing?tab=deal");
    await expect(page.getByRole("tab", { name: "আজকের ডিল" })).toHaveAttribute("aria-selected", "true", { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: /নতুন ডিল/ })).toBeVisible({ timeout: 30_000 });

    await page.goto("/admin/inventory");
    await page.getByRole("tab", { name: "স্টক অ্যালার্ট" }).click();
    await expect(page.getByRole("tabpanel")).toContainText(/স্টকে ফিরলে|এখনো কোনো স্টক অ্যালার্ট/, { timeout: 30_000 });
  });
});
