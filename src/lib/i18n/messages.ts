import type { Locale } from "@/stores/locale-store";

/**
 * UI strings by language. Keys are English identifiers; `bn` is the default and the source of truth for wording.
 * Add a key here in both languages before using it in a component.
 */
export const MESSAGES = {
  bn: {
    "nav.account": "অ্যাকাউন্ট ও কার্ট",
    "nav.login": "লগইন",
    "nav.wishlist": "উইশলিস্ট",
    "nav.cart": "কার্ট",
    "nav.wishlistCount": "উইশলিস্ট {count} টি পণ্য",
    "nav.cartCount": "কার্ট {count} টি পণ্য",
    "nav.switchLanguage": "English",
    "nav.switchLanguageLabel": "ইংরেজিতে দেখুন",
    "footer.categories": "ক্যাটাগরি",
    "footer.help": "সহায়তা",
    "footer.contact": "যোগাযোগ",
    "footer.payment": "পেমেন্ট পদ্ধতি",
    "footer.copyright": "© {year} {name}। সর্বস্বত্ব সংরক্ষিত।",
    "footer.location": "ঢাকা, বাংলাদেশ · মূল্য টাকায় (৳)",
    "footer.about": "আমাদের সম্পর্কে",
    "footer.contactUs": "যোগাযোগ",
    "footer.trackOrder": "অর্ডার ট্র্যাক করুন",
    "footer.returns": "রিটার্ন ও রিফান্ড",
    "footer.privacy": "প্রাইভেসি পলিসি",
    "footer.terms": "শর্তাবলি",
    "footer.tagline": "ফ্যাশন, ইলেকট্রনিকস, হোম লিভিং, গ্রোসারি, বই ও আরও হাজারো পণ্য — ঢাকা থেকে সারা বাংলাদেশে দ্রুত ডেলিভারি।",
    "payment.cod": "ক্যাশ অন ডেলিভারি",
    "payment.card": "কার্ড",
  },
  en: {
    "nav.account": "Account & cart",
    "nav.login": "Log in",
    "nav.wishlist": "Wishlist",
    "nav.cart": "Cart",
    "nav.wishlistCount": "Wishlist, {count} products",
    "nav.cartCount": "Cart, {count} products",
    "nav.switchLanguage": "বাংলা",
    "nav.switchLanguageLabel": "Switch to Bangla",
    "footer.categories": "Categories",
    "footer.help": "Help",
    "footer.contact": "Contact",
    "footer.payment": "Payment methods",
    "footer.copyright": "© {year} {name}. All rights reserved.",
    "footer.location": "Dhaka, Bangladesh · Prices in BDT (৳)",
    "footer.about": "About us",
    "footer.contactUs": "Contact",
    "footer.trackOrder": "Track your order",
    "footer.returns": "Returns & refunds",
    "footer.privacy": "Privacy policy",
    "footer.terms": "Terms & conditions",
    "footer.tagline": "Fashion, electronics, home living, grocery, books and thousands more — fast delivery from Dhaka across Bangladesh.",
    "payment.cod": "Cash on delivery",
    "payment.card": "Card",
  },
} as const satisfies Record<Locale, Record<string, string>>;

export type MessageKey = keyof (typeof MESSAGES)["bn"];

/** Looks up a message and fills `{name}` placeholders. Falls back to Bengali if a key is missing in English. */
export function translate(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  let text: string = MESSAGES[locale][key] ?? MESSAGES.bn[key];
  if (vars) {
    for (const [name, value] of Object.entries(vars)) text = text.replace(`{${name}}`, String(value));
  }
  return text;
}
