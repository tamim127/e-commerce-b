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
 * One exception, the production BUILD: pages never read the API while `next build` prerenders them (the Docker image
 * is built without a reachable API). Every API section is a dynamic hole rendered at request time (`readOrDefer`,
 * build-phase.ts), so no build-time failure is baked into a page.
 */
import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { ApiError } from "@/types/api";
import type { Brand, Category, Product, Review } from "@/types";
import { deferApiReadDuringBuild } from "./build-phase";
import { apiFetch } from "./client";
import type { BrandDto, CampaignsDto, CategoryDto, ProductDetailDto, ProductListDto, ProductSummaryDto, ReviewDto, SiteContentDto, SuggestionsDto, PageDto } from "./dto";
import { flattenCategories, mapBrand, mapProduct, mapProducts, mapReview, mapSiteContent, mapSlugList, mapSuggestions, type SiteContent, type Suggestions } from "./mappers";

/** Catalogue reads are public and cache-friendly: shorter timeout than writes (QA contract: 8 s). */
const READ_TIMEOUT_MS = 8_000;
const PAGE_SIZE = 100;
/** Hard cap for "all products" reads (2 000 items). Above this the storefront must move to server-side paging. */
const MAX_PAGES = 20;

/**
 * Call from the catch block of a cached read: always rethrows, so a failure is never stored as a cache entry.
 * (Earlier this returned a placeholder with cacheLife("seconds"). Next 16.5 omits such short-lived entries from the
 * prerender resume cache when they are served from the shared cache handler, so later routes in the same worker
 * missed them in the final prerender: "Unexpected cache miss after cache warming phase".)
 */
function failRead(error: unknown): never {
  unstable_rethrow(error);
  throw error;
}

/**
 * Uncached wrapper around a cached read. At runtime errors propagate (error boundary). During `next build` the cached
 * read is not called at all inside a page render: the section becomes a dynamic hole BEFORE any read, so no failed
 * build-time read can be stored in the page's Resume Data Cache and replayed to visitors (see build-phase.ts).
 */
async function readOrDefer<T>(read: () => Promise<T>): Promise<T> {
  await deferApiReadDuringBuild();
  return read();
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
      // facets=false: the storefront filters client-side and only reads `items`; the API skips the 4 facet queries.
      query: { ...filter, page, pageSize: PAGE_SIZE, sort: filter.q ? "relevance" : "newest", facets: false },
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
  return readOrDefer(() => listProductsCached(filter));
}

async function listProductsCached(filter: ProductListFilter): Promise<Product[]> {
  "use cache";
  cacheTag("catalog", "products");
  try {
    const result = await readAllPages(filter);
    cacheLife("hours");
    return result;
  } catch (error) {
    failRead(error);
  }
}

export async function getProduct(slug: string): Promise<Product | null> {
  return readOrDefer(() => getProductCached(slug));
}

async function getProductCached(slug: string): Promise<Product | null> {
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
    failRead(error);
  }
}

export async function getRelated(slug: string): Promise<Product[]> {
  return readOrDefer(() => getRelatedCached(slug));
}

async function getRelatedCached(slug: string): Promise<Product[]> {
  "use cache";
  cacheTag("catalog", "products", `product:${slug}`);
  try {
    const result = await apiFetch<ProductSummaryDto[] | { items: ProductSummaryDto[] }>(`/products/${encodeURIComponent(slug)}/related`, { timeoutMs: READ_TIMEOUT_MS, internalCaller: true }).then((data) => mapProducts(Array.isArray(data) ? data : data?.items));
    cacheLife("hours");
    return result;
  } catch (error) {
    failRead(error);
  }
}

export async function listCategories(): Promise<Category[]> {
  return readOrDefer(() => listCategoriesCached());
}

async function listCategoriesCached(): Promise<Category[]> {
  "use cache";
  cacheTag("catalog", "categories");
  try {
    const result = await apiFetch<CategoryDto[] | { items: CategoryDto[] }>("/categories", { timeoutMs: READ_TIMEOUT_MS, internalCaller: true }).then((data) => flattenCategories(Array.isArray(data) ? data : data?.items));
    cacheLife("hours");
    return result;
  } catch (error) {
    failRead(error);
  }
}

export async function listBrands(): Promise<Brand[]> {
  return readOrDefer(() => listBrandsCached());
}

async function listBrandsCached(): Promise<Brand[]> {
  "use cache";
  cacheTag("catalog", "brands");
  try {
    const result = await apiFetch<BrandDto[] | { items: BrandDto[] }>("/brands", { timeoutMs: READ_TIMEOUT_MS, internalCaller: true }).then((data) => (Array.isArray(data) ? data : data?.items ?? []).filter((b) => b && b.id && b.name).map(mapBrand));
    cacheLife("hours");
    return result;
  } catch (error) {
    failRead(error);
  }
}

export async function listReviews(slug: string, productId: string): Promise<Review[]> {
  return readOrDefer(() => listReviewsCached(slug, productId));
}

async function listReviewsCached(slug: string, productId: string): Promise<Review[]> {
  "use cache";
  cacheTag("catalog", "reviews", `reviews:${slug}`, `product:${slug}`);
  try {
    const result = await apiFetch<PageDto<ReviewDto> | ReviewDto[]>(`/products/${encodeURIComponent(slug)}/reviews`, { query: { page: 1, pageSize: 50 }, timeoutMs: READ_TIMEOUT_MS, internalCaller: true }).then((data) =>
      (Array.isArray(data) ? data : data?.items ?? []).map((r) => mapReview(r, productId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
    cacheLife("minutes");
    return result;
  } catch (error) {
    failRead(error);
  }
}

export async function getSuggestions(q: string): Promise<Suggestions> {
  return readOrDefer(() => getSuggestionsCached(q));
}

async function getSuggestionsCached(q: string): Promise<Suggestions> {
  "use cache";
  cacheTag("catalog", "products");
  try {
    const result = mapSuggestions(await apiFetch<SuggestionsDto>("/search/suggestions", { query: { q }, timeoutMs: READ_TIMEOUT_MS, internalCaller: true }));
    cacheLife("minutes");
    return result;
  } catch (error) {
    failRead(error);
  }
}

export interface ActiveCampaigns {
  flashSale: {
    id: string;
    name: string;
    title: string | null;
    subtitle: string | null;
    startsAt: string;
    endsAt: string;
    products: Product[];
  } | null;
  banners: Array<{ id: string; title: string; subtitle: string; image?: string; href?: string }>;
}

export async function getActiveCampaigns(): Promise<ActiveCampaigns> {
  return readOrDefer(() => getActiveCampaignsCached());
}

async function getActiveCampaignsCached(): Promise<ActiveCampaigns> {
  "use cache";
  cacheTag("catalog", "campaigns");
  let data: CampaignsDto;
  try {
    data = await apiFetch<CampaignsDto>("/campaigns/active", { timeoutMs: READ_TIMEOUT_MS, internalCaller: true });
    cacheLife("hours");
  } catch (error) {
    failRead(error);
  }
  const sale = data?.flashSale;
  return {
    flashSale:
      sale && sale.startsAt && sale.endsAt
        ? {
            id: sale.id ?? "",
            name: sale.name ?? "",
            title: sale.title ?? null,
            subtitle: sale.subtitle ?? null,
            startsAt: sale.startsAt,
            endsAt: sale.endsAt,
            products: mapProducts(sale.products),
          }
        : null,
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
  return readOrDefer(() => getSiteContentCached());
}

async function getSiteContentCached(): Promise<SiteContent> {
  "use cache";
  cacheTag("content");
  try {
    const result = mapSiteContent(await apiFetch<SiteContentDto>("/content/site", { timeoutMs: READ_TIMEOUT_MS }));
    cacheLife("hours");
    return result;
  } catch (error) {
    failRead(error);
  }
}

/** Uncached on purpose: used by the proxy (in-memory TTL there) and the slug route. */
export async function fetchProductSlugs(): Promise<string[]> {
  return mapSlugList(await apiFetch<unknown>("/products/slugs", { timeoutMs: 2_500, internalCaller: true }));
}

/** Home layout from the admin builder (`GET /content/home`): live hero banners and enabled sections in order. */
export interface HomeLayoutDto {
  heroBanners: Array<{
    id: string;
    title: string;
    subtitle: string | null;
    titleEn?: string | null;
    subtitleEn?: string | null;
    ctaLabelEn?: string | null;
    imageUrl: string;
    mobileImageUrl: string | null;
    linkUrl: string | null;
    ctaLabel: string | null;
    altText: string;
  }>;
  sections: Array<{
    id: string;
    key: string;
    title: string;
    subtitle: string | null;
    titleEn?: string | null;
    subtitleEn?: string | null;
    type: string;
    config: Record<string, unknown>;
  }>;
}

export async function getHomeLayout(): Promise<HomeLayoutDto> {
  return readOrDefer(() => getHomeLayoutCached());
}

async function getHomeLayoutCached(): Promise<HomeLayoutDto> {
  "use cache";
  cacheTag("content");
  try {
    const data = await apiFetch<HomeLayoutDto>("/content/home", { timeoutMs: READ_TIMEOUT_MS });
    cacheLife("hours");
    return { heroBanners: Array.isArray(data?.heroBanners) ? data.heroBanners : [], sections: Array.isArray(data?.sections) ? data.sections : [] };
  } catch (error) {
    failRead(error);
  }
}
