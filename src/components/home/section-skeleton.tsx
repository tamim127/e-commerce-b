"use client";

import { LoadingSkeleton, ProductCardSkeleton } from "@/components/shared/loading-skeleton";
import { ProductGrid } from "@/components/shared/product-grid";
import { useLocale } from "@/lib/i18n/use-locale";

/** Loading placeholder for homepage product sections. */
export function ProductSectionSkeleton({ count = 5 }: { count?: number }) {
  const { pick } = useLocale();
  return (
    <section className="container-page mt-12" aria-busy="true" aria-label={pick("লোড হচ্ছে", "Loading")}>
      <LoadingSkeleton className="mb-5 h-8 w-56" />
      <ProductGrid>
        {Array.from({ length: count }, (_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </ProductGrid>
    </section>
  );
}

/** Loading placeholder for non-product sections such as categories and brands. */
export function BlockSkeleton({ className }: { className?: string }) {
  const { pick } = useLocale();
  return (
    <section className="container-page mt-12" aria-busy="true" aria-label={pick("লোড হচ্ছে", "Loading")}>
      <LoadingSkeleton className="mb-5 h-8 w-56" />
      <LoadingSkeleton className={className ?? "h-40 w-full"} />
    </section>
  );
}
