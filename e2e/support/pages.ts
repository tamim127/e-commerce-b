import type { APIRequestContext, Page } from "@playwright/test";
import { api, newCustomer, pickSimpleProduct, type ProductSummary } from "./api";
import { IS_BACKEND_MODE } from "./env";
import { settle } from "./fixtures";

export const STATIC_PAGES = [
  "/",
  "/categories",
  "/search?q=a",
  "/cart",
  "/login",
  "/register",
  "/forgot-password",
  "/contact",
  "/about",
  "/track-order",
  "/wishlist",
  "/privacy-policy",
  "/return-policy",
  "/terms",
  "/this-page-does-not-exist-e2e",
];

export const ACCOUNT_PAGES = ["/account", "/account/orders", "/account/addresses", "/account/profile"];

/** A real category and product slug: from the API in backend mode, from the rendered home page in demo mode. */
export async function dynamicPages(page: Page, request: APIRequestContext): Promise<{ category: string; product: string }> {
  if (IS_BACKEND_MODE) {
    const cats = (await (await api.get(request, "/categories")).json()) as Array<{ slug: string }> | { items: Array<{ slug: string }> };
    const list = Array.isArray(cats) ? cats : cats.items;
    const p: ProductSummary = await pickSimpleProduct(request);
    return { category: `/category/${list[0].slug}`, product: `/product/${p.slug}` };
  }
  await page.goto("/categories");
  const category = (await page.locator('main:visible a[href^="/category/"]').first().getAttribute("href")) ?? "/categories";
  await page.goto("/");
  const product = (await page.locator('main:visible a[href^="/product/"]').first().getAttribute("href")) ?? "/";
  return { category, product };
}

/** Signs the browser context in as a fresh synthetic customer (backend mode). */
export async function signInFresh(page: Page, tag: string) {
  const c = newCustomer(tag);
  await api.register(page.request, c);
  await settle(page).catch(() => undefined);
  return c;
}
