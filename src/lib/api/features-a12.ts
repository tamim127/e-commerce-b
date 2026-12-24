/**
 * Storefront feature settings (Features v2 #1-#8, Agent 12): free-delivery threshold, welcome offer, chat links,
 * delivery estimates and festival theme. They are part of the public site settings, `GET /content/site`
 * (engineering/FEATURES_V2.md, "Public site settings"). Read in the browser only: every consumer is a client
 * component that renders after hydration (popup, chat, progress bar), so no server render waits for it.
 *
 * Missing or invalid values fall back to the documented defaults. Two deliberate exceptions keep offers honest:
 *  - production: a response WITHOUT a `welcomeOffer` object (API not extended yet) or a failed read disables the
 *    welcome popup, so the storefront never advertises a coupon the API may not have;
 *  - chat links are never invented: empty or invalid values hide that button.
 */
import { IS_DEMO } from "@/config/app-mode";
import { SITE_CONFIG } from "@/config/site";
import { apiFetch } from "./client";
import type { ShippingMethodDto } from "./dto";

export const FESTIVAL_THEMES = ["none", "eid", "boishakh", "victory", "winter"] as const;
export type FestivalTheme = (typeof FESTIVAL_THEMES)[number];

export interface DayRange {
  minDays: number;
  maxDays: number;
}

export interface WelcomeOfferSettings {
  enabled: boolean;
  couponCode: string | null;
  headline: string;
  body: string;
}

export interface ChatSettings {
  messengerUrl: string | null;
  /** Digits only, with country code (e.g. 8801XXXXXXXXX). */
  whatsappNumber: string | null;
  /** Dialable phone: digits with an optional leading +. */
  phone: string | null;
}

export interface FeatureSettings {
  /** Cart subtotal (Taka) from which delivery is free; null = no free-delivery offer. */
  freeDeliveryThreshold: number | null;
  welcomeOffer: WelcomeOfferSettings;
  chat: ChatSettings;
  deliveryEstimates: { insideDhaka: DayRange; outsideDhaka: DayRange };
  festivalTheme: FestivalTheme;
}

/** Wire shape of the v2 fields (loosely typed: older APIs omit them, admins may leave them empty). */
export interface FeatureSettingsDto {
  freeDeliveryThreshold?: number | string | null;
  /** Older name, kept as a fallback. */
  freeShippingThreshold?: number | string | null;
  welcomeOffer?: { enabled?: boolean | null; couponCode?: string | null; headline?: string | null; body?: string | null } | null;
  chat?: { messengerUrl?: string | null; whatsappNumber?: string | null; phone?: string | null } | null;
  deliveryEstimates?: {
    insideDhaka?: { minDays?: number | string | null; maxDays?: number | string | null } | null;
    outsideDhaka?: { minDays?: number | string | null; maxDays?: number | string | null } | null;
  } | null;
  festivalTheme?: string | null;
}

const PRODUCTION_WELCOME: WelcomeOfferSettings = {
  enabled: true,
  couponCode: "WELCOME10",
  headline: "প্রথম অর্ডারে ১০% ছাড়!",
  body: "ন্যূনতম ৳৫০০ অর্ডারে সর্বোচ্চ ৳২০০ ছাড়। চেকআউটে কোডটি ব্যবহার করুন।",
};

/** Demo carts validate against src/data/coupons.ts, where BAJAR10 is the working 10% coupon. */
const DEMO_WELCOME: WelcomeOfferSettings = {
  enabled: true,
  couponCode: "BAJAR10",
  headline: "প্রথম অর্ডারে ১০% ছাড়!",
  body: "ন্যূনতম ৳৫০০ অর্ডারে সর্বোচ্চ ৳৩০০ ছাড়। কার্ট পেজে কোডটি ব্যবহার করুন।",
};

const DISABLED_WELCOME: WelcomeOfferSettings = { enabled: false, couponCode: null, headline: "", body: "" };

export const DEFAULT_DELIVERY_ESTIMATES = {
  insideDhaka: { minDays: 1, maxDays: 2 },
  outsideDhaka: { minDays: 3, maxDays: 5 },
} as const satisfies FeatureSettings["deliveryEstimates"];

export const DEFAULT_FREE_DELIVERY_THRESHOLD = SITE_CONFIG.freeShippingThreshold;

// ---------- validation helpers ----------

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

function toAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** https only (contract); anything else is ignored. */
export function safeHttpsUrl(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
}

/** WhatsApp click-to-chat needs the full international number, digits only (8-15 digits, E.164). */
export function normalizeWhatsApp(value: unknown): string | null {
  const digits = text(value).replace(/[\s()+-]/g, "");
  return /^\d{8,15}$/.test(digits) ? digits : null;
}

/** A dialable number for `tel:` (optional leading +, 6-15 digits). */
export function normalizePhone(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  const plus = raw.startsWith("+") ? "+" : "";
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 6 && digits.length <= 15 ? plus + digits : null;
}

function dayRange(value: { minDays?: unknown; maxDays?: unknown } | null | undefined, fallback: DayRange): DayRange {
  const min = Number(value?.minDays);
  const max = Number(value?.maxDays);
  const ok = (n: number) => Number.isInteger(n) && n >= 0 && n <= 60;
  return ok(min) && ok(max) && min <= max ? { minDays: min, maxDays: max } : { ...fallback };
}

function festival(value: unknown): FestivalTheme {
  return (FESTIVAL_THEMES as readonly string[]).includes(value as string) ? (value as FestivalTheme) : "none";
}

function envChat(): ChatSettings {
  return {
    messengerUrl: safeHttpsUrl(process.env.NEXT_PUBLIC_CHAT_MESSENGER_URL),
    whatsappNumber: normalizeWhatsApp(process.env.NEXT_PUBLIC_CHAT_WHATSAPP),
    phone: normalizePhone(process.env.NEXT_PUBLIC_CHAT_PHONE),
  };
}

// ---------- defaults and mapping ----------

/** Settings used in demo mode and before/without an API answer. */
export function defaultFeatureSettings(demo: boolean = IS_DEMO): FeatureSettings {
  return {
    freeDeliveryThreshold: DEFAULT_FREE_DELIVERY_THRESHOLD,
    welcomeOffer: demo ? { ...DEMO_WELCOME } : { ...DISABLED_WELCOME },
    // Demo shows chat only when the deployment sets NEXT_PUBLIC_CHAT_* (never placeholder numbers).
    chat: demo ? envChat() : { messengerUrl: null, whatsappNumber: null, phone: null },
    deliveryEstimates: {
      insideDhaka: { ...DEFAULT_DELIVERY_ESTIMATES.insideDhaka },
      outsideDhaka: { ...DEFAULT_DELIVERY_ESTIMATES.outsideDhaka },
    },
    festivalTheme: "none",
  };
}

export function mapFeatureSettings(dto: FeatureSettingsDto | null | undefined): FeatureSettings {
  const base = defaultFeatureSettings(false);
  if (!dto) return base;

  const threshold =
    dto.freeDeliveryThreshold === null
      ? null // explicitly switched off by the owner
      : (toAmount(dto.freeDeliveryThreshold) ?? toAmount(dto.freeShippingThreshold) ?? DEFAULT_FREE_DELIVERY_THRESHOLD);

  let welcomeOffer = base.welcomeOffer;
  if (dto.welcomeOffer && typeof dto.welcomeOffer === "object") {
    const code = text(dto.welcomeOffer.couponCode).toUpperCase() || null;
    const enabled = dto.welcomeOffer.enabled !== false && code !== null;
    welcomeOffer = enabled
      ? {
          enabled: true,
          couponCode: code,
          headline: text(dto.welcomeOffer.headline) || PRODUCTION_WELCOME.headline,
          body: text(dto.welcomeOffer.body) || "চেকআউটে কোডটি ব্যবহার করুন।",
        }
      : { ...DISABLED_WELCOME };
  }

  const env = envChat();
  return {
    freeDeliveryThreshold: threshold,
    welcomeOffer,
    chat: {
      messengerUrl: safeHttpsUrl(dto.chat?.messengerUrl) ?? env.messengerUrl,
      whatsappNumber: normalizeWhatsApp(dto.chat?.whatsappNumber) ?? env.whatsappNumber,
      phone: normalizePhone(dto.chat?.phone) ?? env.phone,
    },
    deliveryEstimates: {
      insideDhaka: dayRange(dto.deliveryEstimates?.insideDhaka, DEFAULT_DELIVERY_ESTIMATES.insideDhaka),
      outsideDhaka: dayRange(dto.deliveryEstimates?.outsideDhaka, DEFAULT_DELIVERY_ESTIMATES.outsideDhaka),
    },
    festivalTheme: festival(dto.festivalTheme),
  };
}

/** Browser read of the public settings. Never throws: failures give the defaults (welcome offer off). */
/**
 * Free delivery is waived only for a method whose own `freeShippingThreshold` is set (backend
 * `freeDeliveryThresholdFor`, shipping-rules.ts). The bar and cart describe the standard method, so a standard
 * method with a null threshold switches the bar off, even when the owner setting has an amount. Methods that are
 * not sent (read failed or no standard method listed) leave the owner value unchanged: the checkout quote decides.
 */
export function applyStandardMethodWaiver(
  settings: FeatureSettings,
  methods: ReadonlyArray<{ code?: string | null; freeShippingThreshold?: number | string | null }> | null | undefined,
): FeatureSettings {
  const standard = methods?.find((m) => m.code === "standard");
  if (!standard || settings.freeDeliveryThreshold === null) return settings;
  return standard.freeShippingThreshold == null ? { ...settings, freeDeliveryThreshold: null } : settings;
}

export async function fetchFeatureSettings(): Promise<FeatureSettings> {
  if (IS_DEMO) return defaultFeatureSettings(true);
  try {
    const [site, methods] = await Promise.all([
      apiFetch<FeatureSettingsDto>("/content/site", { timeoutMs: 8_000 }),
      apiFetch<ShippingMethodDto[] | { items: ShippingMethodDto[] }>("/shipping/methods", { timeoutMs: 8_000 }).catch(() => null),
    ]);
    const list = Array.isArray(methods) ? methods : methods?.items;
    return applyStandardMethodWaiver(mapFeatureSettings(site), list);
  } catch {
    return defaultFeatureSettings(false);
  }
}

export { PRODUCTION_WELCOME as DEFAULT_WELCOME_OFFER };
