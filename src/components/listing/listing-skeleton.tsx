import { LoadingSkeleton, ProductCardSkeleton } from "@/components/shared/loading-skeleton";
import { ProductGrid } from "@/components/shared/product-grid";

export function ListingSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[260px_minmax(0,1fr)]" aria-busy="true" aria-label="লোড হচ্ছে">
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
