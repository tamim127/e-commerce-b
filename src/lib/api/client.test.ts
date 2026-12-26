// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/types/api";
import { apiFetch, createLatestRequest, isAbortError, newIdempotencyKey, onUnauthenticated } from "./client";

const respond = (status: number, body?: unknown, headers: Record<string, string> = {}) =>
  vi.fn().mockResolvedValue(new Response(body === undefined ? null : JSON.stringify(body), { status, headers }));

afterEach(() => vi.unstubAllGlobals());

describe("apiFetch (browser)", () => {
  it("calls the same-origin base with query, JSON body and idempotency key", async () => {
    const fetchMock = respond(201, { ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const result = await apiFetch<{ ok: boolean }>("/orders", { method: "POST", json: { a: 1 }, query: { page: 2, q: "", x: undefined }, idempotencyKey: "k-1" });
    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/orders?page=2");
    expect(init.credentials).toBe("same-origin");
    expect(init.body).toBe('{"a":1}');
    expect(new Headers(init.headers).get("idempotency-key")).toBe("k-1");
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
  });
  it("returns undefined for 204", async () => {
    vi.stubGlobal("fetch", respond(204));
    expect(await apiFetch("/auth/logout", { method: "POST" })).toBeUndefined();
  });
  it("throws ApiError with code, field errors and Retry-After", async () => {
    vi.stubGlobal("fetch", respond(429, { code: "RATE_LIMITED", message: "পরে চেষ্টা করুন", fieldErrors: { email: "x" } }, { "retry-after": "30" }));
    const error = await apiFetch("/auth/login").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 429, code: "RATE_LIMITED", fieldErrors: { email: "x" }, retryAfter: 30 });
  });
  it("uses a generic Bengali message for non-JSON errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 })));
    await expect(apiFetch("/x")).rejects.toMatchObject({ status: 502, code: "INTERNAL" });
  });
  it("never sends X-Forwarded-For or a cookie header from the browser", async () => {
    const fetchMock = respond(200, {});
    vi.stubGlobal("fetch", fetchMock);
    await apiFetch("/cart", { forwardedFor: "203.0.113.9", cookie: "kb_session=x" });
    const sentHeaders = new Headers(fetchMock.mock.calls[0][1].headers);
    expect(sentHeaders.has("x-forwarded-for")).toBe(false);
    expect(sentHeaders.has("cookie")).toBe(false);
  });
  it("never sends X-Internal-Caller from the browser", async () => {
    vi.stubEnv("INTERNAL_API_SECRET", "test-only-internal-secret-0000000000");
    const fetchMock = respond(200, {});
    vi.stubGlobal("fetch", fetchMock);
    await apiFetch("/products", { internalCaller: true, headers: { "x-internal-caller": "forged" } });
    expect(new Headers(fetchMock.mock.calls[0][1].headers).has("x-internal-caller")).toBe(false);
    vi.unstubAllEnvs();
  });
  it("notifies 401 listeners", async () => {
    vi.stubGlobal("fetch", respond(401, { code: "UNAUTHENTICATED", message: "লগইন করুন" }));
    const listener = vi.fn();
    const off = onUnauthenticated(listener);
    await expect(apiFetch("/me/orders")).rejects.toBeInstanceOf(ApiError);
    expect(listener).toHaveBeenCalledWith("/me/orders");
    off();
  });
});

describe("request helpers", () => {
  it("aborts the superseded request", async () => {
    const latest = createLatestRequest();
    const signals: AbortSignal[] = [];
    const task = (signal: AbortSignal) => {
      signals.push(signal);
      return new Promise((resolve) => setTimeout(resolve, 5));
    };
    void latest.run(task);
    await latest.run(task);
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
    expect(isAbortError(new DOMException("x", "AbortError"))).toBe(true);
    expect(isAbortError(new Error("x"))).toBe(false);
  });
  it("creates v4 UUID idempotency keys", () => {
    const key = newIdempotencyKey();
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newIdempotencyKey()).not.toBe(key);
  });
});
