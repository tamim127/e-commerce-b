import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { generateToken, hashToken, isPlausibleToken, safeEqual } from "./crypto.util";
import { ChangePasswordDto, LoginDto, RegisterDto } from "./dto/auth.dto";
import { checkOrigin, parseAllowedOrigins } from "./origin.util";
import { burnPasswordVerification, hashPassword, passwordPolicyError, strongPasswordError, verifyPassword } from "./password.util";
import { hasAllPermissions, isAssignablePermission, permissionMatches } from "./permissions.util";
import { maskPhone, normalizePhone } from "./phone.util";
import { MemoryFixedWindowLimiter } from "./rate-limiter";
import { AuthEventsService } from "./auth-events.service";
import { buildAuthConfig, loadAuthConfig } from "./auth.config";

describe("crypto.util", () => {
  it("generates unique base64url tokens of 43 chars", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
    expect(isPlausibleToken(a)).toBe(true);
  });
  it("hashes tokens with SHA-256 hex, deterministically", () => {
    expect(hashToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hashToken("abc")).toHaveLength(64);
  });
  it("rejects implausible tokens", () => {
    for (const t of ["", "short", "has space in it aaaaaaaaaaaa", "x".repeat(201), 42, null, undefined])
      expect(isPlausibleToken(t)).toBe(false);
  });
  it("compares in constant time and handles different lengths", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("password.util", () => {
  it("hashes with argon2id and verifies", async () => {
    const h = await hashPassword("secret123");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(h).not.toContain("secret123");
    await expect(verifyPassword(h, "secret123")).resolves.toBe(true);
    await expect(verifyPassword(h, "secret124")).resolves.toBe(false);
  });
  it("returns false (not throw) for a malformed hash", async () => {
    await expect(verifyPassword("not-a-hash", "x")).resolves.toBe(false);
  });
  it("burns a verification for unknown users", async () => {
    await expect(burnPasswordVerification("whatever1")).resolves.toBeUndefined();
  });
  it.each([
    ["abc12345", null],
    ["short1", "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে"],
    ["abcdefgh", expect.stringContaining("অক্ষর ও সংখ্যা")],
    ["12345678", expect.stringContaining("অক্ষর ও সংখ্যা")],
    [" abc12345", expect.stringContaining("ফাঁকা")],
    ["a1".repeat(65), "পাসওয়ার্ডটি অনেক লম্বা"],
    [undefined, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে"],
  ])("policy %p", (pw, expected) => {
    expect(passwordPolicyError(pw)).toEqual(expected);
  });
  it("strong policy for admin CLI", () => {
    expect(strongPasswordError("Short1!")).toMatch(/12/);
    expect(strongPasswordError("alllowercase1!x")).toMatch(/upper/);
    expect(strongPasswordError("Password123!!")).toMatch(/common/);
    expect(strongPasswordError("Kroy-Bela#2026x")).toBeNull();
  });
});

describe("permissions.util", () => {
  it("matches exact, wildcard and resource wildcard", () => {
    expect(permissionMatches("*", "orders:write")).toBe(true);
    expect(permissionMatches("orders:write", "orders:write")).toBe(true);
    expect(permissionMatches("orders:*", "orders:refund")).toBe(true);
    expect(permissionMatches("orders:*", "ordersx:read")).toBe(false);
    expect(permissionMatches("orders:read", "orders:write")).toBe(false);
  });
  it("requires every permission", () => {
    expect(hasAllPermissions(["orders:read"], [])).toBe(true);
    expect(hasAllPermissions(["orders:read"], ["orders:read", "orders:write"])).toBe(false);
    expect(hasAllPermissions(["orders:read", "orders:write"], ["orders:read", "orders:write"])).toBe(true);
    expect(hasAllPermissions([], ["orders:read"])).toBe(false);
    expect(hasAllPermissions(["orders:read"], ["*"])).toBe(false);
    expect(hasAllPermissions(["*"], ["*"])).toBe(true);
  });
  it("knows assignable permission keys", () => {
    expect(isAssignablePermission("*")).toBe(true);
    expect(isAssignablePermission("orders:read")).toBe(true);
    expect(isAssignablePermission("orders:*")).toBe(true);
    expect(isAssignablePermission("nuke:*")).toBe(false);
    expect(isAssignablePermission("orders:destroy")).toBe(false);
  });
});

describe("origin.util (CSRF)", () => {
  const allowedOrigins = parseAllowedOrigins("http://localhost:3000, https://shop.example.test/");
  const base = { allowedOrigins, hasSessionCookie: true };
  it("parses and normalises allowed origins", () => {
    expect(allowedOrigins).toEqual(["http://localhost:3000", "https://shop.example.test"]);
  });
  it("never checks safe methods", () => {
    expect(checkOrigin({ ...base, method: "GET", origin: "https://evil.test" })).toBe("allow");
    expect(checkOrigin({ ...base, method: "HEAD" })).toBe("allow");
  });
  it("allows a matching Origin and rejects others", () => {
    expect(checkOrigin({ ...base, method: "POST", origin: "http://localhost:3000" })).toBe("allow");
    expect(checkOrigin({ ...base, method: "POST", origin: "HTTPS://SHOP.EXAMPLE.TEST" })).toBe("allow");
    expect(checkOrigin({ ...base, method: "POST", origin: "http://localhost:3001" })).toBe("deny");
    expect(checkOrigin({ ...base, method: "DELETE", origin: "https://evil.test" })).toBe("deny");
    expect(checkOrigin({ ...base, method: "POST", origin: "null" })).toBe("deny");
  });
  it("falls back to Referer", () => {
    expect(checkOrigin({ ...base, method: "POST", referer: "http://localhost:3000/checkout?x=1" })).toBe("allow");
    expect(checkOrigin({ ...base, method: "POST", referer: "https://evil.test/http://localhost:3000" })).toBe("deny");
    expect(checkOrigin({ ...base, method: "POST", referer: "not a url" })).toBe("deny");
  });
  it("Origin wins over Referer", () => {
    expect(checkOrigin({ ...base, method: "POST", origin: "https://evil.test", referer: "http://localhost:3000/" })).toBe("deny");
  });
  it("without Origin and Referer: allowed only without a session cookie (server-to-server)", () => {
    expect(checkOrigin({ allowedOrigins, method: "POST", hasSessionCookie: false })).toBe("allow");
    expect(checkOrigin({ allowedOrigins, method: "POST", hasSessionCookie: true })).toBe("deny");
  });
});

describe("phone.util", () => {
  it.each([
    ["01712345678", "01712345678"],
    ["+8801712345678", "01712345678"],
    ["8801712345678", "01712345678"],
    ["০১৭১২-৩৪৫ ৬৭৮", "01712345678"],
    [" (017) 1234.5678 ", "01712345678"],
  ])("normalises %p", (raw, expected) => expect(normalizePhone(raw)).toBe(expected));
  it("masks", () => {
    expect(maskPhone("01712345678")).toBe("017*****678");
    expect(maskPhone(null)).toBeNull();
  });
});

describe("MemoryFixedWindowLimiter", () => {
  it("allows `limit` hits per window then reports seconds to wait", () => {
    let now = 1_000_000;
    const l = new MemoryFixedWindowLimiter(5, 60_000, () => now);
    for (let i = 0; i < 5; i++) expect(l.hit("k")).toBe(0);
    expect(l.hit("k")).toBe(60);
    expect(l.hit("other")).toBe(0);
    now += 30_000;
    expect(l.hit("k")).toBe(30);
    now += 30_001;
    expect(l.hit("k")).toBe(0);
  });
  it("consume throws 429 RATE_LIMITED with retryAfter", () => {
    const l = new MemoryFixedWindowLimiter(1, 60_000);
    l.consume("k");
    try {
      l.consume("k");
      throw new Error("expected throw");
    } catch (err) {
      expect((err as { getStatus(): number }).getStatus()).toBe(429);
      expect((err as { code: string }).code).toBe("RATE_LIMITED");
      expect((err as { details: { retryAfter: number } }).details.retryAfter).toBeGreaterThan(0);
    }
  });
  it("can be disabled", () => {
    const l = new MemoryFixedWindowLimiter(1, 60_000, Date.now, false);
    for (let i = 0; i < 10; i++) expect(l.hit("k")).toBe(0);
  });
});

describe("AuthEventsService", () => {
  it("awaits listeners in order, logs and counts failures without throwing", async () => {
    const svc = new AuthEventsService();
    const calls: string[] = [];
    const errorSpy = jest
      .spyOn((svc as unknown as { logger: { error: (...a: unknown[]) => void } }).logger, "error")
      .mockImplementation(() => undefined);
    svc.onLogin(async () => {
      await new Promise((r) => setTimeout(r, 5));
      calls.push("a");
    });
    svc.onLogin(async () => {
      throw new Error("merge failed");
    });
    const off = svc.onLogin(async () => {
      calls.push("c");
    });
    const event = { userId: "u1", req: {} as never, res: {} as never };
    await expect(svc.emitLogin(event)).resolves.toEqual({ failures: 1 });
    expect(calls).toEqual(["a", "c"]);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    off();
    await svc.emitLogin(event);
    expect(calls).toEqual(["a", "c", "a"]);
  });
});

describe("auth.config", () => {
  it("has the contract defaults", () => {
    const c = loadAuthConfig({ NODE_ENV: "development" });
    expect(c.sessionIdleMs).toBe(30 * 86_400_000);
    expect(c.sessionAbsoluteMs).toBe(90 * 86_400_000);
    expect(c.resetTokenTtlMs).toBe(30 * 60_000);
    expect(c.loginLimit).toBe(5);
    expect(c.cookieSecure).toBe(false);
    expect(loadAuthConfig({ NODE_ENV: "production" }).cookieSecure).toBe(true);
  });
  it("uses core config values", () => {
    const c = buildAuthConfig(
      {
        webOrigins: ["https://a.example.test"],
        cookieSecure: true,
        appUrl: "https://a.example.test/",
        throttle: { enabled: false, auth: { limit: 7, ttlMs: 30_000 } },
      },
      {},
    );
    expect(c.allowedOrigins).toEqual(["https://a.example.test"]);
    expect(c.webBaseUrl).toBe("https://a.example.test");
    expect(c.rateLimitEnabled).toBe(false);
    expect(c.loginLimit).toBe(7);
    expect(c.loginWindowMs).toBe(30_000);
    expect(loadAuthConfig({ THROTTLE_AUTH_LIMIT: "50" }).loginLimit).toBe(50);
  });
});

describe("auth DTOs", () => {
  async function errors<T extends object>(cls: new () => T, body: object) {
    const dto = plainToInstance(cls, body);
    const errs = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    return { dto, fields: Object.fromEntries(errs.map((e) => [e.property, Object.values(e.constraints ?? {})[0]])) };
  }
  it("normalises register input", async () => {
    const { dto, fields } = await errors(RegisterDto, {
      fullName: "  রহিম  ",
      email: " Rahim@Example.TEST ",
      phone: "+880 1712-345678",
      password: "abc12345",
    });
    expect(fields).toEqual({});
    expect(dto.email).toBe("rahim@example.test");
    expect(dto.phone).toBe("01712345678");
    expect(dto.fullName).toBe("রহিম");
  });
  it("rejects bad register input with Bengali messages", async () => {
    const { fields } = await errors(RegisterDto, { fullName: "x", email: "bad", phone: "01212345678", password: "abcdefgh", extra: 1 });
    expect(Object.keys(fields).sort()).toEqual(["email", "extra", "fullName", "password", "phone"]);
    expect(fields.phone).toBe("সঠিক মোবাইল নম্বর লিখুন (01XXXXXXXXX)");
    expect(fields.password).toMatch(/অক্ষর ও সংখ্যা/);
  });
  it("login requires a non-empty password but no policy", async () => {
    expect((await errors(LoginDto, { email: "a@example.test", password: "x" })).fields).toEqual({});
    expect(Object.keys((await errors(LoginDto, { email: "a@example.test", password: "" })).fields)).toEqual(["password"]);
  });
  it("change password applies the policy to newPassword only", async () => {
    expect(Object.keys((await errors(ChangePasswordDto, { currentPassword: "old", newPassword: "short" })).fields)).toEqual([
      "newPassword",
    ]);
  });
});
