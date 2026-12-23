import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { isAllowedTag, MAX_REVALIDATE_TAGS, readSecret, secretMatches } from "@/lib/api/revalidate";

/**
 * POST /api/revalidate — called by the backend (Agent 04 catalogue, Agent 06 content) after a change, so cached
 * storefront pages show it without waiting for the cache lifetime (BUG-042).
 *
 * Auth: `Authorization: Bearer <STOREFRONT_REVALIDATE_SECRET>` (or `x-revalidate-secret`). 503 when the secret
 * is not configured (min 16 chars), 401 on a wrong secret.
 * Body: `{ "tags": ["products", "product:<slug>", ...] }`. Allowed: catalog, products, categories, brands, reviews,
 * campaigns, content, product:<slug>, reviews:<slug>. Unknown tags -> 400.
 * Data is expired immediately (`{ expire: 0 }`), so the next visit renders fresh data.
 */
const json = (status: number, body: unknown) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  const secret = process.env.STOREFRONT_REVALIDATE_SECRET?.trim();
  if (!secret || secret.length < 16) return json(503, { code: "REVALIDATION_DISABLED", message: "STOREFRONT_REVALIDATE_SECRET is not configured" });
  if (!secretMatches(readSecret(request.headers), secret)) return json(401, { code: "UNAUTHENTICATED", message: "invalid secret" });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { code: "VALIDATION_FAILED", message: "JSON body required" });
  }
  const tags = (body as { tags?: unknown } | null)?.tags;
  if (!Array.isArray(tags) || tags.length === 0 || tags.length > MAX_REVALIDATE_TAGS) {
    return json(400, { code: "VALIDATION_FAILED", message: `tags must be a non-empty array (max ${MAX_REVALIDATE_TAGS})` });
  }
  const invalid = tags.filter((tag) => !isAllowedTag(tag));
  if (invalid.length > 0) return json(400, { code: "VALIDATION_FAILED", message: "unknown tags", invalid: invalid.slice(0, 5) });

  const unique = [...new Set(tags as string[])];
  for (const tag of unique) revalidateTag(tag, { expire: 0 });
  return json(200, { revalidated: unique });
}
