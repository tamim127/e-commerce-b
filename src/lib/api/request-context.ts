// Server-only module: reads the incoming request's headers. Import only from request-time server code
// (Server Components behind <Suspense>, server actions, route handlers). Never call it inside "use cache".
import { headers } from "next/headers";
import type { ApiRequestOptions } from "./client";

/**
 * Headers a request-time server call forwards to the API: the Cookie header (user-specific calls) and the
 * X-Forwarded-For header UNCHANGED (full comma list; absent -> not sent). FS-101 / DECISION_LOG D14: the API derives
 * the client IP from XFF + TRUST_PROXY, so without this every server-side call would share the Next server's
 * rate-limit bucket. No other IP header (X-Real-IP, Forwarded) is forwarded.
 *
 * Usage: `apiFetch(path, { ...(await incomingRequestHeaders()), cache: "no-store" })`.
 */
export async function incomingRequestHeaders(): Promise<Pick<ApiRequestOptions, "cookie" | "forwardedFor">> {
  return pickForwardHeaders(await headers());
}

/** Pure part of incomingRequestHeaders (unit-tested). */
export function pickForwardHeaders(incoming: Pick<Headers, "get">): Pick<ApiRequestOptions, "cookie" | "forwardedFor"> {
  const cookie = incoming.get("cookie") ?? undefined;
  const forwardedFor = incoming.get("x-forwarded-for") ?? undefined;
  return { ...(cookie ? { cookie } : {}), ...(forwardedFor ? { forwardedFor } : {}) };
}
