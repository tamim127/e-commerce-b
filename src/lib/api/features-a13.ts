/**
 * Agent 13 API reads (Features v2): frequently bought together (#10) and today's deal (#14).
 *
 * Both are public catalogue reads made by the Next server inside `"use cache"` (shared by all users, so no client
 * IP is forwarded; `internalCaller` like the other catalogue reads). Neither may break the page that shows it:
 *  - endpoint missing (404 until A14 ships it) or no API configured -> empty result, section hidden;
 *  - any other failure -> logged, empty result cached for seconds only (a dynamic hole during prerender).
 * Prices, stock and dates are shown exactly as the API returns them; nothing is invented client-side.
 */
import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { ApiError } from "@/types/api";
import type { Product } from "@/types";
import { deferApiReadDuringBuild } from "./build-phase";
import { apiFetch } from "./client";
import type { ProductSummaryDto } from "./dto";
import { mapProduct, mapProducts, toNumber } from "./mappers";

const READ_TIMEOUT_MS = 8_000;
/** Contract: at most 3 bought-together items. */
export const BOUGHT_TOGETHER_MAX = 3;

export function isFeatureApiConfigured(): boolean {
  return Boolean(process.env.API_INTERNAL_URL?.trim());
}

// ---------------------------------------------------------------------------------------------------------------
// Wire shapes (contract in engineering/FEATURES_V2.md)

export interface BoughtTogetherDto {
  items?: ProductSummaryDto[] | null;
}

export interface TodayDealDto {
  product?: ProductSummaryDto | null;
  dealPrice?: number | string | null;
  regularPrice?: number | string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  stockLeft?: number | string | null;
}

export interface TodayDeal {
  product: Product;
  dealPrice: number;
  regularPrice: number;
  startsAt: string | null;
  endsAt: string;
  /** Real remaining deal stock from the API; null = not limited / not reported (then nothing is shown). */
  stockLeft: number | null;
}

// ---------------------------------------------------------------------------------------------------------------
// Pure mappers (unit tested)

/** Bought-together list: valid, active, in-stock products other than the current one, max 3, no duplicates. */
export function mapBoughtTogether(dto: BoughtTogetherDto | ProductSummaryDto[] | null | undefined, currentSlug: string): Product[] {
  const list = Array.isArray(dto) ? dto : dto?.items;
  const seen = new Set<string>([currentSlug]);
  const out: Product[] = [];
  for (const product of mapProducts(list)) {
    if (!product.isActive || product.stock <= 0 || seen.has(product.slug)) continue;
    seen.add(product.slug);
    out.push(product);
    if (out.length === BOUGHT_TOGETHER_MAX) break;
  }
  return out;
}

const validDate = (value: string | null | undefined): value is string => Boolean(value) && !Number.isNaN(new Date(value as string).getTime());

/**
 * `GET /deals/today` -> TodayDeal, or null when there is no usable deal (null body, unusable product, missing or
 * invalid prices/dates, or an end time not after the start). `now` lets the caller drop an already ended deal.
 */
export function mapTodayDeal(dto: TodayDealDto | null | undefined, now?: number): TodayDeal | null {
  if (!dto || !dto.product) return null;
  const product = mapProduct(dto.product);
  if (!product) return null;
  const dealPrice = toNumber(dto.dealPrice, Number.NaN);
  const regularPrice = toNumber(dto.regularPrice, Number.NaN);
  if (!Number.isFinite(dealPrice) || dealPrice <= 0 || !Number.isFinite(regularPrice) || regularPrice <= 0) return null;
  if (!validDate(dto.endsAt)) return null;
  const end = new Date(dto.endsAt).getTime();
  const startsAt = validDate(dto.startsAt) ? dto.startsAt : null;
  if (startsAt && new Date(startsAt).getTime() >= end) return null;
  if (now !== undefined && end <= now) return null;
  const rawStock = dto.stockLeft === null || dto.stockLeft === undefined ? Number.NaN : toNumber(dto.stockLeft, Number.NaN);
  return {
    product,
    dealPrice,
    regularPrice,
    startsAt,
    endsAt: dto.endsAt,
    stockLeft: Number.isFinite(rawStock) ? Math.max(0, Math.trunc(rawStock)) : null,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Cached server reads

function softFail<T>(error: unknown, what: string, empty: T): T {
  unstable_rethrow(error);
  if (error instanceof ApiError && (error.status === 404 || error.status === 405 || error.status === 501)) {
    // Endpoint not deployed yet (or no such product): a normal "nothing to show".
    cacheLife("minutes");
    return empty;
  }
  console.warn(`[features-a13] ${what} unavailable; section hidden.`, error instanceof Error ? error.message : error);
  cacheLife("seconds");
  return empty;
}

/** `GET /products/:slug/bought-together` (A14). Empty when the API is not configured or the endpoint is missing. */
export async function getBoughtTogether(slug: string): Promise<Product[]> {
  await deferApiReadDuringBuild(); // never bake a build-time API failure into a page (build-phase.ts)
  return getBoughtTogetherCached(slug);
}

async function getBoughtTogetherCached(slug: string): Promise<Product[]> {
  "use cache";
  cacheTag("catalog", "products", `product:${slug}`);
  if (!isFeatureApiConfigured()) {
    cacheLife("hours");
    return [];
  }
  try {
    const dto = await apiFetch<BoughtTogetherDto | ProductSummaryDto[]>(`/products/${encodeURIComponent(slug)}/bought-together`, {
      timeoutMs: READ_TIMEOUT_MS,
      internalCaller: true,
    });
    cacheLife("hours");
    return mapBoughtTogether(dto, slug);
  } catch (error) {
    return softFail(error, "bought-together", []);
  }
}

/**
 * `GET /deals/today` (A14). Cached for minutes (a newly set deal appears within a few minutes); the browser also
 * hides the section the moment `endsAt` passes, so a cached page never shows an ended deal.
 */
export async function getTodayDeal(): Promise<TodayDeal | null> {
  await deferApiReadDuringBuild(); // never bake a build-time API failure into a page (build-phase.ts)
  return getTodayDealCached();
}

async function getTodayDealCached(): Promise<TodayDeal | null> {
  "use cache";
  cacheTag("catalog", "campaigns", "products");
  if (!isFeatureApiConfigured()) {
    cacheLife("hours");
    return null;
  }
  try {
    const dto = await apiFetch<TodayDealDto | null>("/deals/today", { timeoutMs: READ_TIMEOUT_MS, internalCaller: true });
    cacheLife("minutes");
    return mapTodayDeal(dto);
  } catch (error) {
    return softFail<TodayDeal | null>(error, "today's deal", null);
  }
}
