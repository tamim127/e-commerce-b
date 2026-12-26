/**
 * Route inventory from the generated OpenAPI document plus the public allowlist from
 * engineering/API_CONTRACTS.md. Any route NOT on the allowlist must reject anonymous calls with 401.
 * A new public route therefore fails the deny-by-default test until it is added here deliberately.
 */
import { PREFIX } from "./qa-client";

export type Method = "get" | "post" | "put" | "patch" | "delete";
export interface Route {
  method: Method;
  path: string;
}

/** `METHOD path` with OpenAPI `{param}` placeholders, path WITHOUT the /api/v1 prefix. */
export const PUBLIC_ROUTES = new Set<string>([
  // health (also unprefixed)
  "GET /health",
  "GET /health/ready",
  // auth (public by nature)
  "POST /auth/register",
  "POST /auth/login",
  "POST /auth/logout", // idempotent: logging out without a session is harmless
  "POST /auth/verify-email",
  "POST /auth/password-reset",
  "POST /auth/password-reset/confirm",
  // catalogue
  "GET /products",
  "GET /products/slugs",
  "GET /products/{slug}",
  "GET /products/{slug}/related",
  "GET /products/{slug}/reviews",
  "GET /categories",
  "GET /categories/{slug}",
  "GET /brands",
  "GET /search/suggestions",
  "GET /campaigns/active",
  // @Public: the storefront deal of the day (promotions/deals.controller.ts)
  "GET /deals/today",
  // @Public: frequently bought together, in-stock public products only (catalog/bought-together.controller.ts)
  "GET /products/{slug}/bought-together",
  // guest cart (OptionalAuth)
  "GET /cart",
  "DELETE /cart",
  "POST /cart/items",
  "PATCH /cart/items/{itemId}",
  "DELETE /cart/items/{itemId}",
  "POST /cart/coupon",
  "DELETE /cart/coupon",
  "POST /cart/merge",
  // @OptionalAuth: best applicable public coupon for the cart; guest or signed-in, no data beyond the code (coupon-wallet.controller.ts)
  "GET /cart/coupons/best",
  // @OptionalAuth: back-in-stock subscription; guest or signed-in, owner check only for listing/removing (stock-alerts.controller.ts)
  "POST /products/{productId}/stock-alerts",
  // @OptionalAuth: order cancel and invoice accept the owner session OR the guest X-Order-Token; anything else is a 404 (orders.controller.ts)
  "POST /me/orders/{orderNumber}/cancel",
  "GET /me/orders/{orderNumber}/invoice",
  // guest checkout
  "GET /shipping/methods",
  "POST /checkout/quote",
  "POST /orders",
  "POST /orders/track",
  "GET /payments/methods",
  "POST /payments/initiate",
  "POST /payments/proof",
  "POST /payments/webhooks/{provider}",
  "POST /courier/webhooks/redx",
  "POST /courier/webhooks/steadfast",
  "GET /orders/{orderNumber}/payment-status",
  // guest order detail: X-Order-Token or the owner session; unknown order or missing token is an identical 404 (no enumeration)
  "GET /orders/{orderNumber}",
  // uploaded product/banner images (served outside the api prefix, public by design)
  "GET /media/{file}",
  // communication + content
  "POST /contact",
  "POST /newsletter",
  "GET /newsletter/confirm",
  "POST /newsletter/unsubscribe",
  "GET /content/home",
  "GET /content/site",
  "GET /content/pages/{slug}",
]);

/** Public routes that are dev/test only (sandbox payment pages). Allowed only when they start with this. */
export const PUBLIC_PREFIXES = ["/payments/sandbox"];

export function isPublic(r: Route): boolean {
  const key = `${r.method.toUpperCase()} ${normalise(r.path)}`;
  if (PUBLIC_ROUTES.has(key)) return true;
  return PUBLIC_PREFIXES.some((p) => normalise(r.path).startsWith(p));
}

/** Strips the global prefix and renames any `{x}` placeholders consistently so the allowlist can match. */
export function normalise(p: string): string {
  let s = p.startsWith(PREFIX) ? p.slice(PREFIX.length) : p;
  s = s.replace(/\{(id|productId|itemId|slug|orderNumber|provider)\}/g, (_m, n: string) => `{${n}}`);
  return s.replace(/\/$/, "") || "/";
}

export function fillParams(p: string): string {
  return p
    .replace(/\{slug\}/g, "qa-nonexistent-slug")
    .replace(/\{orderNumber\}/g, "KB-QA-000000")
    .replace(/\{provider\}/g, "sandbox")
    .replace(/\{[^}]+\}/g, "00000000-0000-4000-8000-000000000000");
}

export function routesFromOpenApi(doc: { paths?: Record<string, Record<string, unknown>> }): Route[] {
  const out: Route[] = [];
  for (const [p, ops] of Object.entries(doc.paths ?? {})) {
    for (const m of Object.keys(ops)) {
      if (["get", "post", "put", "patch", "delete"].includes(m)) out.push({ method: m as Method, path: p });
    }
  }
  return out;
}

/**
 * Admin permission matrix (API_CONTRACTS.md "Permission catalogue" + "Seeded roles"). Only unambiguous
 * read endpoints are listed; `perm` is the permission the contract assigns to that area.
 */
export const ADMIN_READS: Array<{ path: string; perm: string }> = [
  { path: "/admin/dashboard/overview", perm: "dashboard:read" },
  { path: "/admin/products", perm: "products:read" },
  { path: "/admin/inventory", perm: "inventory:read" },
  { path: "/admin/orders", perm: "orders:read" },
  { path: "/admin/payments", perm: "payments:read" },
  { path: "/admin/customers", perm: "customers:read" },
  { path: "/admin/contact-submissions", perm: "communication:read" },
  { path: "/admin/roles", perm: "roles:manage" },
  { path: "/admin/audit-logs", perm: "audit:read" },
];

export const ROLE_PERMISSIONS: Record<string, string[]> = {
  customer: [],
  support: ["dashboard:read", "orders:read", "customers:read", "communication:read", "communication:write", "reviews:moderate"],
  catalog_manager: [
    "products:read",
    "products:write",
    "products:publish",
    "categories:write",
    "media:write",
    "inventory:read",
    "inventory:write",
    "coupons:write",
    "campaigns:write",
    "content:write",
  ],
  order_manager: ["orders:read", "orders:write", "orders:refund", "payments:read", "customers:read", "inventory:read"],
  admin: ["*"],
};

export const roleHas = (role: string, perm: string) => ROLE_PERMISSIONS[role].includes("*") || ROLE_PERMISSIONS[role].includes(perm);
