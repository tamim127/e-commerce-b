"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { ProductCard } from "@/components/product/product-card";
import { ProductCardSkeleton } from "@/components/shared/loading-skeleton";
import { ProductGrid } from "@/components/shared/product-grid";
import { SectionHeading } from "@/components/shared/section-heading";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { loadProductsBySlugs } from "@/lib/api/features-a13.actions";
import { toast } from "@/lib/toast";
import { useLocale } from "@/lib/i18n/use-locale";
import { cn } from "@/lib/utils";
import { useRecentlyViewedStore } from "@/stores/recently-viewed-store";
import type { Product } from "@/types";

interface RecentlyViewedProps {
  /** Product currently open (product page): left out of the list. */
  excludeSlug?: string;
  className?: string;
}

/**
 * Recently viewed products (#9). The list lives only in this browser (localStorage, max 12, newest first); prices
 * and stock are loaded fresh from the catalogue, so a remembered product never shows an old price.
 */
export function RecentlyViewed({ excludeSlug, className }: RecentlyViewedProps) {
  const hydrated = useIsHydrated();
  const { pick } = useLocale();
  const allSlugs = useRecentlyViewedStore((s) => s.slugs);
  const clear = useRecentlyViewedStore((s) => s.clear);
  const slugs = allSlugs.filter((slug) => slug !== excludeSlug);
  const key = slugs.join("|");
  const [loaded, setLoaded] = useState<{ key: string; products: Product[] } | null>(null);

  useEffect(() => {
    if (!hydrated || key === "") return;
    let cancelled = false;
    loadProductsBySlugs(key.split("|"))
      .then((products) => {
        if (!cancelled) setLoaded({ key, products });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key, products: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [hydrated, key]);

  if (!hydrated || slugs.length === 0) return null;
  // While a changed list loads, keep showing the previous cards that are still in it (no flash).
  const products = (loaded?.products ?? []).filter((p) => slugs.includes(p.slug));
  const loading = loaded?.key !== key;
  if (!loading && products.length === 0) return null;

  function handleClear() {
    const previous = useRecentlyViewedStore.getState().slugs;
    clear();
    toast(pick("সম্প্রতি দেখা তালিকা মুছে ফেলা হয়েছে", "Recently viewed list cleared"), {
      action: { label: pick("ফিরিয়ে আনুন", "Undo"), onClick: () => useRecentlyViewedStore.setState({ slugs: previous }) },
    });
  }

  return (
    <section aria-labelledby="recently-viewed-title" data-testid="recently-viewed" className={cn("mt-14", className)}>
      <SectionHeading
        eyebrow={pick("সম্প্রতি দেখা", "Recently viewed")}
        title={pick("আপনি সম্প্রতি যা দেখেছেন", "Products you looked at recently")}
        subtitle={pick("শুধু এই ডিভাইসে সংরক্ষিত", "Saved on this device only")}
        action={
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-ink-600 transition hover:bg-ink-100 hover:text-danger"
          >
            <Trash2 className="size-4" aria-hidden />
            {pick("মুছে ফেলুন", "Clear")}
          </button>
        }
      />
      <h2 id="recently-viewed-title" className="sr-only">
        {pick("সম্প্রতি দেখা পণ্য", "Recently viewed products")}
      </h2>
      {loading && products.length === 0 ? (
        <div aria-busy="true">
          <ProductGrid rail>
            {slugs.slice(0, 5).map((slug) => (
              <ProductCardSkeleton key={slug} />
            ))}
          </ProductGrid>
          <span className="sr-only" role="status">
            {pick("লোড হচ্ছে…", "Loading…")}
          </span>
        </div>
      ) : (
        <ProductGrid rail>
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </ProductGrid>
      )}
    </section>
  );
}
