import Link from "next/link";
import { Gift, Percent, Truck } from "lucide-react";
import { SectionHeading } from "@/components/shared/section-heading";

const OFFERS = [
  { icon: Percent, title: "প্রথম অর্ডারে ১০% ছাড়", code: "BAJAR10", note: "সর্বনিম্ন ৫০০ টাকার অর্ডারে", href: "/cart" },
  { icon: Truck, title: "ফ্রি ডেলিভারি", code: "FREESHIP", note: "১৫০০ টাকার উপরে অর্ডারে", href: "/category/grocery" },
  { icon: Gift, title: "উপহার সেটে বিশেষ ছাড়", code: "GIFT200", note: "২০০ টাকা পর্যন্ত ছাড়", href: "/category/gifts" },
];

export function SpecialOffers() {
  return (
    <section aria-labelledby="offers-title" className="container-page mt-12">
      <SectionHeading eyebrow="বিশেষ অফার" title="আজকের অফারসমূহ" />
      <h2 id="offers-title" className="sr-only">বিশেষ অফারসমূহ</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {OFFERS.map(({ icon: Icon, title, code, note, href }) => (
          <Link key={code} href={href} className="group flex min-w-0 items-center gap-4 rounded-2xl [overflow-wrap:anywhere] border border-dashed border-brand-300 bg-white/55 p-5 backdrop-blur-md transition hover:border-brand-500 hover:bg-brand-50/60">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white transition group-hover:scale-105">
              <Icon className="size-6" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="font-bold text-ink-900">{title}</p>
              <p className="mt-0.5 text-xs text-ink-500">{note}</p>
              <p className="mt-2 inline-block rounded-md bg-ink-100 px-2 py-0.5 [overflow-wrap:anywhere] font-mono text-xs font-semibold text-ink-800">কোড: {code}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
