"use client";

import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useLocale } from "@/lib/i18n/use-locale";

export default function ShopLoading() {
  const { pick } = useLocale();
  return (
    <main className="container-page min-h-svh flex-1 space-y-6 py-8" aria-busy="true" aria-label={pick("পাতা লোড হচ্ছে", "Loading page")}>
      <LoadingSkeleton className="h-8 w-64" />
      <LoadingSkeleton className="h-72 w-full" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <LoadingSkeleton key={i} className="h-64" />
        ))}
      </div>
    </main>
  );
}
