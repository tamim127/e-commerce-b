import { IS_DEMO } from "@/config/app-mode";
import { FLASH_SALE } from "@/config/promotions";
import { flashSaleStatus } from "@/lib/flash-sale";
import * as api from "@/lib/api/catalog";

/**
 * Whether a flash sale is configured at all (dates present and valid). Deliberately clock-free: the page is
 * cached, so "is it live right now" is decided in the browser by FlashSaleGate. Reading the clock here made the
 * section stream in after the shell and shifted the layout.
 * Demo/env-configured window only; production campaigns come from getFlashSaleWindow().
 */
export function isFlashSaleConfigured(): boolean {
  const status = flashSaleStatus(FLASH_SALE.startsAt, FLASH_SALE.endsAt, 0);
  if (status === "invalid") console.warn("[promotions] Flash-sale dates are invalid or inverted; the section is hidden.");
  return status !== "none" && status !== "invalid";
}

export interface FlashSaleWindow {
  startsAt: string;
  endsAt: string;
}

/**
 * The flash-sale window to show, or null. Production: the active campaign from `GET /campaigns/active`
 * (cached, tag `campaigns`, so marketing changes need no rebuild). Demo: the env/sample window.
 * Clock-free like isFlashSaleConfigured(); FlashSaleGate decides "live now" in the browser.
 */
export async function getFlashSaleWindow(): Promise<FlashSaleWindow | null> {
  if (IS_DEMO || !api.isApiConfigured()) {
    return isFlashSaleConfigured() ? { startsAt: FLASH_SALE.startsAt!, endsAt: FLASH_SALE.endsAt! } : null;
  }
  const { flashSale } = await api.getActiveCampaigns();
  if (!flashSale) return null;
  const status = flashSaleStatus(flashSale.startsAt, flashSale.endsAt, 0);
  return status === "none" || status === "invalid" ? null : { startsAt: flashSale.startsAt, endsAt: flashSale.endsAt };
}

/** Home banners from the active campaigns (production only; demo banners are static in the hero). */
export async function getCampaignBanners(): Promise<api.ActiveCampaigns["banners"]> {
  if (IS_DEMO || !api.isApiConfigured()) return [];
  return (await api.getActiveCampaigns()).banners;
}
