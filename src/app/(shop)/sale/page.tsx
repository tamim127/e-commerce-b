import type { Metadata } from "next";
import { Suspense } from "react";
import { ListingSkeleton } from "@/components/listing/listing-skeleton";
import { buildFacets, collectAttributeKeys, parseProductQuery, type RawSearchParams } from "@/lib/product-query";
import { getActiveSale } from "@/services/promotions.service";
import { NoSaleView, SaleView } from "./sale-view";

export const metadata: Metadata = {
  title: "সেল",
  description: "চলমান সেলের সব পণ্য, ছাড়ের দামে।",
};

/** /sale: every product of the running sale campaign, with the usual filters and sorting. Honest empty state otherwise. */
export default function SalePage({ searchParams }: PageProps<"/sale">) {
  return (
    <main className="flex-1 pb-8">
      <Suspense fallback={<SaleFallback />}>
        <SaleContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function SaleFallback() {
  return (
    <div className="container-page py-8">
      <ListingSkeleton />
    </div>
  );
}

async function SaleContent({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const [sale, raw] = await Promise.all([getActiveSale(), searchParams]);
  if (!sale) return <NoSaleView />;

  const query = parseProductQuery(raw);
  const base = sale.products;
  return <SaleView sale={sale} query={query} facets={buildFacets(base, collectAttributeKeys(base, 5))} />;
}
