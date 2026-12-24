import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BadgePercent } from "lucide-react";
import { ProductListing } from "@/components/listing/product-listing";
import { ListingSkeleton } from "@/components/listing/listing-skeleton";
import { SaleConfetti } from "@/components/sale/sale-confetti";
import { SaleCountdown, SaleGate } from "@/components/sale/sale-live";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { EmptyState } from "@/components/shared/empty-state";
import { formatCount } from "@/lib/format";
import { buildFacets, collectAttributeKeys, parseProductQuery, type RawSearchParams } from "@/lib/product-query";
import { formatSaleEnd } from "@/lib/sale";
import { getActiveSale } from "@/services/promotions.service";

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
  if (!sale) {
    return (
      <div className="container-page py-8">
        <Breadcrumb items={[{ label: "হোম", href: "/" }, { label: "সেল" }]} />
        <EmptyState
          className="mt-6"
          headingLevel={1}
          icon={BadgePercent}
          title="এই মুহূর্তে কোনো সেল চলছে না"
          description="নতুন অফার শুরু হলে এখানে দেখা যাবে।"
          action={
            <Link href="/" className="text-sm font-semibold text-brand-700 hover:underline">
              হোমে ফিরে যান
            </Link>
          }
        />
      </div>
    );
  }

  const query = parseProductQuery(raw);
  const base = sale.products;

  return (
    <>
      <div className="container-page pt-4 pb-3">
        <Breadcrumb items={[{ label: "হোম", href: "/" }, { label: "সেল" }]} />
      </div>
      <section aria-labelledby="sale-title" data-testid="sale-page-header" className="kb-sale-band relative isolate overflow-hidden text-white">
        <SaleConfetti dense={false} />
        <div className="container-page relative flex flex-col gap-5 py-7 sm:py-9 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <h1 id="sale-title" className="text-3xl font-black tracking-tight sm:text-4xl">
              {sale.name}
            </h1>
            <p className="mt-2 text-xl font-bold text-amber-200 sm:text-2xl" data-testid="sale-page-headline">
              {sale.headline.text}
            </p>
            <p className="mt-1 text-sm text-white/90">
              {formatCount(sale.summary.productCount)}টি পণ্য · শেষ হবে {formatSaleEnd(sale.endsAt)}
            </p>
          </div>
          <SaleGate startsAt={sale.startsAt} endsAt={sale.endsAt}>
            <div className="rounded-2xl bg-black/25 p-3 ring-1 ring-white/15">
              <SaleCountdown endsAt={sale.endsAt} label="শেষ হতে বাকি" size="md" tone="dark" className="flex-wrap" />
            </div>
          </SaleGate>
        </div>
      </section>

      <div className="container-page mt-8">
        <ProductListing
          basePath="/sale"
          query={query}
          baseProducts={base}
          facets={buildFacets(base, collectAttributeKeys(base, 5))}
          emptyTitle="এই সেলে এখন কোনো পণ্য নেই"
          emptyAction={
            <Link href="/" className="text-sm font-semibold text-brand-700 hover:underline">
              হোমে ফিরে যান
            </Link>
          }
        />
      </div>
    </>
  );
}
