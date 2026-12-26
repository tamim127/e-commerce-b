import { computeTotals, lineTotalPaisa, paisaToDecimalString, paisaToTaka, percentOf, toPaisa } from "./totals";

describe("money conversion", () => {
  it("parses decimals without float drift", () => {
    expect(toPaisa("0.1")).toBe(10);
    expect(toPaisa("19.99")).toBe(1999);
    expect(toPaisa("1500")).toBe(150000);
    expect(toPaisa(0.1 + 0.2)).toBe(30);
    expect(toPaisa({ toString: () => "12.50" })).toBe(1250);
    expect(toPaisa("-3.05")).toBe(-305);
    expect(toPaisa("1.500")).toBe(150);
  });

  it("rejects non-money input", () => {
    expect(() => toPaisa("abc")).toThrow(RangeError);
    expect(() => toPaisa("1.234")).toThrow(RangeError);
    expect(() => toPaisa("1e5")).toThrow(RangeError);
  });

  it("formats paisa", () => {
    expect(paisaToTaka(1999)).toBe(19.99);
    expect(paisaToDecimalString(1999)).toBe("19.99");
    expect(paisaToDecimalString(5)).toBe("0.05");
    expect(paisaToDecimalString(-305)).toBe("-3.05");
    expect(() => paisaToTaka(1.5)).toThrow(RangeError);
  });

  it("rounds percentages to the nearest paisa", () => {
    expect(percentOf(1000, 750)).toBe(75);
    expect(percentOf(333, 1000)).toBe(33);
    expect(percentOf(335, 1000)).toBe(34);
    expect(() => percentOf(100, -1)).toThrow(RangeError);
  });
});

describe("computeTotals", () => {
  const lines = [
    { unitPricePaisa: 45000, quantity: 2 },
    { unitPricePaisa: 12050, quantity: 1 },
  ];

  it("sums lines, subtracts discount, adds shipping (tax 0 default)", () => {
    expect(computeTotals({ lines, discountPaisa: 5000, shippingPaisa: 6000, taxRateBps: 0, taxInclusive: true })).toEqual({
      subtotalPaisa: 102050,
      discountPaisa: 5000,
      shippingPaisa: 6000,
      taxPaisa: 0,
      totalPaisa: 103050,
    });
  });

  it("caps the discount at the subtotal and floors it at 0", () => {
    expect(computeTotals({ lines, discountPaisa: 999999, shippingPaisa: 0, taxRateBps: 0, taxInclusive: false }).totalPaisa).toBe(0);
    expect(computeTotals({ lines, discountPaisa: -10, shippingPaisa: 0, taxRateBps: 0, taxInclusive: false }).discountPaisa).toBe(0);
  });

  it("adds exclusive tax on the discounted subtotal", () => {
    const t = computeTotals({
      lines: [{ unitPricePaisa: 10000, quantity: 1 }],
      discountPaisa: 2000,
      shippingPaisa: 6000,
      taxRateBps: 1500,
      taxInclusive: false,
    });
    expect(t.taxPaisa).toBe(1200);
    expect(t.totalPaisa).toBe(8000 + 6000 + 1200);
  });

  it("reports inclusive tax without changing the total", () => {
    const t = computeTotals({
      lines: [{ unitPricePaisa: 11500, quantity: 1 }],
      discountPaisa: 0,
      shippingPaisa: 0,
      taxRateBps: 1500,
      taxInclusive: true,
    });
    expect(t.taxPaisa).toBe(1500);
    expect(t.totalPaisa).toBe(11500);
  });

  it("rejects invalid lines", () => {
    expect(() => lineTotalPaisa({ unitPricePaisa: 100, quantity: 0 })).toThrow(RangeError);
    expect(() => lineTotalPaisa({ unitPricePaisa: 100, quantity: 1.5 })).toThrow(RangeError);
    expect(() => lineTotalPaisa({ unitPricePaisa: -1, quantity: 1 })).toThrow(RangeError);
    expect(() => computeTotals({ lines, discountPaisa: 0, shippingPaisa: -1, taxRateBps: 0, taxInclusive: false })).toThrow(RangeError);
  });
});
