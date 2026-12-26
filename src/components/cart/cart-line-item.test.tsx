// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { mapCart } from "@/lib/api/mappers";
import type { ProductSummaryDto } from "@/lib/api/dto";
import { CartLineItem } from "./cart-line-item";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/server-clock", () => ({ serverNow: () => Date.now(), syncServerClock: () => {}, useServerClockOffset: () => 0 }));

const product = (over: Partial<ProductSummaryDto>): ProductSummaryDto => ({
  id: "p1",
  slug: "gift-box",
  name: "উপহার বক্স সেট",
  price: 770,
  category: { id: "c1", slug: "gift" },
  images: ["/media/a.webp"],
  stock: 40,
  ...over,
});

describe("CartLineItem price", () => {
  it("during a sale shows the list price struck through and the sale percentage, like the product page (not compare-at)", () => {
    const endsAt = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const { lines } = mapCart({
      lines: [
        {
          id: "l1",
          product: product({ compareAtPrice: 1400, listPrice: 1100, flashSale: { campaignId: "c1", endsAt } }),
          quantity: 2,
          unitPrice: 770,
          compareAtPrice: 1400,
          listPrice: 1100,
          lineTotal: 1540,
          available: true,
        },
      ],
      subtotal: 1540,
      discount: 0,
      itemCount: 2,
    });
    render(<CartLineItem line={lines[0]} />);
    const price = screen.getByTestId("sale-price");
    expect(price.querySelector("s")?.textContent).toContain("৳১,১০০");
    expect(price.textContent).toContain("৩০% ছাড়");
    expect(document.body.textContent).not.toContain("৳১,৪০০");
    expect(document.body.textContent).not.toContain("৪৫%");
  });

  it("without a sale keeps the compare-at price", () => {
    const { lines } = mapCart({
      lines: [{ id: "l2", product: product({ price: 900, compareAtPrice: 1000 }), quantity: 1, unitPrice: 900, compareAtPrice: 1000, lineTotal: 900, available: true }],
      subtotal: 900,
      discount: 0,
      itemCount: 1,
    });
    render(<CartLineItem line={lines[0]} />);
    expect(screen.queryByTestId("sale-price")).toBeNull();
    expect(document.body.textContent).toContain("৳১,০০০");
    expect(document.body.textContent).toContain("১০% ছাড়");
  });
});
