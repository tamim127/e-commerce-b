import { discountPercent, formatPrice, toBengaliDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

interface ProductPriceProps {
  price: number;
  compareAtPrice?: number;
  size?: "sm" | "lg";
  className?: string;
}

export function ProductPrice({ price, compareAtPrice, size = "sm", className }: ProductPriceProps) {
  const percent = discountPercent(price, compareAtPrice);
  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-2 gap-y-0.5", className)}>
      <span className={cn("font-bold text-ink-900 [overflow-wrap:anywhere]", size === "lg" ? "text-3xl" : "text-base")}>{formatPrice(price)}</span>
      {compareAtPrice && compareAtPrice > price ? (
        <>
          <span className={cn("text-ink-500 line-through", size === "lg" ? "text-base" : "text-xs")}>{formatPrice(compareAtPrice)}</span>
          {percent > 0 ? (
            <span className="rounded-md bg-promo-50 px-1.5 py-0.5 text-[11px] font-semibold text-promo-700">
              {toBengaliDigits(percent)}% ছাড়
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
