import { describe, expect, it } from "vitest";
import { flashSaleStatus, secondsRemaining } from "@/lib/flash-sale";

const start = "2026-12-01T00:00:00+06:00";
const end = "2026-12-31T23:59:59+06:00";

describe("flashSaleStatus", () => {
  it("is none without dates and invalid with only a start", () => {
    expect(flashSaleStatus(undefined, undefined, Date.now())).toBe("none");
    expect(flashSaleStatus(start, undefined, Date.now())).toBe("invalid");
  });
  it("covers upcoming, active and ended", () => {
    expect(flashSaleStatus(start, end, new Date("2026-11-30T10:00:00+06:00").getTime())).toBe("upcoming");
    expect(flashSaleStatus(start, end, new Date("2026-12-15T10:00:00+06:00").getTime())).toBe("active");
    expect(flashSaleStatus(start, end, new Date("2027-01-01T00:00:30+06:00").getTime())).toBe("ended");
  });
  it("treats the exact end instant as ended and works across timezones", () => {
    expect(flashSaleStatus(start, end, new Date(end).getTime())).toBe("ended");
    expect(flashSaleStatus(start, end, new Date("2026-12-31T17:59:30Z").getTime())).toBe("active");
    expect(flashSaleStatus(start, end, new Date("2026-12-31T18:00:30Z").getTime())).toBe("ended");
  });
  it("flags unparsable or inverted windows", () => {
    expect(flashSaleStatus("nope", end, 0)).toBe("invalid");
    expect(flashSaleStatus(start, "nope", 0)).toBe("invalid");
    expect(flashSaleStatus(end, start, 0)).toBe("invalid");
  });
});

describe("secondsRemaining", () => {
  it("never goes negative and handles invalid dates", () => {
    expect(secondsRemaining(end, new Date(end).getTime() + 5000)).toBe(0);
    expect(secondsRemaining("nope", Date.now())).toBe(0);
    expect(secondsRemaining(end, new Date(end).getTime() - 90_000)).toBe(90);
  });
});
