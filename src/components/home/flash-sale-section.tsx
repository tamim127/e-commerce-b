import Link from "next/link";
import { Flame } from "lucide-react";
import { FLASH_SALE_ENDS_AT } from "@/config/navigation";
import { FlashSaleTimer } from "@/components/shared/flash-sale-timer";
import { ProductGrid } from "@/components/shared/product-grid";
import { ProductCard } from "@/components/product/product-card";
import { getProductCollection } from "@/services/catalog.service";

export async function FlashSaleSection() {
  const products = await getProductCollection("flashSale", 5);
  if (products.length === 0) return null;

  return (
    <section id="flash-sale" aria-labelledby="flash-sale-title" className="container-page mt-12 scroll-mt-32">
      <div className="overflow-hidden rounded-3xl bg-linear-to-r from-promo-600 via-promo-500 to-promo-400 p-5 sm:p-7">
        <div className="mb-6 flex flex-col gap-4 text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-white/20">
              <Flame className="size-6" aria-hidden />
            </span>
            <div>
              <h2 id="flash-sale-title" className="text-2xl font-bold">ফ্ল্যাশ সেল</h2>
              <p className="text-sm text-promo-50">সীমিত সময়, সীমিত স্টক</p>
            </div>
          </div>
          <FlashSaleTimer endsAt={FLASH_SALE_ENDS_AT} />
        </div>
        <ProductGrid className="lg:grid-cols-5">
          {products.map((product, index) => (
            <ProductCard key={product.id} product={product} priority={index < 2} />
          ))}
        </ProductGrid>
        <div className="mt-5 text-center">
          <Link href="/category/fashion" className="inline-block rounded-full bg-white px-6 py-2 text-sm font-semibold text-promo-700 transition hover:bg-promo-50">
            সব ফ্ল্যাশ সেল পণ্য দেখুন
          </Link>
        </div>
      </div>
    </section>
  );
}
