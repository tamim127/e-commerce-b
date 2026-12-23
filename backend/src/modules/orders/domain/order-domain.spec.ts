import {
  ORDER_STATUSES,
  allowedOrderTransitions,
  canTransitionOrder,
  initialOrderStatus,
  isOrderCancellable,
  isOrderStatus,
  isTerminalOrderStatus,
} from "./order-state-machine";
import {
  ORDER_NUMBER_PATTERN,
  dhakaDateStamp,
  generateOrderNumber,
  normalizeOrderNumber,
  normalizeOrderNumberPrefix,
  withUniqueOrderNumber,
} from "./order-number";
import { canonicalJson, maskName, maskPhone, newAccessToken, normalizeBdPhone, requestHash, safeEqualHex, sha256Hex } from "./security";

describe("order state machine", () => {
  it("allows the documented happy path", () => {
    expect(canTransitionOrder("PENDING_PAYMENT", "CONFIRMED")).toBe(true);
    expect(canTransitionOrder("CONFIRMED", "PROCESSING")).toBe(true);
    expect(canTransitionOrder("PROCESSING", "SHIPPED")).toBe(true);
    expect(canTransitionOrder("SHIPPED", "DELIVERED")).toBe(true);
    expect(canTransitionOrder("DELIVERED", "RETURNED")).toBe(true);
  });

  it("allows cancel only before SHIPPED", () => {
    for (const s of ["PENDING_PAYMENT", "CONFIRMED", "PROCESSING"] as const) {
      expect(canTransitionOrder(s, "CANCELLED")).toBe(true);
      expect(isOrderCancellable(s)).toBe(true);
    }
    for (const s of ["SHIPPED", "DELIVERED", "CANCELLED", "RETURNED"] as const) {
      expect(canTransitionOrder(s, "CANCELLED")).toBe(false);
      expect(isOrderCancellable(s)).toBe(false);
    }
  });

  it("rejects skips, backwards moves and self transitions", () => {
    expect(canTransitionOrder("CONFIRMED", "SHIPPED")).toBe(false);
    expect(canTransitionOrder("PENDING_PAYMENT", "PROCESSING")).toBe(false);
    expect(canTransitionOrder("SHIPPED", "PROCESSING")).toBe(false);
    expect(canTransitionOrder("DELIVERED", "CANCELLED")).toBe(false);
    for (const s of ORDER_STATUSES) expect(canTransitionOrder(s, s)).toBe(false);
  });

  it("treats CANCELLED and RETURNED as terminal", () => {
    expect(isTerminalOrderStatus("CANCELLED")).toBe(true);
    expect(isTerminalOrderStatus("RETURNED")).toBe(true);
    expect(allowedOrderTransitions("CANCELLED")).toEqual([]);
    expect(isTerminalOrderStatus("SHIPPED")).toBe(false);
  });

  it("starts COD orders CONFIRMED and prepaid orders PENDING_PAYMENT", () => {
    expect(initialOrderStatus("COD")).toBe("CONFIRMED");
    expect(initialOrderStatus("SANDBOX")).toBe("PENDING_PAYMENT");
    expect(initialOrderStatus("STRIPE")).toBe("PENDING_PAYMENT");
  });

  it("validates status strings", () => {
    expect(isOrderStatus("SHIPPED")).toBe(true);
    expect(isOrderStatus("shipped")).toBe(false);
    expect(isOrderStatus(3)).toBe(false);
  });
});

describe("order number", () => {
  const at = new Date("2026-12-23T10:00:00Z");

  it("uses the Asia/Dhaka date", () => {
    expect(dhakaDateStamp(new Date("2026-12-23T17:59:59Z"))).toBe("261223");
    expect(dhakaDateStamp(new Date("2026-12-23T18:00:00Z"))).toBe("261224");
  });

  it("matches KB-YYMMDD-XXXXXX with an unambiguous alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const n = generateOrderNumber(at);
      expect(n).toMatch(ORDER_NUMBER_PATTERN);
      expect(n.startsWith("KB-261223-")).toBe(true);
      expect(n.slice(10)).not.toMatch(/[01OILU]/);
    }
  });

  it("is deterministic with an injected random source", () => {
    expect(generateOrderNumber(at, "kb", () => 0)).toBe("KB-261223-222222");
  });

  it("validates the prefix", () => {
    expect(normalizeOrderNumberPrefix(undefined)).toBe("KB");
    expect(normalizeOrderNumberPrefix(" ab ")).toBe("AB");
    expect(() => normalizeOrderNumberPrefix("K-B")).toThrow(RangeError);
    expect(() => normalizeOrderNumberPrefix("TOOLONGX")).toThrow(RangeError);
  });

  it("normalises lookups", () => {
    expect(normalizeOrderNumber("  kb-261223-7qk2m9 ")).toBe("KB-261223-7QK2M9");
  });

  it("retries on collision and rethrows other errors", async () => {
    const seen: string[] = [];
    let i = 0;
    const make = () => `N${i++}`;
    const result = await withUniqueOrderNumber(
      make,
      async (n) => {
        seen.push(n);
        if (seen.length < 3) throw new Error("P2002");
        return n;
      },
      (e) => e instanceof Error && e.message === "P2002",
    );
    expect(result).toBe("N2");
    await expect(
      withUniqueOrderNumber(
        make,
        async () => Promise.reject(new Error("boom")),
        () => false,
      ),
    ).rejects.toThrow("boom");
    await expect(
      withUniqueOrderNumber(
        make,
        async () => Promise.reject(new Error("P2002")),
        () => true,
        2,
      ),
    ).rejects.toThrow("P2002");
  });
});

describe("security helpers", () => {
  it("canonical JSON ignores key order and undefined", () => {
    expect(canonicalJson({ b: 1, a: { d: [1, { y: 2, x: 1 }], c: undefined } })).toBe('{"a":{"d":[1,{"x":1,"y":2}]},"b":1}');
    expect(requestHash({ a: 1, b: 2 })).toBe(requestHash({ b: 2, a: 1 }));
    expect(requestHash({ a: 1 })).not.toBe(requestHash({ a: 2 }));
    expect(requestHash(undefined)).toBe(requestHash({}));
  });

  it("access tokens are random and only the hash is comparable", () => {
    const a = newAccessToken();
    const b = newAccessToken();
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toBe(sha256Hex(a.token));
    expect(safeEqualHex(a.hash, sha256Hex(a.token))).toBe(true);
    expect(safeEqualHex(a.hash, b.hash)).toBe(false);
    expect(safeEqualHex(a.hash, "")).toBe(false);
  });

  it("masks names (incl. Bengali) and phones", () => {
    expect(maskName("Rahim Uddin")).toBe("R**** U****");
    expect(maskName("  A ")).toBe("A*");
    expect(maskName("রহিম")).toBe("র***");
    expect(maskPhone("01712345678")).toBe("017*****678");
  });

  it("normalises Bangladeshi phones", () => {
    expect(normalizeBdPhone("+880 1712-345678")).toBe("01712345678");
    expect(normalizeBdPhone("০১৭১২৩৪৫৬৭৮")).toBe("01712345678");
    expect(normalizeBdPhone("8801712345678")).toBe("01712345678");
  });
});
