import { afterEach, describe, expect, it, vi } from "vitest";
import { BD_PHONE, bdPhone, normalizePhone } from "@/lib/checkout";
import { mapDummyProduct } from "@/services/remote/dummyjson";

describe("phone normalisation (BUG-029)", () => {
  it.each([
    ["01712345678", "01712345678"],
    ["+8801712345678", "01712345678"],
    ["8801712345678", "01712345678"],
    ["017 1234-5678", "01712345678"],
    ["০১৭১২৩৪৫৬৭৮", "01712345678"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
    expect(BD_PHONE.test(normalizePhone(input))).toBe(true);
  });
  it("rejects numbers that are not Bangladeshi mobiles", () => {
    const schema = bdPhone("bad");
    for (const bad of ["", "12345", "01212345678", "0171234567", "abcdefghijk", "+8801712"]) {
      expect(schema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("feed mapper resilience (BUG-035)", () => {
  it("does not throw on records with missing fields", () => {
    const broken = [{}, { id: 1 }, { id: 2, title: "x" }, { id: 3, title: "x", price: "NaN", category: null }];
    for (const raw of broken) {
      expect(() => mapDummyProduct(raw as never)).not.toThrow();
    }
  });
});

describe("app mode", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });
  it("defaults to demo and only switches on an exact production value", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_MODE", "");
    expect((await import("@/config/app-mode")).APP_MODE).toBe("demo");
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_APP_MODE", "production");
    expect((await import("@/config/app-mode")).IS_DEMO).toBe(false);
  });
  it("backend services refuse to fake success in production", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_MODE", "production");
    const svc = await import("@/services/backend.service");
    await expect(svc.loginRequest({ email: "a@b.c", password: "x" } as never)).rejects.toBeInstanceOf(svc.BackendUnavailableError);
    await expect(svc.newsletterRequest("a@b.c" as never)).rejects.toBeInstanceOf(svc.BackendUnavailableError);
  });
  it("production catalogue is empty (never sample data) when no API is configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_MODE", "production");
    vi.stubEnv("API_BASE_URL", "");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { getAllProducts } = await import("@/services/catalog.service");
    expect(await getAllProducts()).toEqual([]);
    expect(spy).toHaveBeenCalled();
  });
});

describe("offline-aware error messages (BUG-039)", () => {
  it("reports a lost connection instead of a generic failure", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    const { errorMessage, OFFLINE_MESSAGE } = await import("@/services/backend.service");
    expect(errorMessage(new Error("Failed to fetch"))).toBe(OFFLINE_MESSAGE);
    vi.unstubAllGlobals();
  });
});

describe("legacy storage migration", () => {
  it("moves state saved under the old key names without overwriting newer data", async () => {
    const data: Record<string, string> = { "bajarplus-cart": "OLD_CART", "bajarplus-wishlist": "OLD_WL", "kroybela-wishlist": "NEW_WL" };
    vi.stubGlobal("localStorage", { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v), removeItem: (k: string) => void delete data[k] });
    vi.resetModules();
    await import("@/stores/storage-keys");
    expect(data["kroybela-cart"]).toBe("OLD_CART");
    expect(data["kroybela-wishlist"]).toBe("NEW_WL");
    expect(data["bajarplus-cart"]).toBeUndefined();
    expect(data["bajarplus-wishlist"]).toBeUndefined();
    vi.unstubAllGlobals();
  });
});

describe("order and tracking contracts", () => {
  it("production mode never fabricates an order or a tracking result", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_MODE", "production");
    vi.resetModules();
    const svc = await import("@/services/backend.service");
    await expect(svc.orderRequest({ customerId: "guest", values: {} as never, couponCode: null, lines: [] })).rejects.toBeInstanceOf(svc.BackendUnavailableError);
    await expect(svc.trackOrderRequest({ orderNumber: "BP-261201-1001", phone: "01712345678" })).rejects.toBeInstanceOf(svc.BackendUnavailableError);
  });

  it("demo mode tracks only orders that exist in this browser", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_MODE", "demo");
    vi.resetModules();
    const svc = await import("@/services/backend.service");
    expect(await svc.trackOrderRequest({ orderNumber: "NO-SUCH-ORDER", phone: "01700000000" })).toBeNull();
  });

  it("production mode has no coupons (discount rules must come from the backend)", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_MODE", "production");
    vi.resetModules();
    const { evaluateCoupon } = await import("@/lib/coupons");
    expect(evaluateCoupon("BAJAR10", 5000, new Date("2026-12-10T00:00:00+06:00")).ok).toBe(false);
  });
});

describe("blocked storage (private mode / privacy settings)", () => {
  it("importing the stores never throws when localStorage access throws", async () => {
    vi.stubGlobal("localStorage", undefined);
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new DOMException("denied", "SecurityError"); } });
    vi.resetModules();
    await expect(import("@/stores/storage-keys")).resolves.toBeDefined();
    delete (globalThis as { localStorage?: unknown }).localStorage;
    vi.unstubAllGlobals();
  });
});

describe("mapper rejects records that cannot be sold safely", () => {
  it("skips zero, negative, missing and non-finite prices", () => {
    const ok = { id: 1, title: "Item", category: "beauty", price: 10, images: ["x"], thumbnail: "x" };
    expect(mapDummyProduct(ok as never)).not.toBeNull();
    for (const price of [0, -5, undefined, Number.NaN, Number.POSITIVE_INFINITY, "10"]) {
      expect(mapDummyProduct({ ...ok, price } as never)).toBeNull();
    }
  });
});

describe("Bangla date formatting (LANG-018)", () => {
  it("uses Bengali digits and a Bangla part of the day, never AM/PM", async () => {
    const { formatDateBn } = await import("@/lib/date");
    const text = formatDateBn("2026-12-22T10:58:00Z"); // 16:58 in Dhaka
    expect(text).toContain("বিকাল");
    expect(text).toMatch(/৪:৫৮/);
    expect(text).not.toMatch(/AM|PM|[0-9]/);
    expect(formatDateBn("2026-12-22T18:30:00Z")).toContain("রাত"); // 00:30
    expect(formatDateBn("2026-12-22T06:00:00Z")).toContain("দুপুর"); // 12:00
  });
});
