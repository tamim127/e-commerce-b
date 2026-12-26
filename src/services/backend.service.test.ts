import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* Server-side (node) production calls: API_INTERNAL_URL + mocked fetch. */
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_APP_MODE", "production");
  vi.stubEnv("API_INTERNAL_URL", "http://api.test");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const reply = (status: number, body?: unknown) => vi.fn().mockResolvedValue(new Response(body === undefined ? null : JSON.stringify(body), { status }));

describe("backend.service (production)", () => {
  it("logs in through the API and maps the session user", async () => {
    const fetchMock = reply(200, { id: "u1", fullName: "Test", email: "t@example.test", phone: "01700000000", emailVerified: false, roles: ["customer"], permissions: [] });
    vi.stubGlobal("fetch", fetchMock);
    const svc = await import("./backend.service");
    const user = await svc.loginRequest({ email: "t@example.test", password: "secret123" });
    expect(user).toMatchObject({ id: "u1", fullName: "Test", roles: ["customer"] });
    expect(fetchMock.mock.calls[0][0]).toBe("http://api.test/api/v1/auth/login");
  });
  it("propagates API validation errors with field errors", async () => {
    vi.stubGlobal("fetch", reply(409, { code: "EMAIL_TAKEN", message: "ইমেইলটি ব্যবহৃত", fieldErrors: { email: "ইমেইলটি ব্যবহৃত" } }));
    const svc = await import("./backend.service");
    const error = await svc.registerRequest({ fullName: "A B", email: "a@example.test", phone: "01700000000", password: "abc12345" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(svc.ApiError);
    expect(svc.errorMessage(error)).toBe("ইমেইলটি ব্যবহৃত");
  });
  it("turns an unreachable API into BackendUnavailableError", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const svc = await import("./backend.service");
    await expect(svc.contactRequest({ name: "a", email: "a@example.test", phone: "", subject: "x", message: "hello there" })).rejects.toBeInstanceOf(svc.BackendUnavailableError);
  });
  it("tracks orders and returns null for 404", async () => {
    vi.stubGlobal("fetch", reply(404, { code: "NOT_FOUND", message: "নেই" }));
    const svc = await import("./backend.service");
    expect(await svc.trackOrderRequest({ orderNumber: "kb-1", phone: "01700000000" })).toBeNull();
  });
  it("newsletter success only after the API accepted it", async () => {
    const fetchMock = reply(202, { status: "pending_confirmation" });
    vi.stubGlobal("fetch", fetchMock);
    const svc = await import("./backend.service");
    await expect(svc.newsletterRequest({ email: "n@example.test" })).resolves.toBeUndefined();
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({ email: "n@example.test", source: "storefront" });
  });
});
