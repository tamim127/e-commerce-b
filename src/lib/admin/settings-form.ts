/**
 * Settings form model (Agent 06). The admin API returns typed values (text: string, int: number | null,
 * bool: boolean, enum: string); the form edits text in inputs. These helpers convert both ways and run the
 * same checks as the server so most mistakes are shown before saving (the server stays authoritative).
 * Keys and rules mirror backend/src/modules/settings/{settings.registry.ts,dto/update-settings.dto.ts}.
 */

export type SettingValue = string | number | boolean | null;
export type SettingsValues = Record<string, SettingValue>;
export type Draft = Record<string, string>;

export type FieldKind = "text" | "email" | "url" | "httpsUrl" | "tel" | "whatsapp" | "wallet" | "couponCode" | "int" | "bool" | "enum";

export interface FieldDef {
  key: string;
  label: string;
  kind?: FieldKind;
  long?: boolean;
  hint?: string;
  max?: number;
  /** int bounds; `nullable` ints may be left empty (= feature off). */
  min?: number;
  maxValue?: number;
  nullable?: boolean;
  options?: { value: string; label: string }[];
}

export interface FieldGroup {
  title: string;
  description: string;
  fields: FieldDef[];
}

export const COD_ADVANCE_OPTIONS = [
  { value: "off", label: "লাগবে না (সম্পূর্ণ ক্যাশ অন ডেলিভারি)" },
  { value: "delivery", label: "ডেলিভারি চার্জ আগে বিকাশ/নগদ/রকেটে পাঠাতে হবে" },
];

export const FESTIVAL_THEME_OPTIONS = [
  { value: "none", label: "কোনো থিম নয়" },
  { value: "eid", label: "ঈদ" },
  { value: "boishakh", label: "পহেলা বৈশাখ" },
  { value: "victory", label: "বিজয় দিবস" },
  { value: "winter", label: "শীত" },
];

export const SETTINGS_GROUPS: FieldGroup[] = [
  {
    title: "স্টোরের তথ্য",
    description: "স্টোরফ্রন্টে দেখানো নাম ও ট্যাগলাইন।",
    fields: [
      { key: "storeName", label: "স্টোরের নাম (বাংলা)", max: 80 },
      { key: "storeNameEn", label: "স্টোরের নাম (ইংরেজি)", max: 80 },
      { key: "tagline", label: "ট্যাগলাইন", max: 160 },
    ],
  },
  {
    title: "যোগাযোগ",
    description: "গ্রাহকদের জন্য প্রকাশিত যোগাযোগের তথ্য। শুধু নিশ্চিত তথ্য দিন।",
    fields: [
      { key: "contactEmail", label: "সাপোর্ট ইমেইল", kind: "email", max: 160 },
      { key: "contactPhone", label: "হটলাইন / ফোন", kind: "tel", max: 20, hint: "সংখ্যা, +, - ও স্পেস ব্যবহার করা যাবে।" },
      { key: "supportHours", label: "সাপোর্টের সময়", max: 120, hint: "যেমন: শনি–বৃহস্পতি, সকাল ১০টা–সন্ধ্যা ৭টা" },
      { key: "address", label: "ঠিকানা", long: true, max: 300 },
    ],
  },
  {
    title: "চ্যাট বাটন",
    description: "স্টোরফ্রন্টে ভাসমান চ্যাট বাটন। খালি রাখলে সেই বাটন দেখানো হবে না।",
    fields: [
      { key: "chatMessengerUrl", label: "Messenger লিংক", kind: "httpsUrl", max: 300, hint: "যেমন https://m.me/yourpage" },
      { key: "chatWhatsappNumber", label: "WhatsApp নম্বর", kind: "whatsapp", max: 20, hint: "দেশের কোডসহ, যেমন 8801712345678" },
      { key: "chatPhone", label: "কল করার নম্বর", kind: "tel", max: 20 },
    ],
  },
  {
    title: "পেমেন্ট (বিকাশ / নগদ / রকেট সেন্ড মানি)",
    description: "ক্রেতারা আপনার নম্বরে Send Money করে TrxID দেবেন; আপনি ওয়ালেট অ্যাপে মিলিয়ে অর্ডারের পাতা থেকে যাচাই করবেন। যে ওয়ালেটের নম্বর খালি, সেটি চেকআউটে দেখানো হবে না।",
    fields: [
      { key: "walletBkashNumber", label: "বিকাশ নম্বর (পার্সোনাল)", kind: "wallet", max: 20, hint: "যে নম্বরে টাকা আসবে, যেমন 01712345678" },
      { key: "walletNagadNumber", label: "নগদ নম্বর (পার্সোনাল)", kind: "wallet", max: 20, hint: "খালি = নগদ দেখানো হবে না" },
      { key: "walletRocketNumber", label: "রকেট নম্বর (পার্সোনাল)", kind: "wallet", max: 20, hint: "খালি = রকেট দেখানো হবে না" },
      { key: "codAdvanceMode", label: "ক্যাশ অন ডেলিভারিতে অগ্রিম", kind: "enum", options: COD_ADVANCE_OPTIONS, hint: "“ডেলিভারি চার্জ আগে” বেছে নিলে ক্যাশ অন ডেলিভারির ক্রেতাকে শুধু ডেলিভারি চার্জ আগে পাঠাতে হবে, বাকি টাকা পণ্য হাতে পেয়ে। অন্তত একটি ওয়ালেটের নম্বর দেওয়া থাকতে হবে।" },
    ],
  },
  {
    title: "অফার",
    description: "ফ্রি ডেলিভারি সীমা ও নতুন গ্রাহকের স্বাগতম অফার (প্রথম অর্ডারের কুপন)।",
    fields: [
      { key: "freeDeliveryThreshold", label: "ফ্রি ডেলিভারির সীমা (৳)", kind: "int", min: 0, maxValue: 1_000_000, nullable: true, hint: "এর বেশি কিনলে ফ্রি ডেলিভারি বার দেখানো হবে। খালি বা ০ = বন্ধ। (ডেলিভারি চার্জ শিপিং পদ্ধতিতে ঠিক হয়।)" },
      { key: "welcomeOfferEnabled", label: "স্বাগতম অফার পপআপ চালু", kind: "bool", hint: "কুপন কোড ছাড়া পপআপ দেখানো হবে না।" },
      { key: "welcomeOfferCouponCode", label: "স্বাগতম কুপন কোড", kind: "couponCode", max: 40, hint: "মার্কেটিং → কুপনে এই কোডটি থাকতে হবে।" },
      { key: "welcomeOfferHeadline", label: "পপআপ শিরোনাম", max: 80 },
      { key: "welcomeOfferBody", label: "পপআপ বার্তা", long: true, max: 240 },
    ],
  },
  {
    title: "ডেলিভারির সময়",
    description: "পণ্যের পেজে দেখানো আনুমানিক ডেলিভারি সময় (দিন)।",
    fields: [
      { key: "deliveryInsideDhakaMinDays", label: "ঢাকার ভেতরে: সর্বনিম্ন দিন", kind: "int", min: 0, maxValue: 60 },
      { key: "deliveryInsideDhakaMaxDays", label: "ঢাকার ভেতরে: সর্বোচ্চ দিন", kind: "int", min: 0, maxValue: 60 },
      { key: "deliveryOutsideDhakaMinDays", label: "ঢাকার বাইরে: সর্বনিম্ন দিন", kind: "int", min: 0, maxValue: 60 },
      { key: "deliveryOutsideDhakaMaxDays", label: "ঢাকার বাইরে: সর্বোচ্চ দিন", kind: "int", min: 0, maxValue: 60 },
    ],
  },
  {
    title: "উৎসবের থিম",
    description: "স্টোরফ্রন্টের রং ও হালকা সাজসজ্জা উৎসব অনুযায়ী।",
    fields: [{ key: "festivalTheme", label: "থিম", kind: "enum", options: FESTIVAL_THEME_OPTIONS }],
  },
  {
    title: "অপারেশন",
    description: "শুধু অ্যাডমিনে ব্যবহৃত, স্টোরফ্রন্টে দেখানো হয় না।",
    fields: [
      { key: "lowStockThreshold", label: "কম স্টকের ডিফল্ট সীমা", kind: "int", min: 0, maxValue: 100_000, hint: "নতুন পণ্যের ডিফল্ট সীমা; প্রতিটি পণ্যে আলাদা করে বদলানো যায়।" },
      { key: "highValueOrderThreshold", label: "বড় অর্ডারের সতর্কতা (৳)", kind: "int", min: 0, maxValue: 10_000_000, hint: "নতুন গ্রাহকের প্রথম অর্ডার এর বেশি হলে অর্ডারে ঝুঁকি চিহ্ন দেখাবে।" },
      { key: "orderMaxOpenPerPhone", label: "এক ফোন নম্বরে সর্বোচ্চ খোলা অর্ডার", kind: "int", min: 1, maxValue: 50, hint: "ভুয়া অর্ডারে স্টক আটকে যাওয়া ঠেকাতে: একই নম্বরে এতগুলো অর্ডার এখনও নিশ্চিত/প্রস্তুত না হলে নতুন অর্ডার নেওয়া হবে না। ডিফল্ট ৩।" },
      { key: "codAutoCancelHours", label: "অনিশ্চিত COD অর্ডার স্বয়ংক্রিয় বাতিল (ঘণ্টা)", kind: "int", min: 1, maxValue: 720, nullable: true, hint: "খালি = বন্ধ (ডিফল্ট)। চালু করলে যে ক্যাশ-অন-ডেলিভারি অর্ডার এই ঘণ্টার মধ্যে আপনি ফোনে নিশ্চিত করে প্রস্তুত করা শুরু করেননি, সেটি নিজে থেকে বাতিল হবে ও স্টক ফিরে আসবে। সতর্কতা: আসল গ্রাহকের অর্ডারও বাতিল হতে পারে, তাই প্রতিদিন নতুন অর্ডার দেখে নিশ্চিত করুন।" },
    ],
  },
  {
    title: "সোশ্যাল মিডিয়া",
    description: "https:// দিয়ে শুরু করা পূর্ণ লিংক দিন।",
    fields: [
      { key: "socialFacebook", label: "Facebook", kind: "url", max: 300 },
      { key: "socialInstagram", label: "Instagram", kind: "url", max: 300 },
      { key: "socialYoutube", label: "YouTube", kind: "url", max: 300 },
      { key: "socialTiktok", label: "TikTok", kind: "url", max: 300 },
      { key: "socialLinkedin", label: "LinkedIn", kind: "url", max: 300 },
    ],
  },
  {
    title: "SEO ডিফল্ট",
    description: "যেসব পেজে আলাদা SEO তথ্য নেই সেগুলোতে ব্যবহৃত হবে।",
    fields: [
      { key: "seoDefaultTitle", label: "ডিফল্ট শিরোনাম", max: 70 },
      { key: "seoDefaultDescription", label: "ডিফল্ট বিবরণ", long: true, max: 200 },
      { key: "seoOgImageUrl", label: "শেয়ার ছবির লিংক (OG image)", kind: "url", max: 500, hint: "https://… অথবা /media/… লিংক" },
    ],
  },
];

const FIELDS: Record<string, FieldDef> = Object.fromEntries(SETTINGS_GROUPS.flatMap((g) => g.fields).map((f) => [f.key, f]));

export const DAY_RANGES: [string, string][] = [
  ["deliveryInsideDhakaMinDays", "deliveryInsideDhakaMaxDays"],
  ["deliveryOutsideDhakaMinDays", "deliveryOutsideDhakaMaxDays"],
];

/** API values -> input text. */
export function toDraft(values: SettingsValues): Draft {
  const out: Draft = {};
  for (const [k, v] of Object.entries(values)) out[k] = v === null || v === undefined ? "" : String(v);
  return out;
}

/** Bengali digits typed by the user are accepted in number fields. */
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
export function normaliseDigits(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

/** Input text -> API value for one field; `error` when it cannot be converted. */
export function parseField(key: string, text: string): { value: SettingValue; error?: string } {
  const f = FIELDS[key];
  const kind = f?.kind ?? "text";
  const t = text.trim();
  switch (kind) {
    case "bool":
      return { value: text === "true" };
    case "int": {
      if (t === "") return f?.nullable ? { value: null } : { value: null, error: "একটি সংখ্যা দিন।" };
      const n = Number(normaliseDigits(t));
      if (!Number.isInteger(n)) return { value: null, error: "পূর্ণসংখ্যা দিন।" };
      if (n < (f?.min ?? 0) || n > (f?.maxValue ?? Number.MAX_SAFE_INTEGER)) return { value: null, error: `${f?.min ?? 0} থেকে ${f?.maxValue} এর মধ্যে দিন।` };
      return { value: n };
    }
    case "whatsapp": {
      const digits = normaliseDigits(t).replace(/[\s-]/g, "").replace(/^\+/, "");
      if (digits !== "" && !/^[1-9][0-9]{9,14}$/.test(digits)) return { value: digits, error: "দেশের কোডসহ নম্বর দিন, যেমন 8801712345678।" };
      return { value: digits };
    }
    case "wallet": {
      const digits = normaliseDigits(t).replace(/[\s-]/g, "").replace(/^\+?880/, "0");
      if (digits !== "" && !/^01[3-9][0-9]{8,9}$/.test(digits)) return { value: digits, error: "সঠিক মোবাইল নম্বর দিন, যেমন 01712345678।" };
      return { value: digits };
    }
    case "httpsUrl":
      if (t !== "" && !/^https:\/\/[^\s]+\.[^\s]+/.test(t)) return { value: t, error: "সঠিক https:// লিংক দিন।" };
      return { value: t };
    case "couponCode": {
      const code = t.toUpperCase();
      if (code !== "" && !/^[A-Z0-9_-]{3,40}$/.test(code)) return { value: code, error: "কোডে ৩-৪০টি ইংরেজি বড় হাতের অক্ষর, সংখ্যা, _ বা - দিন।" };
      return { value: code };
    }
    default:
      return { value: t };
  }
}

/**
 * Builds the PUT body from the changed fields only and checks it locally (types, bounds, delivery ranges on the
 * merged values). Returns `errors` keyed by field when something is wrong (then do not send).
 */
export function buildPayload(draft: Draft, initial: SettingsValues): { body: SettingsValues; errors: Record<string, string>; changed: string[] } {
  const body: SettingsValues = {};
  const errors: Record<string, string> = {};
  const merged: SettingsValues = { ...initial };
  for (const key of Object.keys(draft)) {
    const r = parseField(key, draft[key]);
    if (r.error) {
      errors[key] = r.error;
      continue;
    }
    merged[key] = r.value;
    if (r.value !== (initial[key] ?? (FIELDS[key]?.kind === "int" || FIELDS[key]?.kind === "bool" ? null : ""))) body[key] = r.value;
  }
  for (const [minKey, maxKey] of DAY_RANGES) {
    const a = merged[minKey];
    const b = merged[maxKey];
    if (typeof a === "number" && typeof b === "number" && a > b && !errors[maxKey]) errors[maxKey] = "সর্বোচ্চ দিন সর্বনিম্ন দিনের চেয়ে কম হতে পারে না।";
  }
  return { body, errors, changed: Object.keys(body) };
}
