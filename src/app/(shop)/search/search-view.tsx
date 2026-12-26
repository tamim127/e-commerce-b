"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { ProductListing } from "@/components/listing/product-listing";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { SearchQueryPublisher } from "@/components/search/search-query-publisher";
import { EmptyState } from "@/components/shared/empty-state";
import type { ProductFacets, ProductQuery } from "@/lib/product-query";
import type { Product } from "@/types";
import { useLocale } from "@/lib/i18n/use-locale";

const POPULAR_TERMS = ["পাঞ্জাবি", "পাওয়ার ব্যাংক", "বাসমতী চাল", "স্মার্টওয়াচ", "যোগা ম্যাট", "মধু"];

/** Search page frame: breadcrumb, then the results (children). */
export function SearchShell({ children }: { children: React.ReactNode }) {
  const { pick } = useLocale();
  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={[{ label: pick("হোম", "Home"), href: "/" }, { label: pick("অনুসন্ধান", "Search") }]} />
      {children}
    </main>
  );
}

function PopularTerms() {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {POPULAR_TERMS.map((term) => (
        <Link key={term} href={`/search?q=${encodeURIComponent(term)}`} className="rounded-full border border-white/70 bg-white/60 px-3 py-1.5 text-sm text-ink-700 backdrop-blur-md shadow-card transition hover:text-brand-700">
          {term}
        </Link>
      ))}
    </div>
  );
}

/** Search results: heading, empty states and the product listing, in the chosen language. */
export function SearchResultsView({
  query,
  base,
  facets,
}: {
  query: ProductQuery;
  base: Product[];
  facets: ProductFacets;
}) {
  const { locale, pick } = useLocale();
  const q = query.q;
  return (
    <>
      <SearchQueryPublisher query={q} />
      <h1 className="mt-3 mb-6 text-3xl font-bold tracking-tight text-ink-900">
        {q ? (
          locale === "en" ? (
            <>
              Results for <span className="[overflow-wrap:anywhere]">“{q}”</span>
            </>
          ) : (
            <>
              <span className="[overflow-wrap:anywhere]">“{q}”</span> এর ফলাফল
            </>
          )
        ) : (
          pick("পণ্য খুঁজুন", "Search products")
        )}
      </h1>
      {!q ? (
        <EmptyState
          icon={Search}
          title={pick("কী খুঁজছেন?", "What are you looking for?")}
          description={pick("পণ্যের নাম, ব্র্যান্ড বা ক্যাটাগরি লিখে খুঁজুন।", "Type a product name, brand or category to search.")}
          action={<PopularTerms />}
        />
      ) : (
        <ProductListing
          basePath="/search"
          query={query}
          baseProducts={base}
          facets={facets}
          emptyTitle={pick("কোনো ফলাফল পাওয়া যায়নি", "No results found")}
          emptyDescription={pick(`“${q}” এর সাথে মেলে এমন পণ্য নেই। বানান দেখুন বা অন্য শব্দ লিখে চেষ্টা করুন।`, `No products match “${q}”. Check the spelling or try another word.`)}
          emptyAction={<PopularTerms />}
        />
      )}
    </>
  );
}
