"use client";

import { useLocale } from "@/lib/i18n/use-locale";
import { statusOf, count as bnCount, taka as bnTaka, dateOnly as bnDateOnly, dateTime as bnDateTime } from "@/lib/admin/format";
import { toBengaliDigits } from "@/lib/format";

type StatusTone = "neutral" | "success" | "warning" | "danger" | "info";

/**
 * English text for shared admin labels that live in module-level constants (lib/admin/*). Keyed by the Bengali
 * source string, so the constants stay untouched. Bengali (default) always returns the original text.
 */
const EN_TEXT: Record<string, string> = {
  // Manual wallet (bKash / Nagad / Rocket send money) and COD advance
  "বিকাশ (সেন্ড মানি)": "bKash (send money)",
  "নগদ (সেন্ড মানি)": "Nagad (send money)",
  "রকেট (সেন্ড মানি)": "Rocket (send money)",
  "অর্ডার গ্রহণ করা হয়েছে, পেমেন্ট যাচাইয়ের অপেক্ষায়": "Order received, waiting for payment verification",
  "অর্ডার গ্রহণ করা হয়েছে (ক্যাশ অন ডেলিভারি, ডেলিভারি চার্জ অগ্রিম যাচাইয়ের অপেক্ষায়)": "Order received (cash on delivery, delivery charge advance awaiting verification)",
  "পেমেন্ট যাচাই করা হয়েছে (সেন্ড মানি, স্টাফ নিশ্চিত করেছেন)": "Payment verified (send money, confirmed by staff)",
  "পেমেন্ট যাচাই করা যায়নি। সঠিক TrxID দিয়ে আবার চেষ্টা করুন।": "The payment could not be verified. Try again with the correct TrxID.",
  "পেমেন্ট (বিকাশ / নগদ / রকেট সেন্ড মানি)": "Payments (bKash / Nagad / Rocket send money)",
  "ক্রেতারা আপনার নম্বরে Send Money করে TrxID দেবেন; আপনি ওয়ালেট অ্যাপে মিলিয়ে অর্ডারের পাতা থেকে যাচাই করবেন। যে ওয়ালেটের নম্বর খালি, সেটি চেকআউটে দেখানো হবে না।":
    "Customers send money to your number and give the TrxID; you match it in the wallet app and verify it on the order page. A wallet with an empty number is not shown at checkout.",
  "বিকাশ নম্বর (পার্সোনাল)": "bKash number (personal)",
  "নগদ নম্বর (পার্সোনাল)": "Nagad number (personal)",
  "রকেট নম্বর (পার্সোনাল)": "Rocket number (personal)",
  "যে নম্বরে টাকা আসবে, যেমন 01712345678": "The number that receives the money, e.g. 01712345678",
  "খালি = নগদ দেখানো হবে না": "Empty = Nagad is not shown",
  "খালি = রকেট দেখানো হবে না": "Empty = Rocket is not shown",
  "ক্যাশ অন ডেলিভারিতে অগ্রিম": "Advance on cash on delivery",
  "“ডেলিভারি চার্জ আগে” বেছে নিলে ক্যাশ অন ডেলিভারির ক্রেতাকে শুধু ডেলিভারি চার্জ আগে পাঠাতে হবে, বাকি টাকা পণ্য হাতে পেয়ে। অন্তত একটি ওয়ালেটের নম্বর দেওয়া থাকতে হবে।":
    "With “delivery charge first”, cash-on-delivery customers send only the delivery charge in advance and pay the rest on delivery. At least one wallet number must be set.",
  "লাগবে না (সম্পূর্ণ ক্যাশ অন ডেলিভারি)": "Not needed (full cash on delivery)",
  "ডেলিভারি চার্জ আগে বিকাশ/নগদ/রকেটে পাঠাতে হবে": "Delivery charge must be sent first by bKash / Nagad / Rocket",
  "সঠিক মোবাইল নম্বর দিন, যেমন 01712345678।": "Enter a valid mobile number, e.g. 01712345678.",
  "TrxID যাচাই করুন": "TrxIDs to verify",
  // System notes, reasons and labels the backend stores in Bengali
  "অর্ডার গ্রহণ করা হয়েছে (ক্যাশ অন ডেলিভারি)": "Order received (cash on delivery)",
  "অর্ডার গ্রহণ করা হয়েছে, পেমেন্টের অপেক্ষায়": "Order received, awaiting payment",
  "পেমেন্ট সম্পন্ন হয়েছে (প্রোভাইডার যাচাইকৃত)": "Payment completed (verified with provider)",
  "প্রোভাইডার পেমেন্টটি ব্যর্থ জানিয়েছে": "The provider reported the payment as failed",
  "নির্ধারিত সময়ে পেমেন্ট হয়নি": "Payment not received in time",
  "বাতিল অর্ডারে পেমেন্ট এসেছে: ফেরত দিতে হবে (PAID_AFTER_CANCEL)": "Payment arrived on a cancelled order: refund needed (PAID_AFTER_CANCEL)",
  "স্টাফ বাতিল করেছেন": "Cancelled by staff",
  "এই ফোনের আগের ২টি অর্ডার বাতিল/ফেরত": "2 earlier orders from this phone were cancelled/returned",
  "নতুন গ্রাহকের প্রথম অর্ডার, বেশি মূল্যের": "New customer's first order, high value",
  "২৪ ঘণ্টায় একই ফোন থেকে ৩টি অর্ডার": "3 orders from the same phone within 24 hours",
  "স্ট্যান্ডার্ড ডেলিভারি": "Standard delivery",
  "এক্সপ্রেস ডেলিভারি": "Express delivery",
  "স্টোর পিকআপ": "Store pickup",
  // Courier shipment statuses
  "কুরিয়ারে বুকিং হয়েছে": "Booked with courier",
  "কুরিয়ার পিকআপের অপেক্ষায়": "Awaiting courier pickup",
  "কুরিয়ারের কাছে, পথে আছে": "With courier, in transit",
  "ডেলিভারির জন্য বের হয়েছে": "Out for delivery",
  "কুরিয়ারে সাময়িক হোল্ড": "On hold at courier",
  "আংশিক ডেলিভারি হয়েছে": "Partially delivered",
  "ফেরত আসছে": "Returning",
  "পার্সেল বাতিল": "Parcel cancelled",
  "অবস্থা জানা যাচ্ছে না": "Status unknown",
  // Navigation groups and items
  সারসংক্ষেপ: "Overview",
  ক্যাটালগ: "Catalog",
  বিক্রয়: "Sales",
  স্টোর: "Store",
  ড্যাশবোর্ড: "Dashboard",
  পণ্য: "Products",
  ক্যাটাগরি: "Categories",
  ব্র্যান্ড: "Brands",
  ইনভেন্টরি: "Inventory",
  অর্ডার: "Orders",
  গ্রাহক: "Customers",
  "পরিত্যক্ত কার্ট": "Abandoned carts",
  মার্কেটিং: "Marketing",
  কনটেন্ট: "Content",
  সেটিংস: "Settings",
  প্রশাসন: "Administration",
  // Order status
  "পেমেন্টের অপেক্ষায়": "Awaiting payment",
  নিশ্চিত: "Confirmed",
  "প্রস্তুত হচ্ছে": "Processing",
  "পাঠানো হয়েছে": "Shipped",
  "ডেলিভারি সম্পন্ন": "Delivered",
  বাতিল: "Cancelled",
  ফেরত: "Returned",
  // Payment status
  অপেক্ষমাণ: "Pending",
  অনুমোদিত: "Authorized",
  পরিশোধিত: "Paid",
  ব্যর্থ: "Failed",
  "আংশিক ফেরত": "Partially refunded",
  "ফেরত দেওয়া হয়েছে": "Refunded",
  // Payment providers
  "ক্যাশ অন ডেলিভারি": "Cash on delivery",
  "স্যান্ডবক্স (পরীক্ষা)": "Sandbox (test)",
  বিকাশ: "bKash",
  নগদ: "Nagad",
  // Product status
  খসড়া: "Draft",
  প্রকাশিত: "Published",
  আর্কাইভ: "Archived",
  // Generic statuses
  সক্রিয়: "Active",
  স্থগিত: "Suspended",
  নিষ্ক্রিয়: "Disabled",
  নতুন: "New",
  চলমান: "In progress",
  "সমাধান হয়েছে": "Resolved",
  স্প্যাম: "Spam",
  "নিশ্চিতকরণের অপেক্ষায়": "Awaiting confirmation",
  আনসাবস্ক্রাইব: "Unsubscribed",
  প্রত্যাখ্যাত: "Rejected",
  // Stock movement types
  প্রারম্ভিক: "Opening",
  "অর্ডার বাতিল": "Order cancelled",
  রিস্টক: "Restock",
  সমন্বয়: "Adjustment",
  ক্ষতিগ্রস্ত: "Damaged",
  // Settings screen (lib/admin/settings-form)
  "স্টোরের তথ্য": "Store information",
  "স্টোরফ্রন্টে দেখানো নাম ও ট্যাগলাইন।": "Store name and tagline shown on the storefront.",
  "স্টোরের নাম (বাংলা)": "Store name (Bengali)",
  "স্টোরের নাম (ইংরেজি)": "Store name (English)",
  ট্যাগলাইন: "Tagline",
  যোগাযোগ: "Contact",
  "গ্রাহকদের জন্য প্রকাশিত যোগাযোগের তথ্য। শুধু নিশ্চিত তথ্য দিন।": "Contact details published for customers. Enter only confirmed details.",
  "সাপোর্ট ইমেইল": "Support email",
  "হটলাইন / ফোন": "Hotline / phone",
  "সংখ্যা, +, - ও স্পেস ব্যবহার করা যাবে।": "Digits, +, - and spaces are allowed.",
  "সাপোর্টের সময়": "Support hours",
  "যেমন: শনি–বৃহস্পতি, সকাল ১০টা–সন্ধ্যা ৭টা": "e.g. Sat–Thu, 10 AM–7 PM",
  ঠিকানা: "Address",
  "চ্যাট বাটন": "Chat button",
  "স্টোরফ্রন্টে ভাসমান চ্যাট বাটন। খালি রাখলে সেই বাটন দেখানো হবে না।": "Floating chat button on the storefront. Leave empty to hide it.",
  "Messenger লিংক": "Messenger link",
  "যেমন https://m.me/yourpage": "e.g. https://m.me/yourpage",
  "WhatsApp নম্বর": "WhatsApp number",
  "দেশের কোডসহ, যেমন 8801712345678": "With country code, e.g. 8801712345678",
  "কল করার নম্বর": "Call number",
  অফার: "Offers",
  "ফ্রি ডেলিভারি সীমা ও নতুন গ্রাহকের স্বাগতম অফার (প্রথম অর্ডারের কুপন)।": "Free delivery threshold and welcome offer for new customers (first-order coupon).",
  "ফ্রি ডেলিভারির সীমা (৳)": "Free delivery threshold (৳)",
  "এর বেশি কিনলে ফ্রি ডেলিভারি বার দেখানো হবে। খালি বা ০ = বন্ধ। (ডেলিভারি চার্জ শিপিং পদ্ধতিতে ঠিক হয়।)":
    "Customers spending more than this see the free delivery bar. Empty or 0 = off. (Delivery charges are set per shipping method.)",
  "স্বাগতম অফার পপআপ চালু": "Welcome offer popup on",
  "কুপন কোড ছাড়া পপআপ দেখানো হবে না।": "The popup is not shown without a coupon code.",
  "স্বাগতম কুপন কোড": "Welcome coupon code",
  "মার্কেটিং → কুপনে এই কোডটি থাকতে হবে।": "This code must exist under Marketing → Coupons.",
  "পপআপ শিরোনাম": "Popup headline",
  "পপআপ বার্তা": "Popup message",
  "ডেলিভারির সময়": "Delivery time",
  "পণ্যের পেজে দেখানো আনুমানিক ডেলিভারি সময় (দিন)।": "Estimated delivery time shown on product pages (days).",
  "ঢাকার ভেতরে: সর্বনিম্ন দিন": "Inside Dhaka: minimum days",
  "ঢাকার ভেতরে: সর্বোচ্চ দিন": "Inside Dhaka: maximum days",
  "ঢাকার বাইরে: সর্বনিম্ন দিন": "Outside Dhaka: minimum days",
  "ঢাকার বাইরে: সর্বোচ্চ দিন": "Outside Dhaka: maximum days",
  "উৎসবের থিম": "Festival theme",
  "স্টোরফ্রন্টের রং ও হালকা সাজসজ্জা উৎসব অনুযায়ী।": "Storefront colours and light decoration for the festival.",
  থিম: "Theme",
  "কোনো থিম নয়": "No theme",
  ঈদ: "Eid",
  "পহেলা বৈশাখ": "Pohela Boishakh",
  "বিজয় দিবস": "Victory Day",
  শীত: "Winter",
  "অপারেশন": "Operations",
  "শুধু অ্যাডমিনে ব্যবহৃত, স্টোরফ্রন্টে দেখানো হয় না।": "Used in the admin only, not shown on the storefront.",
  "কম স্টকের ডিফল্ট সীমা": "Default low-stock threshold",
  "নতুন পণ্যের ডিফল্ট সীমা; প্রতিটি পণ্যে আলাদা করে বদলানো যায়।": "Default limit for new products. Each product can be changed separately.",
  "বড় অর্ডারের সতর্কতা (৳)": "High-value order alert (৳)",
  "নতুন গ্রাহকের প্রথম অর্ডার এর বেশি হলে অর্ডারে ঝুঁকি চিহ্ন দেখাবে।": "A new customer's first order above this amount shows a risk flag.",
  "এক ফোন নম্বরে সর্বোচ্চ খোলা অর্ডার": "Max open orders per phone number",
  "ভুয়া অর্ডারে স্টক আটকে যাওয়া ঠেকাতে: একই নম্বরে এতগুলো অর্ডার এখনও নিশ্চিত/প্রস্তুত না হলে নতুন অর্ডার নেওয়া হবে না। ডিফল্ট ৩।":
    "To stop fake orders from locking up stock: new orders are refused while this many orders from the same number are still unconfirmed or not yet processed. Default 3.",
  "অনিশ্চিত COD অর্ডার স্বয়ংক্রিয় বাতিল (ঘণ্টা)": "Auto-cancel unconfirmed COD orders (hours)",
  "খালি = বন্ধ (ডিফল্ট)। চালু করলে যে ক্যাশ-অন-ডেলিভারি অর্ডার এই ঘণ্টার মধ্যে আপনি ফোনে নিশ্চিত করে প্রস্তুত করা শুরু করেননি, সেটি নিজে থেকে বাতিল হবে ও স্টক ফিরে আসবে। সতর্কতা: আসল গ্রাহকের অর্ডারও বাতিল হতে পারে, তাই প্রতিদিন নতুন অর্ডার দেখে নিশ্চিত করুন।":
    "Empty = off (default). When on, cash-on-delivery orders you have not confirmed by phone and started preparing within these hours are cancelled automatically and their stock returned. Warning: genuine customer orders can be cancelled too, so review new orders every day.",
  "সোশ্যাল মিডিয়া": "Social media",
  "https:// দিয়ে শুরু করা পূর্ণ লিংক দিন।": "Enter full links starting with https://.",
  "SEO ডিফল্ট": "Default SEO",
  "যেসব পেজে আলাদা SEO তথ্য নেই সেগুলোতে ব্যবহৃত হবে।": "Used on pages that have no SEO details of their own.",
  "ডিফল্ট শিরোনাম": "Default title",
  "ডিফল্ট বিবরণ": "Default description",
  "শেয়ার ছবির লিংক (OG image)": "Share image link (OG image)",
  "https://… অথবা /media/… লিংক": "https://… or /media/… link",
  // Settings and form validation messages
  "একটি সংখ্যা দিন।": "Enter a number.",
  "পূর্ণসংখ্যা দিন।": "Enter a whole number.",
  "দেশের কোডসহ নম্বর দিন, যেমন 8801712345678।": "Enter the number with country code, e.g. 8801712345678.",
  "সঠিক https:// লিংক দিন।": "Enter a valid https:// link.",
  "কোডে ৩-৪০টি ইংরেজি বড় হাতের অক্ষর, সংখ্যা, _ বা - দিন।": "Use 3–40 uppercase English letters, digits, _ or -.",
  "সর্বোচ্চ দিন সর্বনিম্ন দিনের চেয়ে কম হতে পারে না।": "Maximum days cannot be less than minimum days.",
  "কিছু ঘর সঠিকভাবে পূরণ করা হয়নি। চিহ্নিত ঘরগুলো দেখুন।": "Some fields are not filled in correctly. Check the highlighted fields.",
  "কিছু ঘর সঠিকভাবে পূরণ করা হয়নি। নিচের ত্রুটিগুলো দেখুন।": "Some fields are not filled in correctly. Check the errors below.",
  "সেটিংস সংরক্ষণ করা হয়েছে": "Settings saved",
  // Order risk flags (lib/admin/v2)
  "একই ফোন থেকে ২৪ ঘণ্টায় ৩টির বেশি অর্ডার": "More than 3 orders from the same phone in 24 hours",
  "আগে বাতিল বা ফেরত হওয়া অর্ডার আছে": "Has an earlier cancelled or returned order",
  "নতুন গ্রাহকের বড় অর্ডার": "Large order from a new customer",
  "ঠিকানা অসম্পূর্ণ": "Incomplete address",
  // API and session messages (lib/admin/use-api, session)
  "এই কাজের অনুমতি আপনার নেই।": "You do not have permission for this action.",
  "তথ্যটি পাওয়া যায়নি।": "The item was not found.",
  "সার্ভার সাড়া দিচ্ছে না। আবার চেষ্টা করুন।": "The server is not responding. Try again.",
  "সংযোগে সমস্যা হয়েছে। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।": "Connection problem. Check your internet connection and try again.",
  "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।": "Something went wrong. Try again.",
  "API সার্ভার কনফিগার করা হয়নি (API_INTERNAL_URL)। অ্যাডমিন প্যানেল চালাতে ব্যাকএন্ড চালু করুন।":
    "The API server is not configured (API_INTERNAL_URL). Start the backend to use the admin panel.",
  "সার্ভারের সাথে যোগাযোগ করা যাচ্ছে না। কিছুক্ষণ পরে আবার চেষ্টা করুন।": "Cannot reach the server. Try again in a moment.",
};

export function useAdminI18n() {
  const { locale, pick } = useLocale();
  const en = locale === "en";
  return {
    locale,
    pick,
    /** Shared admin label: English when the admin is in English mode, Bengali otherwise. */
    tx: (bn: string | null | undefined): string => (bn == null ? "" : en ? toEnglish(bn) : bn),
    /** Count with Western digits in English, Bengali digits otherwise. */
    count: (n: number | null | undefined): string => (en ? new Intl.NumberFormat("en-IN").format(typeof n === "number" ? n : 0) : bnCount(n)),
    /** Taka amount with the ৳ sign in both languages. */
    taka: (amount: number | null | undefined): string => (en ? bnTaka(amount).replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))) : bnTaka(amount)),
    /** Plain digits in the current language (Bengali digits in Bengali mode). */
    digits: (value: string | number): string => (en ? String(value) : toBengaliDigits(value)),
    /** Badge props for a status constant from lib/admin/format, with the label translated. */
    status: (map: Record<string, { label: string; tone: StatusTone }>, key: string): { label: string; tone: StatusTone } => {
      const s = statusOf(map, key);
      return { label: EN_TEXT_LOOKUP(s.label, en), tone: s.tone };
    },
    dateTime: (iso: string | null | undefined): string => (en ? formatEn(iso, true) : bnDateTime(iso)),
    dateOnly: (iso: string | null | undefined): string => (en ? formatEn(iso, false) : bnDateOnly(iso)),
  };
}

function EN_TEXT_LOOKUP(bn: string, en: boolean): string {
  return en ? (EN_TEXT[bn] ?? bn) : bn;
}

/** English for a stored Bengali text; "prefix: detail" notes are translated part by part. */
function toEnglish(bn: string): string {
  const direct = EN_TEXT[bn];
  if (direct) return direct;
  const cut = bn.indexOf(": ");
  if (cut > 0) {
    const head = bn.slice(0, cut);
    const tail = bn.slice(cut + 2);
    if (EN_TEXT[head] || EN_TEXT[tail]) return `${EN_TEXT[head] ?? head}: ${EN_TEXT[tail] ?? tail}`;
  }
  return bn;
}

function formatEn(iso: string | null | undefined, withTime: boolean): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return withTime
    ? d.toLocaleString("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", year: "numeric" });
}
