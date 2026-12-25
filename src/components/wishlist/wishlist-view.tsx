"use client";

import { ProductImage } from "@/components/shared/product-image";
import Link from "next/link";
import { Heart, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { ProductPrice } from "@/components/product/product-price";
import { RatingStars } from "@/components/shared/rating-stars";
import { useConfirmClick } from "@/hooks/use-confirm-click";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { formatCount } from "@/lib/format";
import { useCartStore } from "@/stores/cart-store";
import { useWishlistStore } from "@/stores/wishlist-store";
import type { Product } from "@/types";

export function WishlistView({ products }: { products: Product[] }) {
  const hydrated = useIsHydrated();
  const productIds = useWishlistStore((s) => s.productIds);
  const removeFromWishlist = useWishlistStore((s) => s.remove);
  const clearWishlist = useWishlistStore((s) => s.clear);
  const clearConfirm = useConfirmClick(() => {
    clearWishlist();
    toast("উইশলিস্ট খালি করা হয়েছে");
  });
  const addToCart = useCartStore((s) => s.addItem);

  if (!hydrated) {
    return (
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <LoadingSkeleton key={i} className="h-72" />
        ))}
      </div>
    );
  }

  const bySlugId = new Map(products.map((p) => [p.id, p]));
  const items = productIds.map((id) => bySlugId.get(id)).filter((p): p is Product => Boolean(p));

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Heart}
        title="উইশলিস্ট খালি"
        description="পছন্দের পণ্যে হার্ট চিহ্নে ক্লিক করে এখানে জমা রাখুন।"
        action={
          <Button render={<Link href="/categories" />} className="bg-brand-600 text-white hover:bg-brand-700">
            পণ্য দেখুন
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-ink-600">{formatCount(items.length)}টি পণ্য সংরক্ষিত</p>
        <button type="button" onClick={clearConfirm.onClick} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 transition hover:text-danger">
          <Trash2 className="size-4" aria-hidden /> {clearConfirm.armed ? "নিশ্চিত? আবার চাপুন" : "সব মুছুন"}
        </button>
      </div>

      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((product) => {
          const hasOptions = product.variantOptions.length > 0;
          const outOfStock = product.stock <= 0;
          const brand = product.brandName;
          return (
            <li key={product.id} className="flex flex-col overflow-hidden rounded-2xl glass ">
              <Link href={`/product/${product.slug}`} className="relative block aspect-[4/3] bg-white/50">
                <ProductImage src={product.images[0]} alt={product.name} fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
              </Link>
              <div className="flex flex-1 flex-col gap-2 p-4">
                {brand ? <p className="text-xs font-medium text-ink-500">{brand}</p> : null}
                <h3 className="line-clamp-2 font-semibold text-ink-900">
                  <Link href={`/product/${product.slug}`} className="hover:text-brand-700 hover:underline">{product.name}</Link>
                </h3>
                <RatingStars rating={product.rating} reviewsCount={product.reviewsCount} />
                <ProductPrice
                  price={product.price}
                  compareAtPrice={product.compareAtPrice}
                  sale={product.sale ? { listPrice: product.sale.listPrice, endsAt: product.sale.endsAt } : undefined}
                />
                <p className={outOfStock ? "text-xs font-semibold text-danger" : "text-xs font-semibold text-brand-700"}>
                  {outOfStock ? "স্টকে নেই" : "স্টকে আছে"}
                </p>
                <div className="mt-auto flex gap-2 pt-3">
                  {hasOptions ? (
                    <Button render={<Link href={`/product/${product.slug}`} />} className="h-10 flex-1 bg-brand-600 text-white hover:bg-brand-700">
                      অপশন বেছে নিন
                    </Button>
                  ) : (
                    <Button
                      disabled={outOfStock}
                      onClick={() => {
                        addToCart(product.id, null, 1);
                        toast.success("কার্টে যোগ হয়েছে", { description: product.name });
                      }}
                      className="h-10 flex-1 gap-1.5 bg-brand-600 text-white hover:bg-brand-700"
                    >
                      <ShoppingBag className="size-4" aria-hidden /> কার্টে যোগ
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      removeFromWishlist(product.id);
                      toast(`${product.name} উইশলিস্ট থেকে সরানো হয়েছে`);
                    }}
                    aria-label={`${product.name} উইশলিস্ট থেকে সরান`}
                    className="flex size-10 items-center justify-center rounded-xl border border-ink-200 text-ink-500 transition hover:border-danger hover:text-danger"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
