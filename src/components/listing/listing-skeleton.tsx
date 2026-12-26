"use client";

import { LoadingSkeleton, ProductCardSkeleton } from "@/components/shared/loading-skeleton";
import { ProductGrid } from "@/components/shared/product-grid";
import { useLocale } from "@/lib/i18n/use-locale";

export function ListingSkeleton() {
  const { pick } = useLocale();
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[260px_minmax(0,1fr)]" aria-busy="true" aria-label={pick("লোড হচ্ছে", "Loading")}>
      <LoadingSkeleton className="hidden h-96 lg:block" />
      <div>
        <LoadingSkeleton className="mb-6 h-9 w-64" />
        <ProductGrid>
          {Array.from({ length: 8 }, (_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </ProductGrid>
      </div>
    </div>
  );
}
