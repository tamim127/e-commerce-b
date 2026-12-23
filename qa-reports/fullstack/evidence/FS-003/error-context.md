# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: a11y\axe.spec.ts >> accessibility (axe) @a11y >> A11Y checkout with a cart and cart with items
- Location: e2e\a11y\axe.spec.ts:36:7

# Error details

```
Error: http://localhost:3209/api/v1/products?pageSize=24&inStock=true -> 500 Internal Server Error

expect(received).toContain(expected) // indexOf

Expected value: 500
Received array: [200]
```

# Test source

```ts
  1  | /**
  2  |  * Thin client for engineering/API_CONTRACTS.md, used to arrange state and to verify persistence.
  3  |  * Calls go through the storefront origin (`/api/v1/*` rewrite) with `page.request` / `context.request`, so the
  4  |  * session cookie is shared with the browser exactly as in production, and the Origin check is satisfied.
  5  |  */
  6  | import { expect, type APIRequestContext, type APIResponse } from "@playwright/test";
  7  | import { BASE_URL, TEST_PASSWORD, uniqueEmail, uniquePhone } from "./env";
  8  | 
  9  | const headers = { Origin: BASE_URL, "Content-Type": "application/json" };
  10 | const url = (p: string) => `${BASE_URL}/api/v1${p}`;
  11 | 
  12 | export async function json<T = unknown>(res: APIResponse, expected: number | number[] = [200, 201, 202]): Promise<T> {
  13 |   const ok = Array.isArray(expected) ? expected : [expected];
  14 |   const body = await res.text();
> 15 |   expect(ok, `${res.url()} -> ${res.status()} ${body.slice(0, 400)}`).toContain(res.status());
     |                                                                       ^ Error: http://localhost:3209/api/v1/products?pageSize=24&inStock=true -> 500 Internal Server Error
  16 |   return (body ? JSON.parse(body) : undefined) as T;
  17 | }
  18 | 
  19 | export interface SessionUser { id: string; fullName: string; email: string; phone?: string; roles: string[]; permissions: string[] }
  20 | export interface Customer { email: string; password: string; fullName: string; phone: string }
  21 | 
  22 | export function newCustomer(tag = "cust"): Customer {
  23 |   return { email: uniqueEmail(tag), password: TEST_PASSWORD, fullName: "ই২ই টেস্ট গ্রাহক", phone: uniquePhone() };
  24 | }
  25 | 
  26 | export const api = {
  27 |   get: (r: APIRequestContext, p: string, extra: Record<string, string> = {}) => r.get(url(p), { headers: { Origin: BASE_URL, ...extra } }),
  28 |   post: (r: APIRequestContext, p: string, data?: unknown, extra: Record<string, string> = {}) =>
  29 |     r.post(url(p), { headers: { ...headers, ...extra }, data: data ?? {} }),
  30 |   patch: (r: APIRequestContext, p: string, data?: unknown) => r.patch(url(p), { headers, data: data ?? {} }),
  31 |   put: (r: APIRequestContext, p: string, data?: unknown) => r.put(url(p), { headers, data: data ?? {} }),
  32 |   del: (r: APIRequestContext, p: string) => r.delete(url(p), { headers }),
  33 | 
  34 |   async register(r: APIRequestContext, c: Customer = newCustomer()): Promise<SessionUser> {
  35 |     return json<SessionUser>(await this.post(r, "/auth/register", c), 201);
  36 |   },
  37 |   async login(r: APIRequestContext, email: string, password: string): Promise<SessionUser> {
  38 |     return json<SessionUser>(await this.post(r, "/auth/login", { email, password }), [200, 201]);
  39 |   },
  40 |   async me(r: APIRequestContext): Promise<APIResponse> {
  41 |     return this.get(r, "/auth/me");
  42 |   },
  43 |   async products(r: APIRequestContext, query = "pageSize=24&inStock=true"): Promise<{ items: ProductSummary[]; total: number }> {
  44 |     return json(await this.get(r, `/products?${query}`), 200);
  45 |   },
  46 |   async product(r: APIRequestContext, slug: string): Promise<ProductDetail> {
  47 |     return json(await this.get(r, `/products/${encodeURIComponent(slug)}`), 200);
  48 |   },
  49 |   async addToCart(r: APIRequestContext, productId: string, quantity = 1, variantId?: string): Promise<Cart> {
  50 |     return json(await this.post(r, "/cart/items", { productId, variantId, quantity }), [200, 201]);
  51 |   },
  52 |   async cart(r: APIRequestContext): Promise<Cart> {
  53 |     return json(await this.get(r, "/cart"), 200);
  54 |   },
  55 | };
  56 | 
  57 | export interface ProductSummary { id: string; slug: string; name: string; price: number; inStock?: boolean; stock?: number; hasVariants?: boolean }
  58 | export interface ProductDetail extends ProductSummary { variants?: Array<{ id: string; stock?: number; available?: boolean }> }
  59 | export interface Cart { lines: Array<{ id: string; quantity: number; unitPrice: number; lineTotal: number; product: { id: string; slug: string; name: string } }>; subtotal: number; itemCount: number }
  60 | 
  61 | /** First in-stock product without variants (simplest add-to-cart path); falls back to any in-stock product. */
  62 | export async function pickSimpleProduct(r: APIRequestContext): Promise<ProductSummary> {
  63 |   const { items } = await api.products(r);
  64 |   expect(items.length, "seeded catalogue must contain in-stock products").toBeGreaterThan(0);
  65 |   for (const p of items) {
  66 |     const detail = await api.product(r, p.slug);
  67 |     if (!detail.variants || detail.variants.length === 0) return p;
  68 |   }
  69 |   return items[0];
  70 | }
  71 | 
  72 | /** Error body contract: `{ code, message, fieldErrors?, requestId }`. */
  73 | export async function expectError(res: APIResponse, status: number, code?: string) {
  74 |   expect(res.status()).toBe(status);
  75 |   const body = (await res.json()) as { code: string; message: string; requestId: string };
  76 |   expect(typeof body.code).toBe("string");
  77 |   expect(typeof body.message).toBe("string");
  78 |   expect(typeof body.requestId).toBe("string");
  79 |   if (code) expect(body.code).toBe(code);
  80 |   return body;
  81 | }
  82 | 
```