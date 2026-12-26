import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { FANOUT_HEADER, isAllowedTag, MAX_REVALIDATE_TAGS, readSecret, secretMatches, siblingWorkerPorts } from "@/lib/api/revalidate";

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
  // The worker's in-process page cache (scripts/web-microcache.cjs) is dropped with it, so the next visitor gets fresh HTML.
  (globalThis as { __kbMicroCacheClear?: () => void }).__kbMicroCacheClear?.();
  // Several web workers (scripts/web-cluster.mjs) each hold their own in-memory cache: repeat the call on every sibling
  // over loopback. The marker header stops the siblings from forwarding it again.
  const siblings = siblingWorkerPorts(process.env, request.headers.has(FANOUT_HEADER));
  const results = await Promise.allSettled(
    siblings.map((port) =>
      fetch(`http://127.0.0.1:${port}/api/revalidate`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-revalidate-secret": secret, [FANOUT_HEADER]: "1" },
        body: JSON.stringify({ tags: unique }),
        signal: AbortSignal.timeout(3000),
      }).then((res) => {
        if (!res.ok) throw new Error(String(res.status));
      }),
    ),
  );
  const fanoutFailed = results.filter((x) => x.status === "rejected").length;
  return json(200, { revalidated: unique, workers: siblings.length + 1, ...(fanoutFailed ? { fanoutFailed } : {}) });
}
