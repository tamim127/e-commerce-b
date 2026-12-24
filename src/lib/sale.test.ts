import { describe, expect, it } from "vitest";
import { remainingParts } from "@/components/shared/flip-countdown";
import { mapProduct } from "@/lib/api/mappers";
import { toBengaliDigits } from "@/lib/format";
import {
  estimateClockOffset,
  formatSaleEnd,
  isSaleLive,
  msUntil,
  saleHeadline,
  salePercent,
  salePhotos,
  saleStatus,
  summarizeSale,
} from "@/lib/sale";
import type { Product } from "@/types";

const CAMPAIGN = "c-1";
const END = "2026-12-31T17:59:00.000Z"; // 31 Dec 23:59 Asia/Dhaka
const START = "2026-12-24T10:00:00.000Z";

function product(id: string, price: number, listPrice?: number, campaignId = CAMPAIGN): Product {
  return {
    id,
    name: `p-${id}`,
    slug: `p-${id}`,
    description: "",
    categoryId: "c",
    brandId: "b",
    brandName: "",
    images: [`https://img.test/${id}.webp`],
    price,
    stock: 3,
    rating: 0,
    reviewsCount: 0,
    attributes: [],
    variantOptions: [],
    variants: [],
    tags: [],
    isFeatured: false,
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    deliveryDays: 2,
    ...(listPrice ? { sale: { campaignId, endsAt: END, listPrice } } : {}),
  };
}

describe("salePercent", () => {
  it("rounds the real discount and ignores non-discounts", () => {
    expect(salePercent(945, 1350)).toBe(30);
    expect(salePercent(3493, 4990)).toBe(30);
    expect(salePercent(100, 100)).toBe(0);
    expect(salePercent(120, 100)).toBe(0);
    expect(salePercent(100, undefined)).toBe(0);
  });
});

describe("summarizeSale + saleHeadline (active / inactive, discount text)", () => {
  it("says 'সব পণ্যে ৩০% ছাড়' only when every catalogue product is in the campaign at 30%", () => {
    const items = [product("a", 945, 1350), product("b", 224, 320)];
    const summary = summarizeSale(CAMPAIGN, items, items);
    expect(summary).toEqual({ minPercent: 30, maxPercent: 30, productCount: 2, coversAll: true });
    expect(saleHeadline(summary!).text).toBe("সব পণ্যে ৩০% ছাড়");
    expect(saleHeadline(summary!).percent).toBe("৩০%");
  });

  it("does not claim 'all products' when part of the catalogue is not on sale or the catalogue is unknown", () => {
    const onSale = [product("a", 945, 1350)];
    const catalogue = [...onSale, product("x", 500)];
    expect(saleHeadline(summarizeSale(CAMPAIGN, onSale, catalogue)!).text).toBe("বাছাই করা পণ্যে ৩০% ছাড়");
    expect(summarizeSale(CAMPAIGN, onSale, null)!.coversAll).toBe(false);
  });

  it("uses the highest real percentage with 'পর্যন্ত' when percentages differ", () => {
    const items = [product("a", 70, 100), product("b", 60, 100)];
    expect(saleHeadline(summarizeSale(CAMPAIGN, items, items)!).text).toBe("সব পণ্যে ৪০% পর্যন্ত ছাড়");
  });

  it("returns null (no banner) without a real discount", () => {
    expect(summarizeSale(CAMPAIGN, [], [])).toBeNull();
    expect(summarizeSale(CAMPAIGN, [product("a", 100)], null)).toBeNull();
    expect(summarizeSale(CAMPAIGN, [product("a", 70, 100, "other")], null)).toBeNull();
  });
});

describe("sale window", () => {
  const t = (iso: string) => new Date(iso).getTime();
  it("is live only between start and end", () => {
    expect(isSaleLive(START, END, t("2026-12-25T00:00:00Z"))).toBe(true);
    expect(saleStatus(START, END, t("2026-12-24T09:59:59Z"))).toBe("upcoming");
    expect(isSaleLive(START, END, t(END))).toBe(false);
    expect(saleStatus(START, END, t(END) + 1)).toBe("ended");
    expect(saleStatus(END, START, t("2026-12-25T00:00:00Z"))).toBe("invalid");
  });

  it("msUntil is never negative and stays within setTimeout's range", () => {
    expect(msUntil(END, t(END) - 1500)).toBe(1500);
    expect(msUntil(END, t(END) + 5000)).toBe(0);
    expect(msUntil(END, t(END) - 60 * 86400_000)).toBe(2_147_000_000);
    expect(msUntil("nope", 0)).toBe(0);
  });
});

describe("countdown math", () => {
  it("splits the time left into days/hours/minutes/seconds and stops at zero", () => {
    const now = new Date("2026-12-24T11:00:00.000Z").getTime();
    // 7 d 6 h 59 m 0 s until 2026-12-31T17:59Z
    expect(remainingParts(new Date(END).getTime(), now)).toMatchObject({ days: 7, hours: 6, minutes: 59, seconds: 0 });
    expect(remainingParts(new Date(END).getTime(), new Date(END).getTime() + 1)).toMatchObject({ total: 0, seconds: 0 });
  });

  it("server time awareness: the offset is server minus the middle of the round trip", () => {
    // Browser clock 2 minutes behind the server; request took 200 ms.
    expect(estimateClockOffset(1_000_000, 1_120_100, 1_000_200)).toBe(120_000);
    expect(estimateClockOffset(1_000_000, 999_900, 1_000_200)).toBe(-200);
    expect(estimateClockOffset(10, Number.NaN, 20)).toBe(0);
    expect(estimateClockOffset(20, 15, 10)).toBe(0);
  });
});

describe("Bengali digits and dates", () => {
  it("converts every ASCII digit", () => {
    expect(toBengaliDigits("30%")).toBe("৩০%");
    expect(toBengaliDigits(1234567890)).toBe("১২৩৪৫৬৭৮৯০");
    expect(toBengaliDigits("০৫ dates 2026")).toBe("০৫ dates ২০২৬");
  });

  it("formats the end in Bangladesh time regardless of the machine time zone", () => {
    expect(formatSaleEnd(END)).toBe("৩১ ডিসেম্বর, রাত ১১:৫৯");
    expect(formatSaleEnd("2027-01-01T04:30:00Z")).toBe("১ জানুয়ারি, সকাল ১০:৩০");
    expect(formatSaleEnd("bad")).toBe("");
  });
});

describe("mapProduct sale data", () => {
  const dto = {
    id: "p1",
    slug: "rice",
    name: "চাল",
    price: 945,
    listPrice: 1350,
    compareAtPrice: 1500,
    flashSale: { campaignId: CAMPAIGN, endsAt: END },
    variants: [{ id: "v1", price: 3493, listPrice: 4990, compareAtPrice: 6500, stock: 2 }],
  };

  it("keeps the list price of a running campaign (badge and strike-through use it, not compare-at)", () => {
    const p = mapProduct(dto)!;
    expect(p.sale).toEqual({ campaignId: CAMPAIGN, endsAt: END, listPrice: 1350 });
    expect(p.variants[0].listPrice).toBe(4990);
  });

  it("has no sale without a campaign or without a real discount", () => {
    expect(mapProduct({ ...dto, flashSale: null })!.sale).toBeUndefined();
    expect(mapProduct({ ...dto, listPrice: 945 })!.sale).toBeUndefined();
  });

  it("picks distinct banner photos", () => {
    const items = [product("a", 1, 2), { ...product("b", 1, 2), images: ["https://img.test/a.webp"] }, product("c", 1, 2)];
    expect(salePhotos(items, 3).map((x) => x.slug)).toEqual(["p-a", "p-c"]);
  });
});
