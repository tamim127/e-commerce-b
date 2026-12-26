"use client";

import { ProductImage } from "@/components/shared/product-image";
import { useLocale } from "@/lib/i18n/use-locale";
import Link from "next/link";
import { CATEGORIES } from "@/data/categories";
import type { Product } from "@/types";
import { discountPercent, formatCount, toBengaliDigits } from "@/lib/format";
import { cn } from "@/lib/utils";
import { RatingStars } from "@/components/shared/rating-stars";
import { DiscountBadge, ProductPrice } from "./product-price";
import { WishlistButton } from "./wishlist-button";
import { QuickViewButton } from "@/components/discovery/quick-view-button";

interface ProductCardProps {
  product: Product;
  className?: string;
  /** Likely LCP image: eager and high fetch priority. */
  priority?: boolean;
  /** Above the fold but not the LCP: eager (never lazy) without raising its priority. */
  eager?: boolean;
  /** Heading level for the product name: 2 on listing pages (under the page h1), 3 inside titled sections. */
  headingLevel?: 2 | 3;
}

/** Shopping card used in every product grid. Server-rendered; interactive buttons arrive in Phase 5. */
export function ProductCard({ product, className, priority = false, eager = false, headingLevel = 3 }: ProductCardProps) {
  const { locale, pick } = useLocale();
  const num = (n: number) => (locale === "en" ? new Intl.NumberFormat("en-IN").format(n) : formatCount(n));
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const brandName = product.brandName;
  const categoryName = product.categoryName ?? CATEGORIES.find((c) => c.id === product.categoryId)?.name;
  const percent = discountPercent(product.price, product.compareAtPrice);
  const sale = product.sale ? { listPrice: product.sale.listPrice, endsAt: product.sale.endsAt } : undefined;
  const outOfStock = product.stock <= 0;
  const lowStock = !outOfStock && product.stock <= 5;

  return (
    <article data-testid="product-card" className={cn("group relative flex h-full flex-col rounded-2xl glass p-2.5 transition duration-300 active:scale-[0.98] hover:border-ink-300 hover:shadow-card-hover", className)}>
      <Link prefetch={false} href={`/product/${product.slug}`} className="relative block overflow-hidden rounded-xl bg-white/50" tabIndex={-1} aria-hidden>
        <div className="relative aspect-square">
          <ProductImage
            src={product.images[0]}
            alt={product.name}
            fill
            sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
            loading={priority || eager ? "eager" : undefined}
            fetchPriority={priority ? "high" : undefined}
            className="object-cover transition duration-500 group-hover:scale-105"
          />
        </div>
      </Link>

      <WishlistButton productId={product.id} productName={product.name} compact className="absolute top-5 right-5 z-10" />
      <QuickViewButton slug={product.slug} productName={product.name} className="absolute top-[3.75rem] right-5 z-10" />

      <DiscountBadge percent={percent} price={product.price} sale={sale} />

      <div className="mt-3 flex flex-1 flex-col">
        {brandName || categoryName ? (
          <p className="truncate text-[11px] font-medium text-ink-500">{brandName || categoryName}</p>
        ) : null}
        <Heading className="mt-0.5 line-clamp-2 min-h-10 text-sm leading-5 font-semibold text-ink-900">
          <Link prefetch={false} href={`/product/${product.slug}`} className="transition hover:text-brand-700 focus-visible:underline">
            {product.name}
          </Link>
        </Heading>
        <RatingStars rating={product.rating} reviewsCount={product.reviewsCount} className="mt-1.5" />
        <div className="mt-auto pt-2">
          <ProductPrice price={product.price} compareAtPrice={product.compareAtPrice} sale={sale} />
          <p className={cn("mt-1 text-[11px]", outOfStock ? "text-danger" : lowStock ? "text-promo-700" : "text-brand-700")}>
            {outOfStock
              ? pick("স্টকে নেই", "Out of stock")
              : lowStock
                ? pick(`মাত্র ${num(product.stock)}টি বাকি`, `Only ${num(product.stock)} left`)
                : pick(`${toBengaliDigits(product.deliveryDays)} দিনে ডেলিভারি`, `Delivery in ${product.deliveryDays} days`)}
          </p>
        </div>
      </div>
    </article>
  );
}
