import { describe, expect, it } from "vitest";
import { abandonedCartMessage, bdPhoneToIntl, codAmountOf, qrPath, riskFlagsOf, RISK_FLAG_LABELS, telHref, toAsciiDigits, validateDeal, whatsappHref } from "./v2";

describe("riskFlagsOf", () => {
  it("returns no flags when the field is absent (older API)", () => {
    expect(riskFlagsOf({})).toEqual([]);
    expect(riskFlagsOf(null)).toEqual([]);
  });

  it("keeps the server label (it carries the count) and falls back to the local label when empty", () => {
    const flags = riskFlagsOf({
      riskFlags: [
        { code: "REPEAT_PHONE_24H", label: "২৪ ঘণ্টায় একই ফোন থেকে ৪টি অর্ডার" },
        { code: "ADDRESS_INCOMPLETE", label: "" },
      ],
    });
    expect(flags[0]).toEqual({ code: "REPEAT_PHONE_24H", label: "২৪ ঘণ্টায় একই ফোন থেকে ৪টি অর্ডার" });
    expect(flags[1]).toEqual({ code: "ADDRESS_INCOMPLETE", label: RISK_FLAG_LABELS.ADDRESS_INCOMPLETE });
  });
});

describe("phone helpers", () => {
  it("converts Bangladeshi mobile numbers to international digits", () => {
    expect(bdPhoneToIntl("01712345678")).toBe("8801712345678");
    expect(bdPhoneToIntl("+8801712345678")).toBe("8801712345678");
    expect(bdPhoneToIntl("০১৭১২৩৪৫৬৭৮")).toBe("8801712345678");
  });

  it("rejects numbers that are not mobile numbers", () => {
    expect(bdPhoneToIntl("02-9999999")).toBeNull();
    expect(bdPhoneToIntl("")).toBeNull();
    expect(bdPhoneToIntl(null)).toBeNull();
  });

  it("builds tel and WhatsApp links only for valid numbers", () => {
    expect(telHref("01712345678")).toBe("tel:+8801712345678");
    expect(telHref("123")).toBeNull();
    expect(whatsappHref("01712345678", "হ্যালো")).toBe(`https://wa.me/8801712345678?text=${encodeURIComponent("হ্যালো")}`);
    expect(whatsappHref("abc")).toBeNull();
  });

  it("converts Bengali digits", () => {
    expect(toAsciiDigits("১২৩")).toBe("123");
  });
});

describe("abandonedCartMessage", () => {
  it("greets by name and names the real store", () => {
    expect(abandonedCartMessage("রহিম", "KroyBela")).toContain("রহিম ভাই/আপু,");
    expect(abandonedCartMessage("", "KroyBela")).toContain("আসসালামু আলাইকুম");
  });
});

describe("codAmountOf", () => {
  it("is zero when nothing is due", () => {
    expect(codAmountOf(0)).toBe(0);
    expect(codAmountOf(-5)).toBe(0);
    expect(codAmountOf(1250)).toBe(1250);
  });
});

describe("qrPath", () => {
  it("returns a path for the tracking URL and is deterministic", () => {
    const a = qrPath("https://example.test/track-order?order=KB-1");
    const b = qrPath("https://example.test/track-order?order=KB-1");
    expect(a.size).toBeGreaterThan(20);
    expect(a.d).toMatch(/^M\d+ \d+h\d+v1h-\d+z/);
    expect(a).toEqual(b);
  });

  it("has no markup in the output", () => {
    expect(qrPath("<script>x</script>").d).not.toMatch(/[<>"]/);
  });
});

describe("validateDeal", () => {
  const now = Date.parse("2026-12-24T10:00:00+06:00");
  const base = { dealPrice: 500, listPrice: 800, endsAt: now + 3_600_000, stockLimit: 10, now };

  it("accepts a valid deal, with or without an end time or stock cap", () => {
    expect(validateDeal(base)).toEqual({});
    expect(validateDeal({ ...base, endsAt: null, stockLimit: null })).toEqual({});
  });

  it("requires the deal price to be above zero and below the list price", () => {
    expect(validateDeal({ ...base, dealPrice: 800 }).dealPrice).toBeTruthy();
    expect(validateDeal({ ...base, dealPrice: 0 }).dealPrice).toBeTruthy();
    expect(validateDeal({ ...base, dealPrice: null }).dealPrice).toBeTruthy();
  });

  it("requires the end time to be in the future", () => {
    expect(validateDeal({ ...base, endsAt: now - 1 }).endsAt).toBeTruthy();
  });

  it("allows an empty stock limit but not zero, fractions or huge values", () => {
    expect(validateDeal({ ...base, stockLimit: 0 }).stockLimit).toBeTruthy();
    expect(validateDeal({ ...base, stockLimit: 1.5 }).stockLimit).toBeTruthy();
    expect(validateDeal({ ...base, stockLimit: 100001 }).stockLimit).toBeTruthy();
  });
});
