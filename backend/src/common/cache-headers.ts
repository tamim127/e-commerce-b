import type { NextFunction, Request, Response } from "express";
import type { PublicCacheService } from "./public-cache.service";

/**
 * Default `Cache-Control: no-store` for every API response. Handlers that are meant to be cached (public catalogue GETs,
 * media) set their own header afterwards (`@Header(...)` / `res.setHeader`), which replaces this one. Result: a route that
 * forgets a header (account, admin, auth, orders) is never stored by a browser, Cloudflare or any proxy.
 */
export function defaultNoStoreMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("Cache-Control", "no-store");
  next();
}

/** True for a state-changing request to the admin API (`/api/v1/admin/...`). */
export function isAdminWrite(method: string, path: string): boolean {
  return method !== "GET" && method !== "HEAD" && method !== "OPTIONS" && /^\/api\/v1\/admin(\/|$)/.test(path);
}

/**
 * Explicit invalidation: after every SUCCESSFUL admin write (catalogue, categories, brands, campaigns, content, settings,
 * inventory, ...) the whole public cache is dropped, so the next visitor reads fresh data. Runs on `finish`, i.e. after the
 * transaction committed; reads that started before it cannot repopulate the cache (generation counter in the cache).
 */
export function invalidatePublicCacheOnAdminWrite(cache: PublicCacheService) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (isAdminWrite(req.method, req.path)) {
      res.once("finish", () => {
        if (res.statusCode < 400) cache.invalidate();
      });
    }
    next();
  };
}
