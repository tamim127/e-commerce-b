"use client";

import Link from "next/link";
import { SITE_CONFIG } from "@/config/site";
import { Breadcrumb } from "@/components/shared/breadcrumb";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { ShieldCheck, Truck, Headphones, Sparkles } from "lucide-react";
import { useLocale } from "@/lib/i18n/use-locale";

const VALUES = [
  {
    icon: ShieldCheck,
    title: { bn: "বিশ্বস্ততা", en: "Trust" },
    text: { bn: "আসল পণ্য, সঠিক বিবরণ ও স্বচ্ছ মূল্য — এটাই আমাদের প্রতিশ্রুতি।", en: "Genuine products, accurate details and clear prices. That is our promise." },
  },
  {
    icon: Truck,
    title: { bn: "দ্রুত ডেলিভারি", en: "Fast delivery" },
    text: { bn: "ঢাকায় দ্রুত এবং সারা দেশে নির্ভরযোগ্য ডেলিভারি নেটওয়ার্ক।", en: "Quick delivery in Dhaka and a reliable network across the country." },
  },
  {
    icon: Headphones,
    title: { bn: "আন্তরিক সহায়তা", en: "Caring support" },
    text: { bn: "বাংলায় কথা বলা গ্রাহক সেবা, অর্ডার থেকে ডেলিভারি পর্যন্ত পাশে।", en: "Customer care that speaks Bengali, with you from order to delivery." },
  },
  {
    icon: Sparkles,
    title: { bn: "বৈচিত্র্য", en: "Variety" },
    text: { bn: "ফ্যাশন থেকে গ্রোসারি, গ্যাজেট থেকে বই — প্রয়োজনের সব পণ্য এক জায়গায়।", en: "From fashion to groceries, gadgets to books. Everything you need in one place." },
  },
];

/** About page body. `stats` are the owner-approved figures from the site settings (none shown until they exist). */
export function AboutView({ stats }: { stats: Array<{ label: string; value: string }> }) {
  const { pick } = useLocale();
  return (
    <main className="flex-1">
      <section className="glass-bar py-16 sm:py-20">
        <div className="container-page max-w-3xl">
          <Breadcrumb items={[{ label: pick("হোম", "Home"), href: "/" }, { label: pick("আমাদের সম্পর্কে", "About us") }]} />
          <h1 className="mt-5 text-4xl leading-tight font-bold tracking-tight text-ink-900 sm:text-5xl">{pick("প্রতিদিনের প্রয়োজন, এক জায়গায়", "Everyday needs, in one place")}</h1>
          <p className="mt-5 text-lg leading-relaxed text-ink-600">
            {pick(
              `${SITE_CONFIG.name} একটি বহু-ক্যাটাগরির অনলাইন বাজার। আমরা চাই বাংলাদেশের প্রতিটি পরিবার সহজে, নির্ভরযোগ্যভাবে ও ন্যায্য দামে প্রয়োজনীয় পণ্য কিনতে পারুক।`,
              `${SITE_CONFIG.name} is a multi-category online marketplace. We want every family in Bangladesh to buy the things they need easily, reliably and at a fair price.`,
            )}
          </p>
        </div>
      </section>

      <div className="container-page py-12">
        {stats.length > 0 ? (<dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-2xl glass p-6 text-center ">
              <dt className="text-sm text-ink-500">{stat.label}</dt>
              <dd className="mt-1 text-2xl font-bold text-brand-700">{stat.value}</dd>
            </div>
          ))}
        </dl>) : null}

        <section aria-labelledby="values-title" className="mt-14">
          <SectionHeading eyebrow={pick("আমাদের মূল্যবোধ", "Our values")} title={pick("যা আমাদের পরিচালিত করে", "What guides us")} />
          <h2 id="values-title" className="sr-only">{pick("মূল্যবোধ", "Values")}</h2>
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {VALUES.map(({ icon: Icon, title, text }) => (
              <li key={title.en} className="flex min-w-0 gap-4 rounded-2xl glass p-6 [overflow-wrap:anywhere]">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Icon className="size-5" aria-hidden /></span>
                <div className="min-w-0">
                  <h3 className="font-bold text-ink-900">{pick(title.bn, title.en)}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink-600">{pick(text.bn, text.en)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="story-title" className="mt-14 max-w-3xl space-y-4 [overflow-wrap:anywhere] text-[15px] leading-relaxed text-ink-700">
          <h2 id="story-title" className="text-2xl font-bold text-ink-900">{pick("আমাদের যাত্রা", "Our story")}</h2>
          <p>{pick("ছোট একটি দোকান থেকে শুরু করে আমরা বুঝেছি, মানুষ চায় একই জায়গায় বিশ্বাসযোগ্যভাবে সব কিছু খুঁজে পেতে। তাই ফ্যাশন, ইলেকট্রনিকস, হোম লিভিং, গ্রোসারি, বই ও গিফট — সব ক্যাটাগরি একসাথে আনা হয়েছে।", "We started as a small shop and learned that people want to find everything in one trusted place. So fashion, electronics, home living, groceries, books and gifts are all brought together here.")}</p>
          <p>{pick("আমরা প্রতিনিয়ত ডেলিভারি সময়, পণ্যের মান ও গ্রাহক সেবা উন্নত করছি। আপনার মতামত আমাদের পথ দেখায়।", "We keep improving delivery times, product quality and customer care. Your feedback guides our way.")}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button render={<Link href="/categories" />} className="bg-brand-600 text-white hover:bg-brand-700">{pick("কেনাকাটা শুরু করুন", "Start shopping")}</Button>
            <Button render={<Link href="/contact" />} variant="outline" className="h-auto min-h-8 max-w-full shrink whitespace-normal py-2 text-center">{pick("আমাদের সাথে যোগাযোগ করুন", "Contact us")}</Button>
          </div>
        </section>
      </div>
    </main>
  );
}
