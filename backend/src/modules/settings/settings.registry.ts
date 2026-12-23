/**
 * Whitelist of business settings (Agent 06). Each key is one row in `business_settings` (`key`, `value` JSON).
 * Anything not listed here can neither be read nor written through the API.
 *
 * Defaults are EMPTY on purpose: store name, phone numbers, addresses and links are business facts that only the
 * owner can confirm. (Low-stock alert levels live on each product: Product.lowStockThreshold.)
 */
export type SettingKind = "text" | "longText" | "email" | "phone" | "url";
export type SettingGroup = "store" | "contact" | "social" | "seo";

export interface SettingDefinition {
  key: SettingKey;
  group: SettingGroup;
  kind: SettingKind;
  /** Included in the public `GET /content/site` response. */
  public: boolean;
  maxLength?: number;
  defaultValue: string;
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
] as const;

export type SettingKey = (typeof SETTING_KEYS)[number];

export const SETTING_DEFINITIONS: Record<SettingKey, SettingDefinition> = {
  storeName: { key: "storeName", group: "store", kind: "text", public: true, maxLength: 80, defaultValue: "" },
  storeNameEn: { key: "storeNameEn", group: "store", kind: "text", public: true, maxLength: 80, defaultValue: "" },
  tagline: { key: "tagline", group: "store", kind: "text", public: true, maxLength: 160, defaultValue: "" },
  contactEmail: { key: "contactEmail", group: "contact", kind: "email", public: true, maxLength: 160, defaultValue: "" },
  contactPhone: { key: "contactPhone", group: "contact", kind: "phone", public: true, maxLength: 20, defaultValue: "" },
  supportHours: { key: "supportHours", group: "contact", kind: "text", public: true, maxLength: 120, defaultValue: "" },
  address: { key: "address", group: "contact", kind: "longText", public: true, maxLength: 300, defaultValue: "" },
  socialFacebook: { key: "socialFacebook", group: "social", kind: "url", public: true, maxLength: 300, defaultValue: "" },
  socialInstagram: { key: "socialInstagram", group: "social", kind: "url", public: true, maxLength: 300, defaultValue: "" },
  socialYoutube: { key: "socialYoutube", group: "social", kind: "url", public: true, maxLength: 300, defaultValue: "" },
  socialTiktok: { key: "socialTiktok", group: "social", kind: "url", public: true, maxLength: 300, defaultValue: "" },
  socialLinkedin: { key: "socialLinkedin", group: "social", kind: "url", public: true, maxLength: 300, defaultValue: "" },
  seoDefaultTitle: { key: "seoDefaultTitle", group: "seo", kind: "text", public: true, maxLength: 70, defaultValue: "" },
  seoDefaultDescription: { key: "seoDefaultDescription", group: "seo", kind: "longText", public: true, maxLength: 200, defaultValue: "" },
  seoOgImageUrl: { key: "seoOgImageUrl", group: "seo", kind: "url", public: true, maxLength: 500, defaultValue: "" },
};

export type BusinessSettings = Record<SettingKey, string>;

export function isSettingKey(key: string): key is SettingKey {
  return (SETTING_KEYS as readonly string[]).includes(key);
}

export function defaultSettings(): BusinessSettings {
  const out: Record<string, string> = {};
  for (const key of SETTING_KEYS) out[key] = SETTING_DEFINITIONS[key].defaultValue;
  return out as BusinessSettings;
}

/** Coerces a stored JSON value into the setting type; anything unexpected falls back to the default. */
export function coerceSettingValue(key: SettingKey, raw: unknown): string {
  return typeof raw === "string" ? raw : SETTING_DEFINITIONS[key].defaultValue;
}

/** Public projection for the storefront (`GET /content/site`). Empty strings become null so the UI can hide them. */
export interface PublicSiteInfo {
  storeName: string | null;
  storeNameEn: string | null;
  tagline: string | null;
  contact: { email: string | null; phone: string | null; address: string | null; supportHours: string | null };
  social: { facebook: string | null; instagram: string | null; youtube: string | null; tiktok: string | null; linkedin: string | null };
  seo: { defaultTitle: string | null; defaultDescription: string | null; ogImageUrl: string | null };
}

const orNull = (v: string): string | null => (v.trim() !== "" ? v : null);

export function toPublicSiteInfo(s: BusinessSettings): PublicSiteInfo {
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
  };
}
