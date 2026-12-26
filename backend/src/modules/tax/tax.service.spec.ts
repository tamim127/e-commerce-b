import { percentToBps, policyFromRates, type TaxRateRow } from "./tax.service";

describe("tax policy", () => {
  const row = (r: Partial<TaxRateRow>): TaxRateRow => ({
    code: "VAT",
    ratePercent: "0",
    inclusive: true,
    isActive: true,
    notes: null,
    ...r,
  });

  it("defaults to 0 % and unconfirmed when no rate is active", () => {
    expect(policyFromRates([])).toEqual({ rateBps: 0, inclusive: true, confirmed: false, codes: [] });
    expect(policyFromRates([row({ isActive: false, ratePercent: "15" })]).rateBps).toBe(0);
  });

  it("converts percent to basis points and sums active rates", () => {
    expect(percentToBps("15.0000")).toBe(1500);
    expect(percentToBps("7.5")).toBe(750);
    expect(() => percentToBps("abc")).toThrow(RangeError);
    expect(() => percentToBps("101")).toThrow(RangeError);
    expect(policyFromRates([row({ ratePercent: "5", notes: "UNCONFIRMED: placeholder" }), row({ code: "X", ratePercent: "2.5" })])).toEqual(
      {
        rateBps: 750,
        inclusive: true,
        confirmed: false,
        codes: ["VAT", "X"],
      },
    );
    expect(policyFromRates([row({ ratePercent: "15", inclusive: false })])).toMatchObject({
      rateBps: 1500,
      inclusive: false,
      confirmed: true,
    });
  });

  it("refuses mixed inclusive/exclusive configuration", () => {
    expect(() => policyFromRates([row({}), row({ code: "B", inclusive: false })])).toThrow(RangeError);
  });
});
