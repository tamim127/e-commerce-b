import { createHash, timingSafeEqual } from "node:crypto";
import type { Request } from "express";

/**
 * Internal caller (FS-101 follow-up, DECISION_LOG D15).
 *
 * The Next server fetches public catalogue data inside "use cache", where it cannot read the visitor's
 * X-Forwarded-For. Those calls arrive from the Next server's own address and would share ONE per-IP bucket with every
 * other uncached server call. When they carry `X-Internal-Caller: <INTERNAL_API_SECRET>` they are counted in a separate,
 * larger bucket (THROTTLE_INTERNAL_LIMIT) instead. Everything else keeps the per-client limit.
 *
 * A request is internal only if ALL hold:
 *  - INTERNAL_API_SECRET is configured and the header matches it (constant-time compare);
 *  - it carries NO X-Forwarded-For (browser traffic through the rewrite always carries the TLS proxy's XFF in
 *    production, and per-visitor server calls send the visitor's XFF), so a leaked secret cannot be replayed through
 *    the public path to escape per-client limits;
 *  - method GET or HEAD, the handler is @Public(), and the route template is in INTERNAL_CATALOGUE_ROUTES.
 * Auth, cart, checkout, orders and payments actions are never covered (A03/A05 limiters are separate anyway).
 */
export const INTERNAL_CALLER_HEADER = "x-internal-caller";

/** Route templates (without the `/api/v1` prefix) that are public, read-only catalogue data. */
export const INTERNAL_CATALOGUE_ROUTES: ReadonlySet<string> = new Set([
  "/products",
  "/products/slugs",
  "/products/:slug",
  "/products/:slug/related",
  "/products/:slug/reviews",
  "/categories",
  "/categories/:slug",
  "/brands",
  "/search/suggestions",
  "/campaigns/active",
  "/content/home",
  "/content/pages/:slug",
  "/shipping/methods",
  "/payments/methods",
]);

const digest = (v: string) => createHash("sha256").update(v, "utf8").digest();

/** Constant-time comparison (hashing first makes the lengths equal, so length is not leaked either). */
export function secretMatches(provided: unknown, secret: string | undefined): boolean {
  if (!secret || typeof provided !== "string" || provided.length === 0) return false;
  return timingSafeEqual(digest(provided), digest(secret));
}

/** Route template of the matched handler, e.g. `/products/:slug` (global `/api/v1` prefix removed). */
export function routeTemplate(req: Pick<Request, "route" | "baseUrl">): string | undefined {
  const path = (req.route as { path?: unknown } | undefined)?.path;
  if (typeof path !== "string") return undefined;
  const full = `${req.baseUrl ?? ""}${path}`.replace(/\/+$/, "") || "/";
  return full.startsWith("/api/v1/") ? full.slice("/api/v1".length) : full;
}

export function isInternalCatalogueRequest(req: Request, secret: string | undefined, handlerIsPublic: boolean): boolean {
  if (!secret || !handlerIsPublic) return false;
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  if (req.headers["x-forwarded-for"] !== undefined) return false;
  const route = routeTemplate(req);
  if (!route || !INTERNAL_CATALOGUE_ROUTES.has(route)) return false;
  return secretMatches(req.headers[INTERNAL_CALLER_HEADER], secret);
}
