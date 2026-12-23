import type { Page } from "@playwright/test";
import { IS_BACKEND_MODE } from "./env";
import { expect, main, settle } from "./fixtures";

export async function addCurrentProductToCart(page: Page) {
  await settle(page);
  // Backend mode: wait for the add to reach the API before the caller navigates away. Navigating while it is in
  // flight aborts it and the store's start-up sync then loses or duplicates the line (FS-008).
  const added = IS_BACKEND_MODE
    ? page.waitForResponse((r) => r.url().includes("/api/v1/cart/items") && r.request().method() === "POST")
    : null;
  await page.locator('[data-testid="add-to-cart"]:visible, [data-testid="add-to-cart-sticky"]:visible').first().click();
  if (added) expect((await added).status()).toBeLessThan(300);
}

export interface CheckoutCustomer { fullName: string; email: string; phone: string }

/** Fills the checkout form (customer + Bangladeshi address cascade). Payment/delivery choices left to caller. */
export async function fillCheckout(page: Page, c: CheckoutCustomer) {
  await settle(page);
  const form = main(page);
  await form.getByLabel("ইমেইল").fill(c.email);
  await form.getByLabel("পূর্ণ নাম").fill(c.fullName);
  await form.getByLabel("মোবাইল নম্বর").fill(c.phone);
  for (const id of ["division", "district", "upazila"]) {
    const select = form.locator(`select#${id}`);
    await expect(select).toBeEnabled();
    const values = await select.locator("option").evaluateAll((opts) => opts.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
    await select.selectOption(values[0]);
  }
  await form.getByLabel("সম্পূর্ণ ঠিকানা").fill("বাড়ি ১২, রোড ৩, ই২ই টেস্ট এলাকা");
}

export async function choosePayment(page: Page, label: RegExp) {
  await main(page).getByRole("radiogroup", { name: "পেমেন্ট পদ্ধতি" }).getByText(label).first().click();
}

/** Reads the order number from the success page URL (?order=...) or page text. */
export async function orderNumberFromSuccess(page: Page): Promise<string> {
  await expect(page).toHaveURL(/\/checkout\/success/);
  const fromUrl = new URL(page.url()).searchParams.get("order");
  if (fromUrl) return fromUrl;
  const text = await main(page).innerText();
  const m = text.match(/[A-Z]{2,4}-[0-9A-Z-]{4,}/);
  if (!m) throw new Error("order number not found on success page");
  return m[0];
}
