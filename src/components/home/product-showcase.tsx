import Link from "next/link";
import { ProductCard } from "@/components/product/product-card";
import { ProductGrid } from "@/components/shared/product-grid";
import { getProductCollection, type ProductCollection } from "@/services/catalog.service";
import { ProductTabs } from "./product-tabs";

const TABS: Array<{ id: string; label: string; collection: ProductCollection }> = [
  { id: "trending", label: "এখন ট্রেন্ডিং", collection: "trending" },
  { id: "best-selling", label: "সর্বাধিক বিক্রিত", collection: "bestSelling" },
  { id: "featured", label: "সেরা রেটিং", collection: "featured" },
];

/** One product section with tabs, in place of three near-identical grids. */
export async function ProductShowcase() {
  const collections = await Promise.all(TABS.map((tab) => getProductCollection(tab.collection, 10)));

  return (
    <section aria-labelledby="showcase-title" className="container-page mt-16">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 id="showcase-title" className="text-2xl font-bold tracking-tight text-ink-900 sm:text-[1.7rem]">আপনার জন্য বাছাই করা</h2>
        <Link href="/categories" className="shrink-0 text-sm font-semibold text-brand-700 hover:underline">
          সব পণ্য →
        </Link>
      </div>
      <ProductTabs
        labelledBy="showcase-title"
        tabs={TABS.map((tab, i) => ({
          id: tab.id,
          label: tab.label,
          panel: (
            <ProductGrid>
              {collections[i].map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </ProductGrid>
          ),
        }))}
      />
    </section>
  );
}
