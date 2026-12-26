"use client";

import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/lib/i18n/use-locale";

/** Body of the 404 page (without header/footer), shared by the root and the (shop) not-found boundaries. */
export function NotFoundContent() {
  const { pick } = useLocale();
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-20">
      <div className="max-w-md text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <SearchX className="size-8" aria-hidden />
        </span>
        <p className="mt-6 text-sm font-semibold text-brand-700">{pick("ভুল ঠিকানা", "Wrong address")}</p>
        <h1 className="mt-2 text-3xl font-bold text-ink-900">{pick("পাতাটি খুঁজে পাওয়া যায়নি", "We couldn't find that page")}</h1>
        <p className="mt-3 text-ink-600">
          {pick(
            "লিংকটি হয়তো সরানো হয়েছে বা ভুল লেখা হয়েছে। হোমপেজ থেকে আবার খুঁজে দেখুন।",
            "The link may have moved or been mistyped. Try again from the homepage.",
          )}
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button render={<Link href="/" />} className="bg-brand-600 text-white hover:bg-brand-700">{pick("হোমপেজে যান", "Go to homepage")}</Button>
          <Button render={<Link href="/categories" />} variant="outline">{pick("ক্যাটাগরি দেখুন", "Browse categories")}</Button>
        </div>
      </div>
    </main>
  );
}
