"use client";

import Link from "next/link";
import { ProductCard } from "@/components/product/product-card";
import { ProductGrid } from "@/components/shared/product-grid";
import { SectionHeading } from "@/components/shared/section-heading";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { useRecentlyViewedStore } from "@/stores/recently-viewed-store";
import type { Product } from "@/types";

/** Recently viewed products, excluding the one currently open. Needs the full product list to render cards. */
export function RecentlyViewedProducts({ products, currentSlug }: { products: Product[]; currentSlug: string }) {
  const hydrated = useIsHydrated();
  const slugs = useRecentlyViewedStore((s) => s.slugs);
  if (!hydrated) return null;

  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const items = slugs
    .filter((slug) => slug !== currentSlug)
    .map((slug) => bySlug.get(slug))
    .filter((p): p is Product => Boolean(p))
    .slice(0, 5);
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="recently-viewed-title" className="mt-14">
      <SectionHeading eyebrow="সম্প্রতি দেখা" title="আপনি সম্প্রতি যা দেখেছেন" action={<Link href="/categories" className="text-sm font-semibold text-brand-700 hover:underline">আরও দেখুন →</Link>} />
      <h2 id="recently-viewed-title" className="sr-only">সম্প্রতি দেখা পণ্য</h2>
      <ProductGrid rail>
        {items.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </ProductGrid>
    </section>
  );
}
