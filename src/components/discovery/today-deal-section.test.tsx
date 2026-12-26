// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { TodayDeal } from "@/lib/api/features-a13";
import type { Product } from "@/types";

const getTodayDeal = vi.fn<() => Promise<TodayDeal | null>>();
vi.mock("@/lib/api/features-a13", () => ({ getTodayDeal: () => getTodayDeal() }));

const { TodayDealSection } = await import("@/components/discovery/today-deal-section");

const product = {
  id: "p1",
  slug: "p1-slug",
  name: "স্মার্ট ওয়াচ",
  images: ["https://images.pexels.com/photos/1/x.jpg"],
  price: 2000,
  stock: 4,
} as unknown as Product;

function deal(overrides: Partial<TodayDeal> = {}): TodayDeal {
  return {
    product,
    dealPrice: 1800,
    regularPrice: 2400,
    startsAt: null,
    endsAt: new Date(Date.now() + 3 * 3600_000).toISOString(),
    stockLeft: 7,
    ...overrides,
  };
}

describe("TodayDealSection (#14)", () => {
  beforeEach(() => getTodayDeal.mockReset());

  it("shows the server deal price, the struck regular price and the saving", async () => {
    getTodayDeal.mockResolvedValue(deal());
    render(await TodayDealSection());
    expect(screen.getByRole("heading", { name: "স্মার্ট ওয়াচ" })).toBeTruthy();
    expect(screen.getByTestId("deal-price").textContent).toContain("১,৮০০");
    expect(screen.getByText(/আপনি বাঁচাচ্ছেন/).textContent).toContain("৬০০");
    expect(screen.getByText(/বাকি আছে/).textContent).toContain("৭টি");
    expect(screen.getByRole("link", { name: "ডিলটি দেখুন" }).getAttribute("href")).toBe("/product/p1-slug");
  });

  it("renders nothing when there is no deal", async () => {
    getTodayDeal.mockResolvedValue(null);
    const tree = await TodayDealSection();
    expect(tree).toBeNull();
  });

  it("renders nothing when the deal is sold out", async () => {
    getTodayDeal.mockResolvedValue(deal({ stockLeft: 0 }));
    expect(await TodayDealSection()).toBeNull();
  });

  it("does not invent a stock line when the API reports none", async () => {
    getTodayDeal.mockResolvedValue(deal({ stockLeft: null }));
    render(await TodayDealSection());
    expect(screen.queryByText(/বাকি আছে/)).toBeNull();
  });
});
