import { unstable_rethrow } from "next/navigation";
import { IS_DEMO } from "@/config/app-mode";
import { FLASH_SALE } from "@/config/promotions";
import { flashSaleStatus } from "@/lib/flash-sale";
import * as api from "@/lib/api/catalog";
import { saleHeadline, summarizeSale, type SaleHeadline, type SaleSummary } from "@/lib/sale";
import type { Product } from "@/types";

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
  let flashSale: api.ActiveCampaigns["flashSale"];
  try {
    ({ flashSale } = await api.getActiveCampaigns());
  } catch (error) {
    unstable_rethrow(error);
    // The flash sale is optional on the home page: an API outage hides the section instead of failing the page.
    console.error("[promotions] GET /campaigns/active failed; flash sale hidden:", error instanceof Error ? error.message : error);
    return null;
  }
  if (!flashSale) return null;
  const status = flashSaleStatus(flashSale.startsAt, flashSale.endsAt, 0);
  return status === "none" || status === "invalid" ? null : { startsAt: flashSale.startsAt, endsAt: flashSale.endsAt };
}

/** Home banners from the active campaigns (production only; demo banners are static in the hero). */
export async function getCampaignBanners(): Promise<api.ActiveCampaigns["banners"]> {
  if (IS_DEMO || !api.isApiConfigured()) return [];
  return (await api.getActiveCampaigns()).banners;
}

export interface ActiveSale {
  id: string;
  name: string;
  title: string | null;
  subtitle: string | null;
  startsAt: string;
  endsAt: string;
  /** Published campaign products, as priced by the API. */
  products: Product[];
  summary: SaleSummary;
  headline: SaleHeadline;
}

/**
 * The running store-wide sale (the active FLASH_SALE campaign) for the hero banner, the sale strip and /sale, or null.
 * Production only. Clock-free like getFlashSaleWindow(): the page is cached, so "has it ended" is decided in the browser
 * (SaleGate / useSaleLive). The headline percentage and the "all products" claim are computed from the API's prices.
 */
export async function getActiveSale(): Promise<ActiveSale | null> {
  if (IS_DEMO || !api.isApiConfigured()) return null;
  let flashSale: api.ActiveCampaigns["flashSale"];
  try {
    ({ flashSale } = await api.getActiveCampaigns());
  } catch (error) {
    unstable_rethrow(error);
    console.error("[promotions] GET /campaigns/active failed; sale banner hidden:", error instanceof Error ? error.message : error);
    return null;
  }
  if (!flashSale?.id) return null;
  const status = flashSaleStatus(flashSale.startsAt, flashSale.endsAt, 0);
  if (status === "none" || status === "invalid") return null;
  const products = flashSale.products.filter((p) => p.isActive);
  let catalogue: Product[] | null = null;
  try {
    catalogue = await api.listProducts({});
  } catch (error) {
    unstable_rethrow(error);
    catalogue = null; // unknown catalogue: never claim "all products"
  }
  const summary = summarizeSale(flashSale.id, products, catalogue);
  if (!summary) return null;
  return {
    id: flashSale.id,
    name: flashSale.name,
    title: flashSale.title,
    subtitle: flashSale.subtitle,
    startsAt: flashSale.startsAt,
    endsAt: flashSale.endsAt,
    products,
    summary,
    headline: saleHeadline(summary),
  };
}
