import { dhakaDateLabel, endOfDhakaDay } from "./deals.service";

describe("today's deal calendar (Features v2 #14)", () => {
  it("ends the deal at 23:59:59.999 Asia/Dhaka, i.e. 17:59:59.999 UTC of the same day", () => {
    // 2026-12-24 10:00 Dhaka (04:00 UTC)
    const at = new Date("2026-12-24T04:00:00.000Z");
    expect(endOfDhakaDay(at).toISOString()).toBe("2026-12-24T17:59:59.999Z");
  });

  it("uses the Dhaka calendar day near midnight UTC", () => {
    // 2026-12-24 23:30 UTC is already 2026-12-25 05:30 in Dhaka
    const at = new Date("2026-12-24T23:30:00.000Z");
    expect(dhakaDateLabel(at)).toBe("2026-12-25");
    expect(endOfDhakaDay(at).toISOString()).toBe("2026-12-25T17:59:59.999Z");
  });
});
