"use client";

import Link from "next/link";
import { Gift, Percent, Truck } from "lucide-react";
import { SectionHeading } from "@/components/shared/section-heading";
import { useLocale } from "@/lib/i18n/use-locale";

const OFFERS = [
  { icon: Percent, title: { bn: "প্রথম অর্ডারে ১০% ছাড়", en: "10% off your first order" }, code: "BAJAR10", note: { bn: "সর্বনিম্ন ৫০০ টাকার অর্ডারে", en: "On orders of ৳500 or more" }, href: "/cart" },
  { icon: Truck, title: { bn: "ফ্রি ডেলিভারি", en: "Free delivery" }, code: "FREESHIP", note: { bn: "১৫০০ টাকার উপরে অর্ডারে", en: "On orders above ৳1,500" }, href: "/category/grocery" },
  { icon: Gift, title: { bn: "উপহার সেটে বিশেষ ছাড়", en: "Special discount on gift sets" }, code: "GIFT200", note: { bn: "২০০ টাকা পর্যন্ত ছাড়", en: "Up to ৳200 off" }, href: "/category/gifts" },
];

export function SpecialOffers() {
  const { pick } = useLocale();
  return (
    <section aria-labelledby="offers-title" className="container-page mt-12">
      <SectionHeading eyebrow={pick("বিশেষ অফার", "Special offers")} title={pick("আজকের অফারসমূহ", "Today's offers")} />
      <h2 id="offers-title" className="sr-only">{pick("বিশেষ অফারসমূহ", "Special offers")}</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {OFFERS.map(({ icon: Icon, title, code, note, href }) => (
          <Link key={code} href={href} className="group flex min-w-0 items-center gap-4 rounded-2xl [overflow-wrap:anywhere] border border-dashed border-brand-300 bg-white/55 p-5 backdrop-blur-md transition hover:border-brand-500 hover:bg-brand-50/60">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white transition group-hover:scale-105">
              <Icon className="size-6" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="font-bold text-ink-900">{pick(title.bn, title.en)}</p>
              <p className="mt-0.5 text-xs text-ink-500">{pick(note.bn, note.en)}</p>
              <p className="mt-2 inline-block rounded-md bg-ink-100 px-2 py-0.5 [overflow-wrap:anywhere] font-mono text-xs font-semibold text-ink-800">{pick("কোড:", "Code:")} {code}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
