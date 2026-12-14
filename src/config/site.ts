/*
 * Global site identity and business details.
 *
 * PLACEHOLDER VALUES: every entry marked "placeholder" must be replaced with the
 * real business details before launch. Nothing else in the code needs to change.
 */
export const SITE_CONFIG = {
  name: "বাজারপ্লাস", // placeholder brand name
  nameEn: "BajarPlus", // placeholder brand name
  tagline: "সব পণ্য, এক জায়গায়",
  description:
    "ফ্যাশন, ইলেকট্রনিকস, হোম লিভিং, গ্রোসারি, বই ও আরও হাজারো পণ্য — ঢাকা থেকে সারা বাংলাদেশে দ্রুত ডেলিভারি।",
  url: "https://www.example.com", // placeholder domain
  locale: "bn",
  currency: "৳",
  currencyCode: "BDT",
  supportPhone: "+880 9612-000000", // placeholder phone
  supportEmail: "support@example.com", // placeholder email
  supportHours: "শনি–বৃহস্পতি, সকাল ৯টা – রাত ৯টা", // placeholder hours
  address: "ধানমন্ডি, ঢাকা-১২০৫", // placeholder address
  pickupStoreName: "ধানমন্ডি স্টোর", // placeholder pickup point
  socials: {
    facebook: "https://facebook.com", // placeholder page
    instagram: "https://instagram.com", // placeholder page
    youtube: "https://youtube.com", // placeholder page
  },
  stats: [ // placeholder figures, confirm before launch
    { value: "১১+", label: "মূল ক্যাটাগরি" },
    { value: "৬৪ জেলা", label: "ডেলিভারির আওতা" },
    { value: "২৪/৭", label: "অনলাইনে অর্ডার" },
  ],
  freeShippingThreshold: 1500,
  copyrightYear: 2026,
} as const;
