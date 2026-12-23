import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Search } from "lucide-react";
import { ProductListing } from "@/components/listing/product-listing";
import { ListingSkeleton } from "@/components/listing/listing-skeleton";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { SearchQueryPublisher } from "@/components/search/search-query-publisher";
import { EmptyState } from "@/components/shared/empty-state";
import { getAllProducts } from "@/services/catalog.service";
import {
  buildFacets,
  collectAttributeKeys,
  matchesText,
  parseProductQuery,
  type RawSearchParams,
} from "@/lib/product-query";

export async function generateMetadata({ searchParams }: PageProps<"/search">): Promise<Metadata> {
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 60);
  return { ...baseMetadata, title: q ? `“${q}” এর ফলাফল` : baseMetadata.title, ...(q ? { description: `“${q}” খুঁজে পাওয়া পণ্যের তালিকা: দাম, রেটিং ও ডেলিভারির তথ্যসহ।` } : {}) };
}

const baseMetadata: Metadata = {
  title: "পণ্য খুঁজুন",
  description: "নাম, ব্র্যান্ড বা ক্যাটাগরি দিয়ে পণ্য খুঁজুন।",
  // Result pages are thin/duplicate by nature: keep them out of the index but let crawlers follow product links.
  robots: { index: false, follow: true },
};

const POPULAR_TERMS = ["পাঞ্জাবি", "পাওয়ার ব্যাংক", "বাসমতী চাল", "স্মার্টওয়াচ", "যোগা ম্যাট", "মধু"];

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={[{ label: "হোম", href: "/" }, { label: "অনুসন্ধান" }]} />
      <Suspense fallback={<ListingSkeleton />}>
        <SearchResults searchParams={searchParams} />
      </Suspense>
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

async function SearchResults({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const query = parseProductQuery(await searchParams);
  const all = await getAllProducts();
  const base = query.q ? all.filter((p) => matchesText(p, query.q)) : [];

  return (
    <>
      <SearchQueryPublisher query={query.q} />
      <h1 className="mt-3 mb-6 text-3xl font-bold tracking-tight text-ink-900">
        {query.q ? (
          <>
            <span className="[overflow-wrap:anywhere]">“{query.q}”</span> এর ফলাফল
          </>
        ) : (
          "পণ্য খুঁজুন"
        )}
      </h1>

      {!query.q ? (
        <EmptyState
          icon={Search}
          title="কী খুঁজছেন?"
          description="পণ্যের নাম, ব্র্যান্ড বা ক্যাটাগরি লিখে খুঁজুন।"
          action={<PopularTerms />}
        />
      ) : (
        <ProductListing
          basePath="/search"
          query={query}
          baseProducts={base}
          facets={buildFacets(base, collectAttributeKeys(base, 5))}
          emptyTitle="কোনো ফলাফল পাওয়া যায়নি"
          emptyDescription={`“${query.q}” এর সাথে মেলে এমন পণ্য নেই। বানান দেখুন বা অন্য শব্দ লিখে চেষ্টা করুন।`}
          emptyAction={<PopularTerms />}
        />
      )}
    </>
  );
}
