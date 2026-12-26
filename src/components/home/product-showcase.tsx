import Link from "next/link";
import { ProductCard } from "@/components/product/product-card";
import { ProductGrid } from "@/components/shared/product-grid";
import { getProductCollection, type ProductCollection } from "@/services/catalog.service";
import { LocalizedText } from "@/components/shared/localized-text";
import type { Bi } from "@/lib/home-layout";
import { ProductTabs } from "./product-tabs";

const TABS: Array<{ id: string; label: { bn: string; en: string }; collection: ProductCollection }> = [
  { id: "trending", label: { bn: "এখন ট্রেন্ডিং", en: "Trending now" }, collection: "trending" },
  { id: "best-selling", label: { bn: "সর্বাধিক বিক্রিত", en: "Best sellers" }, collection: "bestSelling" },
  { id: "featured", label: { bn: "সেরা রেটিং", en: "Top rated" }, collection: "featured" },
];

/** One product section with tabs, in place of three near-identical grids. */
export async function ProductShowcase({ heading }: { heading?: Bi | null } = {}) {
  const collections = await Promise.all(TABS.map((tab) => getProductCollection(tab.collection, 10)));

  return (
    <section aria-labelledby="showcase-title" className="container-page mt-16">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 id="showcase-title" className="text-2xl font-bold tracking-tight text-ink-900 sm:text-[1.7rem]">
          <LocalizedText bn={heading?.bn ?? "আপনার জন্য বাছাই করা"} en={heading?.en ?? "Picked for you"} />
        </h2>
        <Link href="/categories" className="text-sm font-semibold text-brand-700 hover:underline">
          <LocalizedText bn="সব পণ্য →" en="All products →" />
        </Link>
      </div>
      <ProductTabs
        labelledBy="showcase-title"
        tabs={TABS.map((tab, i) => ({
          id: tab.id,
          label: <LocalizedText bn={tab.label.bn} en={tab.label.en} />,
          panel: (
            <ProductGrid rail>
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
