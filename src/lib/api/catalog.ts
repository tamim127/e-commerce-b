/**
 * Server-side catalogue reads from the NestJS API (production mode). Every read is a Cache Components
 * cached function tagged so `POST /api/revalidate` (called by the backend on catalogue changes, BUG-042)
 * can expire exactly what changed:
 *   catalog          everything below
 *   products         product lists, search, collections
 *   product:<slug>   one product detail / related / reviews
 *   categories       category tree
 *   brands           brand list
 *   reviews:<slug>   reviews of one product
 *   campaigns        flash sale + banners
 *   content          site content (business info)
 * Failures throw (the route error boundary shows the retry state); nothing falls back to sample data.
 * One exception, the production BUILD: an unreachable API must not fail `next build` (CI, Docker images built
 * without a running API). There the read is marked short-lived, which keeps it out of the prerender, so the
 * section renders at request time instead of shipping empty data (see `deferToRequestTime`).
 */
import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { ApiError } from "@/types/api";
import type { Brand, Category, Product, Review } from "@/types";
import { apiFetch } from "./client";
import type { BrandDto, CampaignsDto, CategoryDto, ProductDetailDto, ProductListDto, ProductSummaryDto, ReviewDto, SiteContentDto, SuggestionsDto, PageDto } from "./dto";
import { flattenCategories, mapBrand, mapProduct, mapProducts, mapReview, mapSiteContent, mapSlugList, mapSuggestions, type SiteContent, type Suggestions } from "./mappers";

/** Catalogue reads are public and cache-friendly: shorter timeout than writes (QA contract: 8 s). */
const READ_TIMEOUT_MS = 8_000;
const PAGE_SIZE = 100;
/** Hard cap for "all products" reads (2 000 items). Above this the storefront must move to server-side paging. */
const MAX_PAGES = 20;

const IS_PRODUCTION_BUILD = process.env.NEXT_PHASE === "phase-production-build";

/**
 * Call from the catch block of a cached read. At runtime it rethrows (error boundary). During `next build` it
 * logs, sets the shortest cache lifetime ("seconds" = excluded from prerenders, a dynamic hole per the
 * cacheLife docs) and returns `placeholder`, which is never served: the hole is filled on the first request.
 */
function deferToRequestTime<T>(error: unknown, what: string, placeholder: T): T {
  unstable_rethrow(error);
  if (!IS_PRODUCTION_BUILD) throw error;
  console.warn(`[catalog] ${what}: API unreachable during build; this section renders at request time.`, error instanceof Error ? error.message : error);
  cacheLife("seconds");
  return placeholder;
}

export function isApiConfigured(): boolean {
  return Boolean(process.env.API_INTERNAL_URL?.trim());
}

export interface ProductListFilter {
  q?: string;
  category?: string;
  brand?: string;
}

async function readAllPages(filter: ProductListFilter): Promise<Product[]> {
  const out: ProductSummaryDto[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const data = await apiFetch<ProductListDto>("/products", {
      query: { ...filter, page, pageSize: PAGE_SIZE, sort: filter.q ? "relevance" : "newest" },
      timeoutMs: READ_TIMEOUT_MS,
      internalCaller: true,
    });
    out.push(...(data?.items ?? []));
    if (!data || out.length >= data.total || (data.items ?? []).length < PAGE_SIZE) break;
    if (page === MAX_PAGES) console.error(`[catalog] product list truncated at ${out.length} of ${data.total} items`);
  }
  return mapProducts(out);
}

/** Every published product matching the filter (server-side q/category/brand; sort/facets/paging stay in the listing UI). */
export async function listProducts(filter: ProductListFilter = {}): Promise<Product[]> {
  "use cache";
  cacheTag("catalog", "products");
  try {
    const result = await readAllPages(filter);
    cacheLife("hours");
    return result;
  } catch (error) {
    return deferToRequestTime(error, "product list", []);
  }
}

export async function getProduct(slug: string): Promise<Product | null> {
  "use cache";
  cacheTag("catalog", "products", `product:${slug}`);
  try {
    const dto = await apiFetch<ProductDetailDto>(`/products/${encodeURIComponent(slug)}`, { timeoutMs: READ_TIMEOUT_MS, internalCaller: true });
    cacheLife("hours");
    return mapProduct(dto);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      cacheLife("hours");
      return null;
    }
    return deferToRequestTime(error, "product detail", null);
  }
}

export async function getRelated(slug: string): Promise<Product[]> {
  "use cache";
  cacheTag("catalog", "products", `product:${slug}`);
  try {
    const result = await apiFetch<ProductSummaryDto[] | { items: ProductSummaryDto[] }>(`/products/${encodeURIComponent(slug)}/related`, { timeoutMs: READ_TIMEOUT_MS, internalCaller: true }).then((data) => mapProducts(Array.isArray(data) ? data : data?.items));
    cacheLife("hours");
    return result;
  } catch (error) {
    return deferToRequestTime(error, "related products", []);
  }
}

export async function listCategories(): Promise<Category[]> {
  "use cache";
  cacheTag("catalog", "categories");
  try {
    const result = await apiFetch<CategoryDto[] | { items: CategoryDto[] }>("/categories", { timeoutMs: READ_TIMEOUT_MS, internalCaller: true }).then((data) => flattenCategories(Array.isArray(data) ? data : data?.items));
    cacheLife("hours");
    return result;
  } catch (error) {
    return deferToRequestTime(error, "categories", []);
  }
}

export async function listBrands(): Promise<Brand[]> {
  "use cache";
  cacheTag("catalog", "brands");
  try {
    const result = await apiFetch<BrandDto[] | { items: BrandDto[] }>("/brands", { timeoutMs: READ_TIMEOUT_MS, internalCaller: true }).then((data) => (Array.isArray(data) ? data : data?.items ?? []).filter((b) => b && b.id && b.name).map(mapBrand));
    cacheLife("hours");
    return result;
  } catch (error) {
    return deferToRequestTime(error, "brands", []);
  }
}

export async function listReviews(slug: string, productId: string): Promise<Review[]> {
  "use cache";
  cacheTag("catalog", "reviews", `reviews:${slug}`, `product:${slug}`);
  try {
    const result = await apiFetch<PageDto<ReviewDto> | ReviewDto[]>(`/products/${encodeURIComponent(slug)}/reviews`, { query: { page: 1, pageSize: 50 }, timeoutMs: READ_TIMEOUT_MS, internalCaller: true }).then((data) =>
      (Array.isArray(data) ? data : data?.items ?? []).map((r) => mapReview(r, productId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
    cacheLife("minutes");
    return result;
  } catch (error) {
    return deferToRequestTime(error, "reviews", []);
  }
}

export async function getSuggestions(q: string): Promise<Suggestions> {
  "use cache";
  cacheTag("catalog", "products");
  try {
    const result = mapSuggestions(await apiFetch<SuggestionsDto>("/search/suggestions", { query: { q }, timeoutMs: READ_TIMEOUT_MS, internalCaller: true }));
    cacheLife("minutes");
    return result;
  } catch (error) {
    return deferToRequestTime(error, "search suggestions", mapSuggestions(null));
  }
}

export interface ActiveCampaigns {
  flashSale: { startsAt: string; endsAt: string; products: Product[] } | null;
  banners: Array<{ id: string; title: string; subtitle: string; image?: string; href?: string }>;
}

export async function getActiveCampaigns(): Promise<ActiveCampaigns> {
  "use cache";
  cacheTag("catalog", "campaigns");
  let data: CampaignsDto;
  try {
    data = await apiFetch<CampaignsDto>("/campaigns/active", { timeoutMs: READ_TIMEOUT_MS, internalCaller: true });
    cacheLife("hours");
  } catch (error) {
    return deferToRequestTime<ActiveCampaigns>(error, "campaigns", { flashSale: null, banners: [] });
  }
  const sale = data?.flashSale;
  return {
    flashSale:
      sale && sale.startsAt && sale.endsAt ? { startsAt: sale.startsAt, endsAt: sale.endsAt, products: mapProducts(sale.products) } : null,
    banners: (data?.banners ?? []).map((b) => ({
      id: b.id,
      title: b.title ?? "",
      subtitle: b.subtitle ?? "",
      ...(typeof b.image === "string" ? { image: b.image } : b.image?.url ? { image: b.image.url } : {}),
      ...(b.href ? { href: b.href } : {}),
    })),
  };
}

export async function getSiteContent(): Promise<SiteContent> {
  "use cache";
  cacheTag("content");
  try {
    const result = mapSiteContent(await apiFetch<SiteContentDto>("/content/site", { timeoutMs: READ_TIMEOUT_MS }));
    cacheLife("hours");
    return result;
  } catch (error) {
    return deferToRequestTime(error, "site content", mapSiteContent(null));
  }
}

/** Uncached on purpose: used by the proxy (in-memory TTL there) and the slug route. */
export async function fetchProductSlugs(): Promise<string[]> {
  return mapSlugList(await apiFetch<unknown>("/products/slugs", { timeoutMs: 2_500, internalCaller: true }));
}
