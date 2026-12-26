/**
 * Whitelist of business settings (Agent 06). Each key is one row in `business_settings` (`key`, `value` JSON).
 * Anything not listed here can neither be read nor written through the API.
 *
 * Business facts (store name, phone numbers, addresses, links) default to EMPTY: only the owner can confirm them.
 * Operational settings added in features v2 (engineering/FEATURES_V2.md) have the contract's sensible defaults.
 *
 * Storage: text values are JSON strings, numbers JSON numbers, flags JSON booleans. Other modules read some keys
 * directly: `lowStockThreshold` (A04, default for new products) and `highValueOrderThreshold` (A05 risk flag).
 */
export type SettingKind = "text" | "longText" | "email" | "phone" | "url" | "int" | "bool" | "enum";
export type SettingGroup =
  "store" | "contact" | "social" | "seo" | "offers" | "chat" | "delivery" | "appearance" | "operations" | "payments";
export type SettingValue = string | number | boolean | null;

/** Cash on delivery advance: "off" = none, "delivery" = the delivery charge is paid in advance by wallet send money. */
export const COD_ADVANCE_MODES = ["off", "delivery"] as const;
export type CodAdvanceMode = (typeof COD_ADVANCE_MODES)[number];

export const FESTIVAL_THEMES = ["none", "eid", "boishakh", "victory", "winter"] as const;
export type FestivalTheme = (typeof FESTIVAL_THEMES)[number];

export interface SettingDefinition {
  key: SettingKey;
  group: SettingGroup;
  kind: SettingKind;
  /** Stored with isPublic=true (the public projection below decides what the storefront sees). */
  public: boolean;
  maxLength?: number;
  /** int: inclusive bounds; `nullable` ints accept null (= feature off). */
  min?: number;
  max?: number;
  nullable?: boolean;
  options?: readonly string[];
  defaultValue: SettingValue;
}

export const SETTING_KEYS = [
  "storeName",
  "storeNameEn",
  "tagline",
  "contactEmail",
  "contactPhone",
  "supportHours",
  "address",
  "socialFacebook",
  "socialInstagram",
  "socialYoutube",
  "socialTiktok",
  "socialLinkedin",
  "seoDefaultTitle",
  "seoDefaultDescription",
  "seoOgImageUrl",
  // features v2
  "freeDeliveryThreshold",
  "welcomeOfferEnabled",
  "welcomeOfferCouponCode",
  "welcomeOfferHeadline",
  "welcomeOfferBody",
  "chatMessengerUrl",
  "chatWhatsappNumber",
  "chatPhone",
  "deliveryInsideDhakaMinDays",
  "deliveryInsideDhakaMaxDays",
  "deliveryOutsideDhakaMinDays",
  "deliveryOutsideDhakaMaxDays",
  "festivalTheme",
  "highValueOrderThreshold",
  "lowStockThreshold",
  // order-spam protection (hardening, H2)
  "orderMaxOpenPerPhone",
  "codAutoCancelHours",
  // manual wallet "send money" payments
  "walletBkashNumber",
  "walletNagadNumber",
  "walletRocketNumber",
  "codAdvanceMode",
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];

const text = (
  key: SettingKey,
  group: SettingGroup,
  kind: SettingKind,
  maxLength: number,
  defaultValue: SettingValue = "",
  pub = true,
): SettingDefinition => ({
  key,
  group,
  kind,
  public: pub,
  maxLength,
  defaultValue,
});
const int = (
  key: SettingKey,
  group: SettingGroup,
  min: number,
  max: number,
  defaultValue: number | null,
  opts: { nullable?: boolean; public?: boolean } = {},
): SettingDefinition => ({
  key,
  group,
  kind: "int",
  public: opts.public ?? true,
  min,
  max,
  nullable: opts.nullable,
  defaultValue,
});

export const SETTING_DEFINITIONS: Record<SettingKey, SettingDefinition> = {
  storeName: text("storeName", "store", "text", 80),
  storeNameEn: text("storeNameEn", "store", "text", 80),
  tagline: text("tagline", "store", "text", 160),
  contactEmail: text("contactEmail", "contact", "email", 160),
  contactPhone: text("contactPhone", "contact", "phone", 20),
  supportHours: text("supportHours", "contact", "text", 120),
  address: text("address", "contact", "longText", 300),
  socialFacebook: text("socialFacebook", "social", "url", 300),
  socialInstagram: text("socialInstagram", "social", "url", 300),
  socialYoutube: text("socialYoutube", "social", "url", 300),
  socialTiktok: text("socialTiktok", "social", "url", 300),
  socialLinkedin: text("socialLinkedin", "social", "url", 300),
  seoDefaultTitle: text("seoDefaultTitle", "seo", "text", 70),
  seoDefaultDescription: text("seoDefaultDescription", "seo", "longText", 200),
  seoOgImageUrl: text("seoOgImageUrl", "seo", "url", 500),

  freeDeliveryThreshold: int("freeDeliveryThreshold", "offers", 0, 1_000_000, 1500, { nullable: true }),
  welcomeOfferEnabled: { key: "welcomeOfferEnabled", group: "offers", kind: "bool", public: true, defaultValue: true },
  welcomeOfferCouponCode: text("welcomeOfferCouponCode", "offers", "text", 40, "WELCOME10"),
  welcomeOfferHeadline: text("welcomeOfferHeadline", "offers", "text", 80, "প্রথম অর্ডারে ১০% ছাড়!"),
  welcomeOfferBody: text("welcomeOfferBody", "offers", "longText", 240, "স্বাগতম! প্রথম অর্ডারে কুপন কোডটি ব্যবহার করুন।"),
  chatMessengerUrl: text("chatMessengerUrl", "chat", "url", 300),
  chatWhatsappNumber: text("chatWhatsappNumber", "chat", "phone", 16),
  chatPhone: text("chatPhone", "chat", "phone", 20),
  deliveryInsideDhakaMinDays: int("deliveryInsideDhakaMinDays", "delivery", 0, 60, 1),
  deliveryInsideDhakaMaxDays: int("deliveryInsideDhakaMaxDays", "delivery", 0, 60, 2),
  deliveryOutsideDhakaMinDays: int("deliveryOutsideDhakaMinDays", "delivery", 0, 60, 3),
  deliveryOutsideDhakaMaxDays: int("deliveryOutsideDhakaMaxDays", "delivery", 0, 60, 5),
  festivalTheme: { key: "festivalTheme", group: "appearance", kind: "enum", public: true, options: FESTIVAL_THEMES, defaultValue: "none" },
  highValueOrderThreshold: int("highValueOrderThreshold", "operations", 0, 10_000_000, 10000, { public: false }),
  lowStockThreshold: int("lowStockThreshold", "operations", 0, 100_000, 5, { public: false }),
  /** Open (unconfirmed) orders one phone number may hold at once: PENDING_PAYMENT orders and COD orders staff have not moved to PROCESSING. */
  orderMaxOpenPerPhone: int("orderMaxOpenPerPhone", "operations", 1, 50, 3, { public: false }),
  /** null = off (default). Otherwise COD orders still CONFIRMED (never phone-confirmed / processed by staff) after this many hours are cancelled and their stock released. */
  /** The store's own bKash/Nagad/Rocket number customers send money to; a wallet is offered at checkout only while its number is set. Served through GET /payments/methods. */
  walletBkashNumber: text("walletBkashNumber", "payments", "phone", 20, "", false),
  walletNagadNumber: text("walletNagadNumber", "payments", "phone", 20, "", false),
  walletRocketNumber: text("walletRocketNumber", "payments", "phone", 20, "", false),
  codAdvanceMode: {
    key: "codAdvanceMode",
    group: "payments",
    kind: "enum",
    public: false,
    options: COD_ADVANCE_MODES,
    defaultValue: "off",
  },
  codAutoCancelHours: int("codAutoCancelHours", "operations", 1, 720, null, { nullable: true, public: false }),
};

/** Pairs that must satisfy min <= max (checked on the merged result of an update). */
export const DAY_RANGES: readonly [SettingKey, SettingKey][] = [
  ["deliveryInsideDhakaMinDays", "deliveryInsideDhakaMaxDays"],
  ["deliveryOutsideDhakaMinDays", "deliveryOutsideDhakaMaxDays"],
];

export type BusinessSettings = Record<SettingKey, SettingValue>;

export function isSettingKey(key: string): key is SettingKey {
  return (SETTING_KEYS as readonly string[]).includes(key);
}

export function defaultSettings(): BusinessSettings {
  const out: Record<string, SettingValue> = {};
  for (const key of SETTING_KEYS) out[key] = SETTING_DEFINITIONS[key].defaultValue;
  return out as BusinessSettings;
}

/** Coerces a stored JSON value into the setting type; anything unexpected falls back to the default. */
export function coerceSettingValue(key: SettingKey, raw: unknown): SettingValue {
  const def = SETTING_DEFINITIONS[key];
  switch (def.kind) {
    case "int":
      if (raw === null && def.nullable) return null;
      return typeof raw === "number" && Number.isInteger(raw) && raw >= (def.min ?? 0) && raw <= (def.max ?? Infinity)
        ? raw
        : def.defaultValue;
    case "bool":
      return typeof raw === "boolean" ? raw : def.defaultValue;
    case "enum":
      return typeof raw === "string" && (def.options ?? []).includes(raw) ? raw : def.defaultValue;
    default:
      return typeof raw === "string" ? raw : def.defaultValue;
  }
}

/** Public projection for the storefront (`GET /content/site`). Empty strings become null so the UI can hide them. */
export interface PublicSiteInfo {
  storeName: string | null;
  storeNameEn: string | null;
  tagline: string | null;
  contact: { email: string | null; phone: string | null; address: string | null; supportHours: string | null };
  social: { facebook: string | null; instagram: string | null; youtube: string | null; tiktok: string | null; linkedin: string | null };
  seo: { defaultTitle: string | null; defaultDescription: string | null; ogImageUrl: string | null };
  // features v2 (FEATURES_V2.md "Public site settings")
  freeDeliveryThreshold: number | null;
  welcomeOffer: { enabled: boolean; couponCode: string | null; headline: string; body: string };
  chat: { messengerUrl: string | null; whatsappNumber: string | null; phone: string | null };
  deliveryEstimates: { insideDhaka: { minDays: number; maxDays: number }; outsideDhaka: { minDays: number; maxDays: number } };
  festivalTheme: FestivalTheme;
}

const str = (v: SettingValue): string => (typeof v === "string" ? v : "");
const orNull = (v: SettingValue): string | null => (str(v).trim() !== "" ? str(v) : null);
const num = (v: SettingValue, fallback: number): number => (typeof v === "number" ? v : fallback);

export function toPublicSiteInfo(s: BusinessSettings): PublicSiteInfo {
  const threshold = s.freeDeliveryThreshold;
  const couponCode = orNull(s.welcomeOfferCouponCode);
  return {
    storeName: orNull(s.storeName),
    storeNameEn: orNull(s.storeNameEn),
    tagline: orNull(s.tagline),
    contact: {
      email: orNull(s.contactEmail),
      phone: orNull(s.contactPhone),
      address: orNull(s.address),
      supportHours: orNull(s.supportHours),
    },
    social: {
      facebook: orNull(s.socialFacebook),
      instagram: orNull(s.socialInstagram),
      youtube: orNull(s.socialYoutube),
      tiktok: orNull(s.socialTiktok),
      linkedin: orNull(s.socialLinkedin),
    },
    seo: {
      defaultTitle: orNull(s.seoDefaultTitle),
      defaultDescription: orNull(s.seoDefaultDescription),
      ogImageUrl: orNull(s.seoOgImageUrl),
    },
    // 0 or null both mean "no free-delivery offer" (bar hidden).
    freeDeliveryThreshold: typeof threshold === "number" && threshold > 0 ? threshold : null,
    // An offer without a code cannot be redeemed: shown as disabled.
    welcomeOffer: {
      enabled: s.welcomeOfferEnabled === true && couponCode !== null,
      couponCode,
      headline: str(s.welcomeOfferHeadline),
      body: str(s.welcomeOfferBody),
    },
    chat: { messengerUrl: orNull(s.chatMessengerUrl), whatsappNumber: orNull(s.chatWhatsappNumber), phone: orNull(s.chatPhone) },
    deliveryEstimates: {
      insideDhaka: { minDays: num(s.deliveryInsideDhakaMinDays, 1), maxDays: num(s.deliveryInsideDhakaMaxDays, 2) },
      outsideDhaka: { minDays: num(s.deliveryOutsideDhakaMinDays, 3), maxDays: num(s.deliveryOutsideDhakaMaxDays, 5) },
    },
    festivalTheme: (FESTIVAL_THEMES as readonly string[]).includes(str(s.festivalTheme)) ? (s.festivalTheme as FestivalTheme) : "none",
  };
}
