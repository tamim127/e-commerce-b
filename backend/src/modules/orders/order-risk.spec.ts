import { computeRiskFlags, isAddressIncomplete, parseThreshold, type RiskContext, type RiskOrderInput } from "./order-risk";

const H = 60 * 60 * 1000;
const t0 = new Date("2026-12-20T12:00:00Z").getTime();
const addr = { division: "ঢাকা", district: "ঢাকা", upazila: "ধানমন্ডি", addressLine: "বাড়ি ১২, রোড ৫, ধানমন্ডি" };

const order = (over: Partial<RiskOrderInput> = {}): RiskOrderInput => ({
  id: "o-now",
  customerPhone: "01712345678",
  userId: null,
  placedAt: new Date(t0),
  grandTotalPaisa: 100_000,
  requiresAddress: true,
  shippingAddress: addr,
  ...over,
});

const ctx = (over: Partial<RiskContext> = {}): RiskContext => ({
  recentByPhone: [],
  cancelledByPhone: [],
  firstByPhone: new Map([["01712345678", new Date(t0 - 100 * H)]]),
  firstByUser: new Map(),
  highValueThresholdPaisa: 1_000_000,
  ...over,
});

const codes = (o: RiskOrderInput, c: RiskContext) => computeRiskFlags(o, c).map((f) => f.code);

describe("order risk flags (#19)", () => {
  it("no flags for an ordinary repeat customer", () => {
    expect(computeRiskFlags(order(), ctx())).toEqual([]);
  });

  it("REPEAT_PHONE_24H: >= 3 orders from the phone in the trailing 24 h (this one included)", () => {
    const p = "01712345678";
    const two = [
      { id: "a", customerPhone: p, placedAt: new Date(t0 - 2 * H) },
      { id: "o-now", customerPhone: p, placedAt: new Date(t0) },
    ];
    expect(codes(order(), ctx({ recentByPhone: two }))).toEqual([]);
    const three = [...two, { id: "b", customerPhone: p, placedAt: new Date(t0 - 23 * H) }];
    const f = computeRiskFlags(order(), ctx({ recentByPhone: three }));
    expect(f).toEqual([{ code: "REPEAT_PHONE_24H", label: "২৪ ঘণ্টায় একই ফোন থেকে ৩টি অর্ডার", count: 3 }]);
    // Outside the window, later orders and other phones do not count.
    const noise = [
      ...two,
      { id: "c", customerPhone: p, placedAt: new Date(t0 - 25 * H) },
      { id: "d", customerPhone: p, placedAt: new Date(t0 + H) },
      { id: "e", customerPhone: "01811111111", placedAt: new Date(t0 - H) },
    ];
    expect(codes(order(), ctx({ recentByPhone: noise }))).toEqual([]);
  });

  it("PRIOR_CANCELLED_OR_RETURNED counts earlier cancelled/returned orders of the phone, not itself", () => {
    const cancelled = [
      { id: "x", customerPhone: "01712345678", placedAt: new Date(t0 - 50 * H) },
      { id: "y", customerPhone: "01712345678", placedAt: new Date(t0 - 10 * H) },
      { id: "o-now", customerPhone: "01712345678", placedAt: new Date(t0) },
      { id: "z", customerPhone: "01712345678", placedAt: new Date(t0 + H) },
    ];
    expect(computeRiskFlags(order(), ctx({ cancelledByPhone: cancelled }))).toEqual([
      { code: "PRIOR_CANCELLED_OR_RETURNED", label: "এই ফোনের আগের ২টি অর্ডার বাতিল/ফেরত", count: 2 },
    ]);
  });

  it("HIGH_VALUE_NEW_CUSTOMER: first order (by phone and by account) above the threshold", () => {
    const first = ctx({ firstByPhone: new Map([["01712345678", new Date(t0)]]) });
    expect(codes(order({ grandTotalPaisa: 1_000_001 }), first)).toEqual(["HIGH_VALUE_NEW_CUSTOMER"]);
    expect(codes(order({ grandTotalPaisa: 1_000_000 }), first)).toEqual([]); // at the threshold: not above
    expect(codes(order({ grandTotalPaisa: 2_000_000 }), ctx())).toEqual([]); // phone ordered before
    const userBefore = ctx({
      firstByPhone: new Map([["01712345678", new Date(t0)]]),
      firstByUser: new Map([["u1", new Date(t0 - H)]]),
    });
    expect(codes(order({ grandTotalPaisa: 2_000_000, userId: "u1" }), userBefore)).toEqual([]); // account ordered before
    expect(codes(order({ grandTotalPaisa: 2_000_000 }), ctx({ firstByPhone: new Map() }))).toEqual(["HIGH_VALUE_NEW_CUSTOMER"]);
  });

  it("ADDRESS_INCOMPLETE only when the shipping method needs an address", () => {
    expect(isAddressIncomplete({ requiresAddress: true, shippingAddress: null })).toBe(true);
    expect(isAddressIncomplete({ requiresAddress: false, shippingAddress: null })).toBe(false);
    expect(isAddressIncomplete({ requiresAddress: true, shippingAddress: { ...addr, addressLine: "ঢাকা" } })).toBe(true);
    expect(isAddressIncomplete({ requiresAddress: true, shippingAddress: { ...addr, addressLine: "ধানমন্ডিতেবাসা" } })).toBe(true);
    expect(isAddressIncomplete({ requiresAddress: true, shippingAddress: { ...addr, upazila: " " } })).toBe(true);
    expect(isAddressIncomplete({ requiresAddress: true, shippingAddress: addr })).toBe(false);
    expect(codes(order({ shippingAddress: null }), ctx())).toEqual(["ADDRESS_INCOMPLETE"]);
  });

  it("threshold setting: number or numeric string, else default 10000", () => {
    expect(parseThreshold(5000)).toBe(5000);
    expect(parseThreshold("7500")).toBe(7500);
    expect(parseThreshold("")).toBe(10000);
    expect(parseThreshold("abc")).toBe(10000);
    expect(parseThreshold(-5)).toBe(10000);
    expect(parseThreshold(undefined)).toBe(10000);
  });
});
