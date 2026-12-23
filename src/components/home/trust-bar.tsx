import { Banknote, Headphones, RotateCcw, Truck } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";

const ITEMS = [
  { icon: Truck, title: "দ্রুত ডেলিভারি", text: "ঢাকায় ১–২ দিন, সারা দেশে ৩–৫ দিন" },
  { icon: Banknote, title: "ক্যাশ অন ডেলিভারি", text: "পণ্য হাতে পেয়ে টাকা পরিশোধ" },
  { icon: RotateCcw, title: "৭ দিনের রিটার্ন", text: "শর্ত সাপেক্ষে সহজ ফেরত" },
  { icon: Headphones, title: "বাংলায় সাপোর্ট", text: SITE_CONFIG.supportHours || "যোগাযোগ পাতায় দেখুন" },
];

export function TrustBar() {
  return (
    <section aria-label="আমাদের সেবা" className="glass-bar">
      <ul className="container-page grid grid-cols-2 gap-x-4 gap-y-5 py-6 lg:grid-cols-4">
        {ITEMS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <span className="block text-sm font-semibold text-ink-900">{title}</span>
              <span className="block text-xs leading-relaxed text-ink-500">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
