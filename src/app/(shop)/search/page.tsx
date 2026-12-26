import type { Metadata } from "next";
import { Suspense } from "react";
import { ListingSkeleton } from "@/components/listing/listing-skeleton";
import { getAllProducts } from "@/services/catalog.service";
import {
  buildFacets,
  collectAttributeKeys,
  matchesText,
  parseProductQuery,
  type RawSearchParams,
} from "@/lib/product-query";
import { SearchResultsView, SearchShell } from "./search-view";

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

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <SearchShell>
      <Suspense fallback={<ListingSkeleton />}>
        <SearchResults searchParams={searchParams} />
      </Suspense>
    </SearchShell>
  );
}

async function SearchResults({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const query = parseProductQuery(await searchParams);
  const all = await getAllProducts();
  const base = query.q ? all.filter((p) => matchesText(p, query.q)) : [];

  return (
    <SearchResultsView
      query={query}
      base={base}
      facets={buildFacets(base, collectAttributeKeys(base, 5))}
    />
  );
}
