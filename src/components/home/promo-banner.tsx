import Image from "next/image";
import Link from "next/link";

export function HomeLifestyleBanner() {
  return (
    <section aria-label="ঘর সাজানোর প্রচারণা" className="container-page mt-12">
      <div className="relative grid overflow-hidden rounded-3xl bg-linear-to-r from-promo-700 to-promo-500 text-white shadow-float md:grid-cols-2">
        <div className="relative z-10 flex flex-col justify-center gap-4 p-8 sm:p-12">
          <p className="text-xs font-semibold tracking-wider text-promo-100 uppercase">হোম ও লাইফস্টাইল</p>
          <h2 className="text-3xl leading-tight font-bold sm:text-4xl">আপনার ঘর হোক আরও সুন্দর</h2>
          <p className="max-w-md text-promo-50">বিছানা, তোয়ালে, দেয়ালের সাজ ও কিচেন — ঘর সাজাতে সব পণ্য এখন বিশেষ দামে।</p>
          <Link href="/category/home-living" className="w-fit rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-promo-700 transition hover:bg-promo-50">
            ঘরের পণ্য দেখুন
          </Link>
        </div>
        <div className="relative min-h-56">
          <Image src="/images/banners/promo-home.svg" alt="" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
        </div>
      </div>
    </section>
  );
}
