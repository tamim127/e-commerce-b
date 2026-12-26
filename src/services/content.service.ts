import { unstable_rethrow } from "next/navigation";
import { IS_DEMO } from "@/config/app-mode";
import { SITE_CONFIG } from "@/config/site";
import * as api from "@/lib/api/catalog";
import { DEFAULT_DELIVERY_ESTIMATES, type SiteContent } from "@/lib/api/mappers";
import { toHomeLayout, type HomeLayout } from "@/lib/home-layout";

export type { SiteContent };

const fromConfig = (): SiteContent => ({
  supportPhone: SITE_CONFIG.supportPhone,
  supportEmail: SITE_CONFIG.supportEmail,
  supportHours: SITE_CONFIG.supportHours,
  address: SITE_CONFIG.address,
  pickupStoreName: SITE_CONFIG.pickupStoreName,
  socials: { ...SITE_CONFIG.socials },
  stats: [...SITE_CONFIG.stats],
  // Demo: the contract defaults (FEATURES_V2), so every v2 feature is visible in the demo build.
  freeDeliveryThreshold: SITE_CONFIG.freeShippingThreshold,
  welcomeOffer: { enabled: true, couponCode: "WELCOME10", headline: "প্রথম অর্ডারে ১০% ছাড়", body: "কুপন WELCOME10 ব্যবহার করুন (৳৫০০+ অর্ডারে, সর্বোচ্চ ৳২০০)।" },
  chat: { messengerUrl: null, whatsappNumber: null, phone: null },
  deliveryEstimates: DEFAULT_DELIVERY_ESTIMATES,
  festivalTheme: "none",
});

/**
 * Business information shown on the storefront (contact details, hours, socials, owner-approved stats).
 * Production: `GET /content/site` (managed in the admin settings; cached, tag `content`). Values the owner has
 * not entered are empty strings and the UI hides them; an explicit NEXT_PUBLIC_* env value fills a gap.
 * Demo: SITE_CONFIG (clearly fake placeholders).
 */
export async function getSiteInfo(): Promise<SiteContent> {
  const config = fromConfig();
  if (IS_DEMO || !api.isApiConfigured()) return config;
  try {
    const remote = await api.getSiteContent();
    return {
      supportPhone: remote.supportPhone || config.supportPhone,
      supportEmail: remote.supportEmail || config.supportEmail,
      supportHours: remote.supportHours || config.supportHours,
      address: remote.address || config.address,
      pickupStoreName: remote.pickupStoreName || config.pickupStoreName,
      socials: {
        facebook: remote.socials.facebook || config.socials.facebook,
        instagram: remote.socials.instagram || config.socials.instagram,
        youtube: remote.socials.youtube || config.socials.youtube,
      },
      stats: remote.stats,
      freeDeliveryThreshold: remote.freeDeliveryThreshold,
      welcomeOffer: remote.welcomeOffer,
      chat: remote.chat,
      deliveryEstimates: remote.deliveryEstimates,
      festivalTheme: remote.festivalTheme,
    };
  } catch (error) {
    unstable_rethrow(error);
    // Business info is decorative on these pages: log and show only what the deployment configured.
    console.error("[content] GET /content/site failed; using configured values only:", error instanceof Error ? error.message : error);
    return config;
  }
}

/**
 * Home page layout from the admin's homepage builder. Demo, no API or a failed read: the default layout
 * (the storefront keeps working; the failure is logged, not cached).
 */
export async function getHomeLayoutView(): Promise<HomeLayout> {
  if (IS_DEMO || !api.isApiConfigured()) return toHomeLayout(null);
  try {
    return toHomeLayout(await api.getHomeLayout());
  } catch (error) {
    unstable_rethrow(error);
    console.error("[content] home layout unavailable, using the default layout", error);
    return toHomeLayout(null);
  }
}
