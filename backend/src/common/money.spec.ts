import {
  addPaisa,
  allocatePaisa,
  clampPaisa,
  MoneyError,
  multiplyPaisa,
  percentOf,
  subtractPaisa,
  takaJson,
  toDecimalString,
  toPaisa,
  toTaka,
} from "./money";

describe("money", () => {
  describe("toPaisa", () => {
    it.each([
      ["199", 19900],
      ["199.5", 19950],
      ["199.50", 19950],
      ["0.01", 1],
      ["-12.34", -1234],
      ["0", 0],
    ])("string %s -> %d", (input, expected) => expect(toPaisa(input)).toBe(expected));

    it("accepts Decimal-like objects", () => {
      expect(toPaisa({ toString: () => "1250.75" })).toBe(125075);
    });

    it("accepts numbers with float noise", () => {
      expect(toPaisa(19.99)).toBe(1999);
      expect(toPaisa(0.1 + 0.2)).toBe(30);
      expect(toPaisa(1_000_000)).toBe(100_000_000);
    });

    it.each(["1.234", "abc", "", "1e5", "1,000"])("rejects %p", (input) => expect(() => toPaisa(input)).toThrow(MoneyError));
    it("rejects numbers with > 2 decimals and non-finite", () => {
      expect(() => toPaisa(1.234)).toThrow(MoneyError);
      expect(() => toPaisa(Number.NaN)).toThrow(MoneyError);
      expect(() => toPaisa(Infinity)).toThrow(MoneyError);
    });
  });

  it("toTaka / toDecimalString / takaJson", () => {
    expect(toTaka(19950)).toBe(199.5);
    expect(toDecimalString(19950)).toBe("199.50");
    expect(toDecimalString(5)).toBe("0.05");
    expect(toDecimalString(-105)).toBe("-1.05");
    expect(takaJson("1200.10")).toBe(1200.1);
  });

  it("add / subtract / multiply", () => {
    expect(addPaisa(1999, 1, 100)).toBe(2100);
    expect(addPaisa()).toBe(0);
    expect(subtractPaisa(1000, 1500)).toBe(-500);
    expect(multiplyPaisa(1999, 3)).toBe(5997);
    expect(() => multiplyPaisa(100, 1.5)).toThrow(MoneyError);
    expect(() => multiplyPaisa(100, -1)).toThrow(MoneyError);
    expect(() => addPaisa(1.5)).toThrow(MoneyError);
  });

  describe("percentOf (half-up, away from zero)", () => {
    it.each([
      [1999, 10, 200], // 199.9 -> 200
      [5, 10, 1], // 0.5 -> 1
      [4, 10, 0], // 0.4 -> 0
      [15, 10, 2], // 1.5 -> 2
      [25, 10, 3], // 2.5 -> 3 (not banker's)
      [10000, 12.5, 1250],
      [333, 7.25, 24], // 24.1425 -> 24
      [-5, 10, -1], // -0.5 -> -1
      [100000, 0, 0],
      [100000, 100, 100000],
    ])("%d paisa x %d%% = %d", (amount, pct, expected) => expect(percentOf(amount, pct)).toBe(expected));

    it("accepts string/Decimal percentages and rejects > 4 decimals", () => {
      expect(percentOf(10000, "15")).toBe(1500);
      expect(percentOf(10000, { toString: () => "2.5" })).toBe(250);
      expect(() => percentOf(100, "1.23456")).toThrow(MoneyError);
    });

    it("does not overflow on the largest Decimal(12,2) amount", () => {
      expect(percentOf(999_999_999_999, 100)).toBe(999_999_999_999);
    });
  });

  it("clampPaisa", () => {
    expect(clampPaisa(-5, 100)).toBe(0);
    expect(clampPaisa(500, 100)).toBe(100);
    expect(clampPaisa(50, 100)).toBe(50);
  });

  describe("allocatePaisa", () => {
    it("sums exactly to the total", () => {
      const parts = allocatePaisa(100, [1, 1, 1]);
      expect(parts).toEqual([34, 33, 33]);
      expect(parts.reduce((a, b) => a + b)).toBe(100);
    });
    it("is proportional", () => {
      expect(allocatePaisa(1000, [3000, 1000])).toEqual([750, 250]);
    });
    it("handles negative totals, zero weights and empty input", () => {
      expect(allocatePaisa(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
      expect(allocatePaisa(50, [0, 0])).toEqual([50, 0]);
      expect(allocatePaisa(50, [])).toEqual([]);
      expect(() => allocatePaisa(50, [1.5])).toThrow(MoneyError);
    });
  });
});
