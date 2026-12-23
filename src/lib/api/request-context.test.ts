// Server-side (node environment): FS-101 / DECISION_LOG D14 client-IP forwarding.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const incoming = new Headers();
vi.mock("next/headers", () => ({ headers: vi.fn(async () => incoming) }));

import { apiFetch } from "./client";
import { incomingRequestHeaders, pickForwardHeaders } from "./request-context";

const sent = (fetchMock: ReturnType<typeof vi.fn>) => new Headers(fetchMock.mock.calls[0][1].headers);

beforeEach(() => {
  vi.stubEnv("API_INTERNAL_URL", "http://api.internal:4000");
  for (const key of [...incoming.keys()]) incoming.delete(key);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("pickForwardHeaders / incomingRequestHeaders", () => {
  it("returns the full X-Forwarded-For list unchanged and the cookie", async () => {
    incoming.set("x-forwarded-for", "203.0.113.9, 198.51.100.7");
    incoming.set("cookie", "kb_session=abc");
    incoming.set("x-real-ip", "10.0.0.1");
    incoming.set("forwarded", "for=10.0.0.2");
    expect(await incomingRequestHeaders()).toEqual({ forwardedFor: "203.0.113.9, 198.51.100.7", cookie: "kb_session=abc" });
  });
  it("returns nothing when the headers are absent", () => {
    expect(pickForwardHeaders(new Headers())).toEqual({});
  });
});

describe("apiFetch (server) client-IP forwarding", () => {
  it("sends the forwarded X-Forwarded-For unchanged to the internal API", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await apiFetch("/auth/me", { forwardedFor: "203.0.113.9, 198.51.100.7", cookie: "kb_session=abc" });
    expect(fetchMock.mock.calls[0][0]).toBe("http://api.internal:4000/api/v1/auth/me");
    expect(sent(fetchMock).get("x-forwarded-for")).toBe("203.0.113.9, 198.51.100.7");
    expect(sent(fetchMock).get("cookie")).toBe("kb_session=abc");
  });
  it("sends no client-IP header when none is forwarded, even if passed through `headers`", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await apiFetch("/products", { headers: { "x-forwarded-for": "1.2.3.4", "x-real-ip": "1.2.3.4", forwarded: "for=1.2.3.4" } });
    const h = sent(fetchMock);
    expect(h.has("x-forwarded-for")).toBe(false);
    expect(h.has("x-real-ip")).toBe(false);
    expect(h.has("forwarded")).toBe(false);
  });
});

describe("apiFetch (server) internal caller (D15)", () => {
  const ok = () => vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));

  it("sends X-Internal-Caller with the server secret when internalCaller is set", async () => {
    vi.stubEnv("INTERNAL_API_SECRET", "test-only-internal-secret-0000000000");
    const fetchMock = ok();
    vi.stubGlobal("fetch", fetchMock);
    await apiFetch("/products", { internalCaller: true });
    expect(sent(fetchMock).get("x-internal-caller")).toBe("test-only-internal-secret-0000000000");
    expect(sent(fetchMock).has("x-forwarded-for")).toBe(false);
  });
  it("sends nothing when the secret is not configured", async () => {
    vi.stubEnv("INTERNAL_API_SECRET", "");
    const fetchMock = ok();
    vi.stubGlobal("fetch", fetchMock);
    await apiFetch("/products", { internalCaller: true });
    expect(sent(fetchMock).has("x-internal-caller")).toBe(false);
  });
  it("is not sent without the option, nor together with forwardedFor, and a caller-supplied header is stripped", async () => {
    vi.stubEnv("INTERNAL_API_SECRET", "test-only-internal-secret-0000000000");
    const plain = ok();
    vi.stubGlobal("fetch", plain);
    await apiFetch("/cart", { headers: { "x-internal-caller": "forged" } });
    expect(sent(plain).has("x-internal-caller")).toBe(false);
    const visitor = ok();
    vi.stubGlobal("fetch", visitor);
    await apiFetch("/products", { internalCaller: true, forwardedFor: "203.0.113.9" });
    expect(sent(visitor).has("x-internal-caller")).toBe(false);
    expect(sent(visitor).get("x-forwarded-for")).toBe("203.0.113.9");
  });
});
