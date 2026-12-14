import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Truck, Zap } from "lucide-react";

export function HeroBanner() {
  return (
    <section aria-label="প্রধান প্রচারণা" className="container-page grid gap-4 pt-5 lg:grid-cols-[2fr_1fr]">
      <div className="relative min-h-[300px] overflow-hidden rounded-3xl bg-linear-to-br from-brand-800 via-brand-700 to-brand-600 text-white shadow-float sm:min-h-[380px]">
        <Image src="/images/banners/hero-festive.svg" alt="" fill priority sizes="(min-width: 1024px) 66vw, 100vw" className="object-cover opacity-25 mix-blend-luminosity" />
        <div className="relative flex h-full flex-col justify-center gap-5 p-7 sm:p-12">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-promo-500 px-3 py-1 text-xs font-semibold shadow-sm">
            <Zap className="size-3.5" aria-hidden /> বছরশেষের মহা সেল
          </span>
          <h1 className="max-w-lg text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
            প্রতিদিনের প্রয়োজনে <span className="text-promo-200">সেরা দামে</span> কিনুন
          </h1>
          <p className="max-w-md text-sm text-brand-50 sm:text-base">
            ফ্যাশন থেকে গ্রোসারি, গ্যাজেট থেকে গিফট — হাজারো পণ্য এক জায়গায়, ক্যাশ অন ডেলিভারি সহ।
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/categories" className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-brand-800 shadow-sm transition hover:bg-brand-50">
              এখনই কেনাকাটা করুন <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link href="/#flash-sale" className="inline-flex items-center rounded-full border border-white/40 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10">
              ফ্ল্যাশ সেল দেখুন
            </Link>
          </div>
        </div>
      </div>

      <div className="grid gap-4">
        <Link href="/category/electronics" className="group relative flex overflow-hidden rounded-3xl bg-linear-to-br from-sky-600 to-sky-500 p-6 text-white shadow-card transition hover:shadow-card-hover">
          <div>
            <p className="text-xs font-semibold text-sky-100 uppercase">গ্যাজেট উইক</p>
            <p className="mt-1 text-xl font-bold">ইলেকট্রনিকসে ৩০% পর্যন্ত ছাড়</p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold group-hover:underline">দেখুন <ArrowRight className="size-4" aria-hidden /></span>
          </div>
        </Link>
        <div className="flex items-center gap-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-card">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-promo-50 text-promo-600">
            <Truck className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-bold text-ink-900">১৫০০ টাকার উপরে ফ্রি ডেলিভারি</p>
            <p className="mt-0.5 text-sm text-ink-500">ঢাকা ও সারা দেশে নির্ভরযোগ্য ডেলিভারি</p>
          </div>
        </div>
      </div>
    </section>
  );
}
