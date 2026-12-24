import { timingSafeEqual } from "node:crypto";

/** Cache tags the storefront assigns (see src/lib/api/catalog.ts) and that `POST /api/revalidate` accepts. */
const FIXED_TAGS = new Set(["catalog", "products", "categories", "brands", "reviews", "campaigns", "content"]);
const SLUG_TAG = /^(product|reviews|category):[a-z0-9\u0980-\u09ff][a-z0-9\u0980-\u09ff._~-]{0,200}$/i;
export const MAX_REVALIDATE_TAGS = 50;

export function isAllowedTag(tag: unknown): tag is string {
  return typeof tag === "string" && tag.length <= 256 && (FIXED_TAGS.has(tag) || SLUG_TAG.test(tag));
}

/** Constant-time comparison of the shared secret. */
export function secretMatches(provided: string | null | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Bearer token or `x-revalidate-secret` header. */
export function readSecret(headers: Headers): string | null {
  const auth = headers.get("authorization");
  if (auth && auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return headers.get("x-revalidate-secret");
}

/** Marks a fan-out request between sibling web workers (scripts/web-cluster.mjs); never forwarded again. */
export const FANOUT_HEADER = "x-kb-fanout";

/**
 * Loopback ports of the OTHER web workers (env KB_WORKER_PORTS / KB_WORKER_INDEX set by scripts/web-cluster.mjs).
 * Each worker has its own in-memory "use cache" store, so a revalidation received by one worker must be repeated on all.
 * Empty when running a single process (no launcher) or when this request already is a fan-out.
 */
export function siblingWorkerPorts(env: Record<string, string | undefined>, alreadyFanned: boolean): number[] {
  if (alreadyFanned) return [];
  const own = Number(env.KB_WORKER_INDEX);
  const ports = (env.KB_WORKER_PORTS ?? "").split(",").map((p) => Number(p.trim()));
  if (!Number.isInteger(own) || ports.length < 2 || ports.some((p) => !Number.isInteger(p) || p < 1 || p > 65535)) return [];
  return ports.filter((_, index) => index !== own);
}
