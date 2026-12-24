import Link from "next/link";
import { IS_DEMO } from "@/config/app-mode";
import { FlashSaleGate } from "@/components/home/flash-sale-gate";
import { getFlashSaleWindow } from "@/services/promotions.service";
import { FlashSaleTimer } from "@/components/shared/flash-sale-timer";
import { ProductGrid } from "@/components/shared/product-grid";
import { ProductCard } from "@/components/product/product-card";
import { getProductCollection } from "@/services/catalog.service";

export async function FlashSaleSection() {
  // Server decision (cached up to an hour); FlashSaleGate re-checks with the browser clock and hides the panel when the window ends.
  const flashSale = await getFlashSaleWindow();
  if (!flashSale) return null;
  const products = await getProductCollection("flashSale", 5);
  if (products.length === 0) return null;

  return (
    <FlashSaleGate startsAt={flashSale.startsAt} endsAt={flashSale.endsAt}>
    <section id="flash-sale" aria-labelledby="flash-sale-title" className="container-page mt-16 scroll-mt-32">
      <div className="rounded-3xl glass-dark p-6 text-white sm:p-8">
        <div className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow text-promo-300">সীমিত সময়</p>
            <h2 id="flash-sale-title" className="mt-2 text-2xl font-bold sm:text-3xl">ফ্ল্যাশ সেল</h2>
          </div>
          <FlashSaleTimer endsAt={flashSale.endsAt} />
        </div>
        <ProductGrid rail className="lg:grid-cols-5 [&_article]:bg-white/95">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </ProductGrid>
        <div className="mt-7 flex justify-center">
          <Link href={IS_DEMO ? "/category/fashion" : "/sale"} prefetch={false} className="text-sm font-semibold text-white underline-offset-4 hover:underline">
            সব ফ্ল্যাশ সেল পণ্য দেখুন →
          </Link>
        </div>
      </div>
    </section>
    </FlashSaleGate>
  );
}
