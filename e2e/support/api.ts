/**
 * Thin client for engineering/API_CONTRACTS.md, used to arrange state and to verify persistence.
 * Calls go through the storefront origin (`/api/v1/*` rewrite) with `page.request` / `context.request`, so the
 * session cookie is shared with the browser exactly as in production, and the Origin check is satisfied.
 */
import { expect, type APIRequestContext, type APIResponse } from "@playwright/test";
import { BASE_URL, TEST_PASSWORD, uniqueEmail, uniquePhone } from "./env";

const headers = { Origin: BASE_URL, "Content-Type": "application/json" };
const url = (p: string) => `${BASE_URL}/api/v1${p}`;

export async function json<T = unknown>(res: APIResponse, expected: number | number[] = [200, 201, 202]): Promise<T> {
  const ok = Array.isArray(expected) ? expected : [expected];
  const body = await res.text();
  expect(ok, `${res.url()} -> ${res.status()} ${body.slice(0, 400)}`).toContain(res.status());
  return (body ? JSON.parse(body) : undefined) as T;
}

export interface SessionUser { id: string; fullName: string; email: string; phone?: string; roles: string[]; permissions: string[] }
export interface Customer { email: string; password: string; fullName: string; phone: string }

export function newCustomer(tag = "cust"): Customer {
  return { email: uniqueEmail(tag), password: TEST_PASSWORD, fullName: "ই২ই টেস্ট গ্রাহক", phone: uniquePhone() };
}

export const api = {
  get: (r: APIRequestContext, p: string, extra: Record<string, string> = {}) => r.get(url(p), { headers: { Origin: BASE_URL, ...extra } }),
  post: (r: APIRequestContext, p: string, data?: unknown, extra: Record<string, string> = {}) =>
    r.post(url(p), { headers: { ...headers, ...extra }, data: data ?? {} }),
  patch: (r: APIRequestContext, p: string, data?: unknown) => r.patch(url(p), { headers, data: data ?? {} }),
  put: (r: APIRequestContext, p: string, data?: unknown) => r.put(url(p), { headers, data: data ?? {} }),
  del: (r: APIRequestContext, p: string) => r.delete(url(p), { headers }),

  async register(r: APIRequestContext, c: Customer = newCustomer()): Promise<SessionUser> {
    return json<SessionUser>(await this.post(r, "/auth/register", c), 201);
  },
  async login(r: APIRequestContext, email: string, password: string): Promise<SessionUser> {
    return json<SessionUser>(await this.post(r, "/auth/login", { email, password }), [200, 201]);
  },
  async me(r: APIRequestContext): Promise<APIResponse> {
    return this.get(r, "/auth/me");
  },
  async products(r: APIRequestContext, query = "pageSize=24&inStock=true"): Promise<{ items: ProductSummary[]; total: number }> {
    return json(await this.get(r, `/products?${query}`), 200);
  },
  async product(r: APIRequestContext, slug: string): Promise<ProductDetail> {
    return json(await this.get(r, `/products/${encodeURIComponent(slug)}`), 200);
  },
  async addToCart(r: APIRequestContext, productId: string, quantity = 1, variantId?: string): Promise<Cart> {
    return json(await this.post(r, "/cart/items", { productId, variantId, quantity }), [200, 201]);
  },
  async cart(r: APIRequestContext): Promise<Cart> {
    return json(await this.get(r, "/cart"), 200);
  },
};

export interface ProductSummary { id: string; slug: string; name: string; price: number; inStock?: boolean; stock?: number; hasVariants?: boolean }
export interface ProductDetail extends ProductSummary { variants?: Array<{ id: string; stock?: number; available?: boolean }> }
export interface Cart { lines: Array<{ id: string; quantity: number; unitPrice: number; lineTotal: number; product: { id: string; slug: string; name: string } }>; subtotal: number; itemCount: number }

/** First in-stock product without variants (simplest add-to-cart path); falls back to any in-stock product. */
export async function pickSimpleProduct(r: APIRequestContext): Promise<ProductSummary> {
  const { items } = await api.products(r);
  expect(items.length, "seeded catalogue must contain in-stock products").toBeGreaterThan(0);
  for (const p of items) {
    const detail = await api.product(r, p.slug);
    if (!detail.variants || detail.variants.length === 0) return p;
  }
  return items[0];
}

/** Error body contract: `{ code, message, fieldErrors?, requestId }`. */
export async function expectError(res: APIResponse, status: number, code?: string) {
  expect(res.status()).toBe(status);
  const body = (await res.json()) as { code: string; message: string; requestId: string };
  expect(typeof body.code).toBe("string");
  expect(typeof body.message).toBe("string");
  expect(typeof body.requestId).toBe("string");
  if (code) expect(body.code).toBe(code);
  return body;
}
