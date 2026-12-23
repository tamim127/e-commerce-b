import type { Metadata } from "next";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { SiteFooter } from "@/components/layout/site-footer";
import { Suspense } from "react";
import { SiteHeader, SiteHeaderFallback } from "@/components/layout/site-header";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "পাতাটি পাওয়া যায়নি",
  robots: { index: false, follow: false },
};

/** Global 404: wrapped in the site header/footer so visitors can keep navigating. */
export default function NotFound() {
  return (
    <>
      <Suspense fallback={<SiteHeaderFallback />}>
        <SiteHeader />
      </Suspense>
      <main className="flex flex-1 items-center justify-center px-4 py-20">
        <div className="max-w-md text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-brand-50 text-brand-600">
            <SearchX className="size-8" aria-hidden />
          </span>
          <p className="mt-6 text-sm font-semibold text-brand-700">ভুল ঠিকানা</p>
          <h1 className="mt-2 text-3xl font-bold text-ink-900">পাতাটি খুঁজে পাওয়া যায়নি</h1>
          <p className="mt-3 text-ink-600">লিংকটি হয়তো সরানো হয়েছে বা ভুল লেখা হয়েছে। হোমপেজ থেকে আবার খুঁজে দেখুন।</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button render={<Link href="/" />} className="bg-brand-600 text-white hover:bg-brand-700">হোমপেজে যান</Button>
            <Button render={<Link href="/categories" />} variant="outline">ক্যাটাগরি দেখুন</Button>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
