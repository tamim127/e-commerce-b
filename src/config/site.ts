/*
 * Global site identity and business details.
 *
 * PLACEHOLDER VALUES: every entry marked "placeholder" must be replaced with the
 * real business details before launch. Nothing else in the code needs to change.
 */
import { IS_DEMO } from "@/config/app-mode";

/** Environment value, or (demo mode only) a clearly fake placeholder. Production never shows placeholder business data. */
const envOr = (value: string | undefined, demo: string) => (value?.trim() ? value.trim() : IS_DEMO ? demo : "");

export const SITE_CONFIG = {
  name: "ক্রয়বেলা",
  nameEn: "KroyBela",
  tagline: "সব পণ্য, এক জায়গায়",
  description:
    "ফ্যাশন, ইলেকট্রনিকস, হোম লিভিং, গ্রোসারি, বই ও আরও হাজারো পণ্য — ঢাকা থেকে সারা বাংলাদেশে দ্রুত ডেলিভারি।",
  // Set NEXT_PUBLIC_SITE_URL to the real production origin (see .env.example). The localhost fallback only serves local builds.
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
  locale: "bn",
  currency: "৳",
  currencyCode: "BDT",
  supportPhone: envOr(process.env.NEXT_PUBLIC_SUPPORT_PHONE, "+880 9612-000000"), // demo placeholder
  supportEmail: envOr(process.env.NEXT_PUBLIC_SUPPORT_EMAIL, "support@example.com"), // demo placeholder
  supportHours: envOr(process.env.NEXT_PUBLIC_SUPPORT_HOURS, "শনি–বৃহস্পতি, সকাল ৯টা – রাত ৯টা"), // demo placeholder
  address: envOr(process.env.NEXT_PUBLIC_ADDRESS, "ধানমন্ডি, ঢাকা-১২০৫"), // demo placeholder
  pickupStoreName: envOr(process.env.NEXT_PUBLIC_PICKUP_STORE, "ধানমন্ডি স্টোর"), // demo placeholder
  socials: {
    facebook: envOr(process.env.NEXT_PUBLIC_FACEBOOK_URL, "https://facebook.com"), // demo placeholder
    instagram: envOr(process.env.NEXT_PUBLIC_INSTAGRAM_URL, "https://instagram.com"), // demo placeholder
    youtube: envOr(process.env.NEXT_PUBLIC_YOUTUBE_URL, "https://youtube.com"), // demo placeholder
  },
  // Unverified figures: demo only. Add real, owner-approved figures before showing any.
  stats: IS_DEMO
    ? [
        { value: "১১+", label: "মূল ক্যাটাগরি" },
        { value: "৬৪ জেলা", label: "ডেলিভারির আওতা" },
        { value: "২৪/৭", label: "অনলাইনে অর্ডার" },
      ]
    : [],
  freeShippingThreshold: 1500,
  copyrightYear: 2026,
} as const;
