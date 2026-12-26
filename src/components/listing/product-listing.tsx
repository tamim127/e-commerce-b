import Link from "next/link";
import { ProductCard } from "@/components/product/product-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ProductGrid } from "@/components/shared/product-grid";
import { formatCount } from "@/lib/format";
import { LocalizedText } from "@/components/shared/localized-text";
import { localCount } from "@/components/shared/locale-digits";
import {
  applyProductQuery,
  countActiveFilters,
  hrefWith,
  paginate,
  type ProductFacets,
  type ProductQuery,
} from "@/lib/product-query";
import type { Product } from "@/types";
import { ActiveFilters } from "./active-filters";
import { FilterPanel } from "./filter-panel";
import { MobileFilterDrawer } from "./mobile-filter-drawer";
import { Pagination } from "./pagination";
import { SortSelect } from "./sort-select";

interface ProductListingProps {
  basePath: string;
  query: ProductQuery;
  /** The unfiltered product set for this page (category or search matches). */
  baseProducts: Product[];
  facets: ProductFacets;
  emptyTitle: React.ReactNode;
  emptyDescription?: React.ReactNode;
  emptyAction?: React.ReactNode;
}

/** Shared listing layout: sidebar filters, toolbar, active chips, grid and pagination. */
export function ProductListing({ basePath, query, baseProducts, facets, emptyTitle, emptyDescription, emptyAction }: ProductListingProps) {
  if (baseProducts.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }

  const filtered = applyProductQuery(baseProducts, query);
  const { items, page, totalPages, total } = paginate(filtered, query.page);
  const currentQuery: ProductQuery = { ...query, page };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="hidden lg:sticky lg:top-40 lg:block lg:self-start">
        <div className="max-h-[calc(100vh-11rem)] overflow-y-auto rounded-2xl glass p-5 ">
          <FilterPanel key={hrefWith(basePath, query)} basePath={basePath} query={query} facets={facets} />
        </div>
      </aside>

      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <MobileFilterDrawer basePath={basePath} query={query} facets={facets} activeCount={countActiveFilters(query)} />
            <p className="text-sm text-ink-600" aria-live="polite">
              <span className="font-semibold text-ink-900"><LocalizedText bn={formatCount(total)} en={localCount(total, "en")} /></span>{" "}
              <LocalizedText bn="টি পণ্য" en="products" />
            </p>
          </div>
          <SortSelect basePath={basePath} query={query} />
        </div>

        <ActiveFilters basePath={basePath} query={query} facets={facets} />

        {items.length === 0 ? (
          <EmptyState
            title={<LocalizedText bn="কোনো পণ্য মেলেনি" en="No products found" />}
            description={<LocalizedText bn="ফিল্টার কিছু কমিয়ে আবার চেষ্টা করুন।" en="Try removing a few filters and search again." />}
            action={
              <Link href={hrefWith(basePath, { q: query.q, sort: query.sort })} className="text-sm font-semibold text-brand-700 hover:underline">
                <LocalizedText bn="সব ফিল্টার মুছুন" en="Clear all filters" />
              </Link>
            }
          />
        ) : (
          <ProductGrid>
            {items.map((product, index) => (
              <ProductCard key={product.id} product={product} priority={index < 2} eager={index < 8} headingLevel={2} />
            ))}
          </ProductGrid>
        )}

        <Pagination basePath={basePath} query={currentQuery} totalPages={totalPages} />
      </div>
    </div>
  );
}
