/**
 * CSRF defence for cookie-authenticated, state-changing requests (POST/PUT/PATCH/DELETE).
 *
 * - If `Origin` is present, its origin must equal one of the allowed origins (WEB_ORIGIN, comma-separated).
 * - Else if `Referer` is present, the origin of the referer must match.
 * - If BOTH are absent, the request is allowed only when it carries no `kb_session` cookie
 *   (server-to-server calls such as payment webhooks; browsers always send Origin on cross-site
 *   POSTs, so a cookie-bearing request without either header is treated as suspicious).
 * - `Origin: null` (sandboxed iframes, some redirects) never matches.
 * Safe methods (GET/HEAD/OPTIONS) are not checked.
 */
export const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function normaliseOrigin(value: string): string | null {
  try {
    const u = new URL(value);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function parseAllowedOrigins(webOrigin: string | undefined): string[] {
  return (webOrigin ?? "")
    .split(",")
    .map((s) => normaliseOrigin(s.trim()))
    .filter((s): s is string => !!s);
}

export type OriginDecision = "allow" | "deny";

export function checkOrigin(input: {
  method: string;
  origin?: string | null;
  referer?: string | null;
  hasSessionCookie: boolean;
  allowedOrigins: readonly string[];
}): OriginDecision {
  if (SAFE_METHODS.has(input.method.toUpperCase())) return "allow";
  const candidate = input.origin || input.referer || "";
  if (candidate !== "") {
    const o = normaliseOrigin(candidate);
    return o && input.allowedOrigins.includes(o) ? "allow" : "deny";
  }
  return input.hasSessionCookie ? "deny" : "allow";
}
