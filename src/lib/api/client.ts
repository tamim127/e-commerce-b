/**
 * Central API client for the NestJS backend (v1 written by the TL; owned and extended by Agent 08).
 * Browser calls go to the same origin (`/api/v1/...`, rewritten by next.config.ts), so the httpOnly
 * session cookie is first-party. Server code calls API_INTERNAL_URL directly and may forward the cookie.
 * Keep this signature stable: the admin dashboard (Agent 06) and the storefront both build on it.
 */
import { ApiError, type ApiErrorBody } from "@/types/api";

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  /** JSON body; serialised and sent with content-type application/json. */
  json?: unknown;
  /** Raw body (e.g. FormData for uploads). */
  body?: BodyInit;
  /** Query parameters; undefined/null/"" values are skipped. */
  query?: Record<string, string | number | boolean | null | undefined>;
  /** Sent as the Idempotency-Key header (orders, payments). */
  idempotencyKey?: string;
  /** Server-side only: the incoming request's Cookie header, for user-specific calls. */
  cookie?: string;
  /** Milliseconds before the request is aborted (default 15 000). */
  timeoutMs?: number;
}

const isServer = typeof window === "undefined";

export function apiBaseUrl(): string {
  if (!isServer) return "/api/v1";
  const internal = process.env.API_INTERNAL_URL;
  if (!internal) throw new ApiError(503, { code: "BACKEND_NOT_CONFIGURED", message: "সার্ভিসটি এখনো চালু হয়নি।" });
  return `${internal.replace(/\/$/, "")}/api/v1`;
}

function buildUrl(path: string, query?: ApiRequestOptions["query"]): string {
  const url = `${apiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

type UnauthenticatedListener = (path: string) => void;
const unauthenticatedListeners = new Set<UnauthenticatedListener>();

/**
 * Browser only: called when an API request answers 401, so the session store can clear the signed-in state
 * and prompt for sign-in (the cart is kept). Returns an unsubscribe function.
 */
export function onUnauthenticated(listener: UnauthenticatedListener): () => void {
  unauthenticatedListeners.add(listener);
  return () => void unauthenticatedListeners.delete(listener);
}

/** Performs a request and returns the parsed JSON body (or undefined for 204). Throws ApiError on non-2xx. */
export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { json, body, query, idempotencyKey, cookie, timeoutMs = 15_000, headers, signal, ...init } = options;
  const finalHeaders = new Headers(headers);
  finalHeaders.set("accept", "application/json");
  if (json !== undefined) finalHeaders.set("content-type", "application/json");
  if (idempotencyKey) finalHeaders.set("idempotency-key", idempotencyKey);
  if (cookie && isServer) finalHeaders.set("cookie", cookie);

  const timeout = AbortSignal.timeout(timeoutMs);
  const response = await fetch(buildUrl(path, query), {
    ...init,
    headers: finalHeaders,
    body: json !== undefined ? JSON.stringify(json) : body,
    credentials: "same-origin",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });

  if (response.status === 204) return undefined as T;
  const text = await response.text();
  let parsed: unknown = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = undefined;
    }
  }
  if (!response.ok) {
    const errorBody: ApiErrorBody =
      parsed && typeof parsed === "object" && "code" in parsed && "message" in parsed
        ? (parsed as ApiErrorBody)
        : { code: response.status >= 500 ? "INTERNAL" : "HTTP_ERROR", message: "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।" };
    const error = new ApiError(response.status, errorBody);
    const retryAfter = Number(response.headers.get("retry-after"));
    if (Number.isFinite(retryAfter) && retryAfter > 0) error.retryAfter = retryAfter;
    if (response.status === 401 && !isServer) unauthenticatedListeners.forEach((listener) => listener(path));
    throw error;
  }
  return parsed as T;
}

/** True for an aborted/superseded request (AbortController or timeout), which callers should ignore silently. */
export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException ? error.name === "AbortError" || error.name === "TimeoutError" : error instanceof Error && error.name === "AbortError";
}

/**
 * One in-flight request per key: starting a new one aborts the previous (search-as-you-type, quote refresh,
 * order lists on fast Back/Forward). `run` receives the signal to pass to apiFetch.
 */
export function createLatestRequest() {
  let controller: AbortController | null = null;
  return {
    run<T>(task: (signal: AbortSignal) => Promise<T>): Promise<T> {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      return task(current.signal).finally(() => {
        if (controller === current) controller = null;
      });
    },
    abort() {
      controller?.abort();
      controller = null;
    },
  };
}

/** RFC 4122 v4 id for Idempotency-Key headers (crypto.randomUUID where available). */
export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
