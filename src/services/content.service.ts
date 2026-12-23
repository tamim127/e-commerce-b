import { unstable_rethrow } from "next/navigation";
import { IS_DEMO } from "@/config/app-mode";
import { SITE_CONFIG } from "@/config/site";
import * as api from "@/lib/api/catalog";
import type { SiteContent } from "@/lib/api/mappers";

export type { SiteContent };

const fromConfig = (): SiteContent => ({
  supportPhone: SITE_CONFIG.supportPhone,
  supportEmail: SITE_CONFIG.supportEmail,
  supportHours: SITE_CONFIG.supportHours,
  address: SITE_CONFIG.address,
  pickupStoreName: SITE_CONFIG.pickupStoreName,
  socials: { ...SITE_CONFIG.socials },
  stats: [...SITE_CONFIG.stats],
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
    };
  } catch (error) {
    unstable_rethrow(error);
    // Business info is decorative on these pages: log and show only what the deployment configured.
    console.error("[content] GET /content/site failed; using configured values only:", error instanceof Error ? error.message : error);
    return config;
  }
}
