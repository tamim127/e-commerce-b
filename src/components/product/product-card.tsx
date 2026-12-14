import Image from "next/image";
import Link from "next/link";
import { brandById } from "@/data/brands";
import { CATEGORIES } from "@/data/categories";
import type { Product } from "@/types";
import { discountPercent, formatCount, toBengaliDigits } from "@/lib/format";
import { cn } from "@/lib/utils";
import { RatingStars } from "@/components/shared/rating-stars";
import { ProductPrice } from "./product-price";
import { WishlistButton } from "./wishlist-button";

interface ProductCardProps {
  product: Product;
  className?: string;
  priority?: boolean;
}

/** Shopping card used in every product grid. Server-rendered; interactive buttons arrive in Phase 5. */
export function ProductCard({ product, className, priority = false }: ProductCardProps) {
  const brand = brandById(product.brandId);
  const category = CATEGORIES.find((c) => c.id === product.categoryId);
  const percent = discountPercent(product.price, product.compareAtPrice);
  const outOfStock = product.stock <= 0;
  const lowStock = !outOfStock && product.stock <= 5;

  return (
    <article className={cn("group relative flex h-full flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white p-3 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-card-hover", className)}>
      <Link href={`/product/${product.slug}`} className="relative block overflow-hidden rounded-xl bg-ink-50" tabIndex={-1} aria-hidden>
        <div className="relative aspect-square">
          <Image
            src={product.images[0]}
            alt=""
            fill
            sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
            priority={priority}
            className="object-cover transition duration-500 group-hover:scale-105"
          />
        </div>
      </Link>

      <WishlistButton productId={product.id} productName={product.name} compact className="absolute top-5 right-5 z-10" />

      {percent > 0 ? (
        <span className="absolute top-5 left-5 rounded-md bg-promo-500 px-2 py-0.5 text-[11px] font-bold text-white shadow-sm">
          -{toBengaliDigits(percent)}%
        </span>
      ) : null}

      <div className="mt-3 flex flex-1 flex-col">
        {brand || category ? (
          <p className="truncate text-[11px] font-medium text-ink-500">{brand?.name ?? category?.name}</p>
        ) : null}
        <h3 className="mt-0.5 line-clamp-2 min-h-10 text-sm leading-5 font-semibold text-ink-900">
          <Link href={`/product/${product.slug}`} className="transition hover:text-brand-700 focus-visible:underline">
            {product.name}
          </Link>
        </h3>
        <RatingStars rating={product.rating} reviewsCount={product.reviewsCount} className="mt-1.5" />
        <div className="mt-auto pt-2">
          <ProductPrice price={product.price} compareAtPrice={product.compareAtPrice} />
          <p className={cn("mt-1 text-[11px]", outOfStock ? "text-danger" : lowStock ? "text-promo-600" : "text-brand-700")}>
            {outOfStock ? "স্টকে নেই" : lowStock ? `মাত্র ${formatCount(product.stock)}টি বাকি` : `${toBengaliDigits(product.deliveryDays)} দিনে ডেলিভারি`}
          </p>
        </div>
      </div>
    </article>
  );
}
