import type { Metadata } from "next";
import { Suspense } from "react";
import { GiftFinderPanel } from "@/components/gift-finder/gift-finder-panel";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { parseGiftParams, recommendGifts } from "@/lib/gift-finder";
import { getAllCategories, getAllProducts } from "@/services/catalog.service";

export const metadata: Metadata = {
  title: "উপহার খুঁজুন",
  description: "কার জন্য, কত বাজেটে, কোন উপলক্ষে উপহার দেবেন, চারটি প্রশ্নের উত্তরে কেনাকাটার তালিকা।",
  // Result pages depend on the answers in the URL: keep them out of the index.
  robots: { index: false, follow: true },
};

export default function GiftFinderPage({ searchParams }: PageProps<"/gift-finder">) {
  return (
    <main className="container-page flex-1 py-8">
      <Breadcrumb items={[{ label: "হোম", href: "/" }, { label: "উপহার খুঁজুন" }]} />
      <Suspense fallback={<LoadingSkeleton className="mt-6 h-96 w-full" />}>
        <GiftFinderContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function GiftFinderContent({ searchParams }: { searchParams: PageProps<"/gift-finder">["searchParams"] }) {
  const state = parseGiftParams(await searchParams);
  const [products, categories] = await Promise.all([getAllProducts(), getAllCategories()]);
  const results = state.who && state.budget ? recommendGifts(products, categories, state) : null;
  return <GiftFinderPanel state={state} results={results} />;
}
