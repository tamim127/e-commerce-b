"use client";

import { useSaleLive } from "@/components/sale/sale-live";
import { discountPercent, formatPrice, toBengaliDigits } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import { salePercent } from "@/lib/sale";
import { cn } from "@/lib/utils";

interface ProductPriceProps {
  price: number;
  compareAtPrice?: number;
  /** Running sale campaign: `price` is the sale price, `listPrice` the price without it (both from the API). */
  sale?: { listPrice: number; endsAt: string };
  size?: "sm" | "lg";
  className?: string;
}

export function ProductPrice({ price, compareAtPrice, sale, size = "sm", className }: ProductPriceProps) {
  const saleLive = useSaleLive(undefined, sale?.endsAt);
  const { locale, pick } = useLocale();
  const money = (amount: number) => formatPrice(amount, { bengaliDigits: locale === "en" ? false : undefined });
  const num = (n: number) => (locale === "en" ? String(n) : toBengaliDigits(n));
  if (sale) {
    // After the campaign end (a cached page can be older than that) the server charges the list price again: show it.
    if (!saleLive) {
      return (
        <div className={cn("flex flex-wrap items-baseline gap-x-2 gap-y-0.5", className)}>
          <span className={cn("font-bold text-ink-900 [overflow-wrap:anywhere]", size === "lg" ? "text-3xl" : "text-base")}>
            {money(sale.listPrice)}
          </span>
        </div>
      );
    }
    const pct = salePercent(price, sale.listPrice);
    return (
      <div className={cn("flex flex-wrap items-baseline gap-x-2 gap-y-0.5", className)} data-testid="sale-price">
        <span className={cn("font-extrabold text-promo-700 [overflow-wrap:anywhere]", size === "lg" ? "text-3xl" : "text-base")}>
          <span className="sr-only">{pick("সেল মূল্য ", "Sale price ")}</span>
          {money(price)}
        </span>
        <s className={cn("text-ink-500", size === "lg" ? "text-base" : "text-xs")}>
          <span className="sr-only">{pick("আগের মূল্য ", "Previous price ")}</span>
          {money(sale.listPrice)}
        </s>
        {pct > 0 ? (
          <span className="rounded-md bg-promo-700 px-1.5 py-0.5 text-[11px] font-bold text-white">
            {pick(`${num(pct)}% ছাড়`, `${num(pct)}% off`)}
          </span>
        ) : null}
      </div>
    );
  }
  const percent = discountPercent(price, compareAtPrice);
  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-2 gap-y-0.5", className)}>
      <span className={cn("font-bold text-ink-900 [overflow-wrap:anywhere]", size === "lg" ? "text-3xl" : "text-base")}>{money(price)}</span>
      {compareAtPrice && compareAtPrice > price ? (
        <>
          <span className={cn("text-ink-500 line-through", size === "lg" ? "text-base" : "text-xs")}>{money(compareAtPrice)}</span>
          {percent > 0 ? (
            <span className="rounded-md bg-promo-50 px-1.5 py-0.5 text-[11px] font-semibold text-promo-700">
              {pick(`${num(percent)}% ছাড়`, `${num(percent)}% off`)}
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/** Corner badge of a product card: "-৩০%" for a running sale (hidden after its end), else the compare-at discount. */
export function DiscountBadge({ percent, price, sale }: { percent: number; price: number; sale?: { listPrice: number; endsAt: string } }) {
  const saleLive = useSaleLive(undefined, sale?.endsAt);
  const { locale, pick } = useLocale();
  const num = (n: number) => (locale === "en" ? String(n) : toBengaliDigits(n));
  const value = sale ? (saleLive ? salePercent(price, sale.listPrice) : 0) : percent;
  if (value <= 0) return null;
  return (
    <span
      data-testid={sale ? "sale-badge" : undefined}
      className={cn(
        "absolute top-5 left-5 rounded-md bg-promo-700 px-2 py-0.5 font-bold text-white shadow-sm",
        sale ? "text-xs ring-2 ring-white/80" : "text-[11px]",
      )}
    >
      <span className="sr-only">{sale ? pick("সেল ছাড় ", "Sale discount ") : pick("ছাড় ", "Discount ")}</span>-{num(value)}%
    </span>
  );
}
