import { csvCell, mapPrismaError, toCsv, toTaka, paging } from "./admin-common";
import { dhakaDay, dhakaDayRange, dhakaStartOfDay, fillTrend, pctChange } from "./dashboard.metrics";

describe("dashboard.metrics", () => {
  it("dhakaDay uses UTC+6", () => {
    expect(dhakaDay(new Date("2026-12-22T17:59:59Z"))).toBe("2026-12-22");
    expect(dhakaDay(new Date("2026-12-22T18:00:00Z"))).toBe("2026-12-23");
  });

  it("dhakaStartOfDay returns Dhaka midnight as UTC", () => {
    const now = new Date("2026-12-23T03:00:00Z"); // 09:00 in Dhaka
    expect(dhakaStartOfDay(now).toISOString()).toBe("2026-12-22T18:00:00.000Z");
    expect(dhakaStartOfDay(now, 6).toISOString()).toBe("2026-12-16T18:00:00.000Z");
  });

  it("dhakaDayRange lists consecutive days, oldest first", () => {
    const range = dhakaDayRange(new Date("2026-12-23T03:00:00Z"), 7);
    expect(range).toEqual(["2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"]);
    expect(dhakaDayRange(new Date("2026-03-01T03:00:00Z"), 2)).toEqual(["2026-02-28", "2026-03-01"]);
  });

  it("fillTrend zero-fills and nets refunds", () => {
    const pts = fillTrend(["2026-12-21", "2026-12-22"], [{ day: "2026-12-22", orders: 3, gross: 1500.5, refunded: 200.25 }]);
    expect(pts).toEqual([
      { date: "2026-12-21", orders: 0, revenue: 0 },
      { date: "2026-12-22", orders: 3, revenue: 1300.25 },
    ]);
  });
});

describe("pctChange", () => {
  it("returns the rounded percent change, or null without a base", () => {
    expect(pctChange(150, 100)).toBe(50);
    expect(pctChange(50, 100)).toBe(-50);
    expect(pctChange(1, 3)).toBe(-66.7);
    expect(pctChange(10, 0)).toBeNull();
    expect(pctChange(0, 0)).toBeNull();
  });
});

describe("admin-common", () => {
  it("paging defaults and offsets", () => {
    expect(paging({})).toEqual({ page: 1, pageSize: 20, skip: 0, take: 20 });
    expect(paging({ page: 3, pageSize: 10 })).toEqual({ page: 3, pageSize: 10, skip: 20, take: 10 });
  });

  it("toTaka handles Decimal-like values and null", () => {
    expect(toTaka({ toString: () => "1234.567" })).toBe(1234.57);
    expect(toTaka(null)).toBe(0);
    expect(toTaka("abc")).toBe(0);
  });

  it("csvCell quotes and neutralises formulas", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell(null)).toBe("");
    expect(toCsv(["h1", "h2"], [["x", 1]])).toBe("h1,h2\r\nx,1\r\n");
  });

  it("mapPrismaError maps P2002 to 409 with a field error and P2025 to 404", () => {
    expect(() => mapPrismaError({ code: "P2002" }, { uniqueField: "slug" })).toThrow(
      expect.objectContaining({ code: "CONFLICT", fieldErrors: expect.objectContaining({ slug: expect.any(String) }) }),
    );
    expect(() => mapPrismaError({ code: "P2025" })).toThrow(expect.objectContaining({ code: "NOT_FOUND" }));
    const other = new Error("boom");
    expect(() => mapPrismaError(other)).toThrow(other);
  });
});
