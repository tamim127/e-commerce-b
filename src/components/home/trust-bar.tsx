"use client";

import { Banknote, Clock, Gift, Headphones, RotateCcw, ShieldCheck, Star, Truck, type LucideIcon } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { useLocale } from "@/lib/i18n/use-locale";
import type { TrustIcon, TrustItemView } from "@/lib/home-layout";

const ICONS: Record<TrustIcon, LucideIcon> = { truck: Truck, wallet: Banknote, rotate: RotateCcw, headset: Headphones, shield: ShieldCheck, gift: Gift, clock: Clock, star: Star };

const ITEMS = [
  { icon: Truck, title: { bn: "দ্রুত ডেলিভারি", en: "Fast delivery" }, text: { bn: "ঢাকায় ১–২ দিন, সারা দেশে ৩–৫ দিন", en: "Dhaka in 1–2 days, nationwide in 3–5" } },
  { icon: Banknote, title: { bn: "ক্যাশ অন ডেলিভারি", en: "Cash on delivery" }, text: { bn: "পণ্য হাতে পেয়ে টাকা পরিশোধ", en: "Pay when your order arrives" } },
  { icon: RotateCcw, title: { bn: "৭ দিনের রিটার্ন", en: "7-day returns" }, text: { bn: "শর্ত সাপেক্ষে সহজ ফেরত", en: "Easy returns, subject to terms" } },
  { icon: Headphones, title: { bn: "বাংলায় সাপোর্ট", en: "Support in Bangla & English" }, text: { bn: SITE_CONFIG.supportHours || "যোগাযোগ পাতায় দেখুন", en: SITE_CONFIG.supportHours || "See the contact page" } },
];

/** Service promises under the hero. The owner's own items (homepage builder) replace the defaults when set. */
export function TrustBar({ items }: { items?: TrustItemView[] } = {}) {
  const { pick } = useLocale();
  const list = items && items.length > 0 ? items.map((i) => ({ icon: ICONS[i.icon], title: i.title, text: i.text ?? { bn: "", en: "" } })) : ITEMS;
  return (
    <section aria-label={pick("আমাদের সেবা", "Our services")} className="glass-bar">
      <ul className={`container-page grid grid-cols-2 gap-x-4 gap-y-5 py-6 ${list.length >= 4 ? "lg:grid-cols-4" : list.length === 3 ? "lg:grid-cols-3" : ""}`}>
        {list.map(({ icon: Icon, title, text }) => (
          <li key={title.bn} className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <span className="block text-sm font-semibold text-ink-900">{pick(title.bn, title.en)}</span>
              <span className="block text-xs leading-relaxed text-ink-500">{pick(text.bn, text.en)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
