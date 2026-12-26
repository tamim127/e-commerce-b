"use client";

import Link from "next/link";
import { BadgePercent } from "lucide-react";
import { ProductListing } from "@/components/listing/product-listing";
import { SaleConfetti } from "@/components/sale/sale-confetti";
import { SaleCountdown, SaleGate } from "@/components/sale/sale-live";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { EmptyState } from "@/components/shared/empty-state";
import { countText, dateText } from "@/components/account/locale-format";
import { useLocale } from "@/lib/i18n/use-locale";
import { formatSaleEnd } from "@/lib/sale";
import type { ProductFacets, ProductQuery } from "@/lib/product-query";
import type { ActiveSale } from "@/services/promotions.service";

function SaleCrumbs() {
  const { pick } = useLocale();
  return <Breadcrumb items={[{ label: pick("হোম", "Home"), href: "/" }, { label: pick("সেল", "Sale") }]} />;
}

/** Shown when no sale campaign is running. */
export function NoSaleView() {
  const { pick } = useLocale();
  return (
    <div className="container-page py-8">
      <SaleCrumbs />
      <EmptyState
        className="mt-6"
        headingLevel={1}
        icon={BadgePercent}
        title={pick("এই মুহূর্তে কোনো সেল চলছে না", "No sale is running right now")}
        description={pick("নতুন অফার শুরু হলে এখানে দেখা যাবে।", "New offers will appear here.")}
        action={
          <Link href="/" className="text-sm font-semibold text-brand-700 hover:underline">
            {pick("হোমে ফিরে যান", "Back to home")}
          </Link>
        }
      />
    </div>
  );
}

/** The running sale: header with countdown, then the product listing. */
export function SaleView({ sale, query, facets }: { sale: ActiveSale; query: ProductQuery; facets: ProductFacets }) {
  const { pick } = useLocale();
  const base = sale.products;
  return (
    <>
      <div className="container-page pt-4 pb-3">
        <SaleCrumbs />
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
              {pick(
                `${countText(sale.summary.productCount, "bn")}টি পণ্য · শেষ হবে ${formatSaleEnd(sale.endsAt)}`,
                `${countText(sale.summary.productCount, "en")} products · Ends ${dateText(sale.endsAt, "en")}`,
              )}
            </p>
          </div>
          <SaleGate startsAt={sale.startsAt} endsAt={sale.endsAt}>
            <div className="rounded-2xl bg-black/25 p-3 ring-1 ring-white/15">
              <SaleCountdown endsAt={sale.endsAt} label={pick("শেষ হতে বাকি", "Time left")} size="md" tone="dark" className="flex-wrap" />
            </div>
          </SaleGate>
        </div>
      </section>

      <div className="container-page mt-8">
        <ProductListing
          basePath="/sale"
          query={query}
          baseProducts={base}
          facets={facets}
          emptyTitle={pick("এই সেলে এখন কোনো পণ্য নেই", "No products in this sale right now")}
          emptyAction={
            <Link href="/" className="text-sm font-semibold text-brand-700 hover:underline">
              {pick("হোমে ফিরে যান", "Back to home")}
            </Link>
          }
        />
      </div>
    </>
  );
}
