import { Controller, Get, Header, Param, Query } from "@nestjs/common";
import { ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { Public } from "../../common/contracts";
import { cacheKey, PublicCacheService } from "../../common/public-cache.service";
import { BrandsService } from "./brands.service";
import { CategoriesService } from "./categories.service";
import { CategoriesQueryDto, parseListProductsQuery, RelatedQueryDto, SuggestionsQueryDto } from "./dto/catalog-query.dto";
import { ProductsService } from "./products.service";

const PUBLIC_CACHE = "public, max-age=60, stale-while-revalidate=300";

/** Server-side TTLs (PublicCacheService). Admin writes and revalidation notifications drop them at once; the TTL is the safety net. */
const TTL = { list: 20_000, detail: 30_000, categories: 60_000, brands: 60_000, suggestions: 30_000, slugs: 60_000 } as const;
const TAGS = ["catalog"] as const;

@ApiTags("catalog")
@Controller()
export class CatalogController {
  constructor(
    private readonly products: ProductsService,
    private readonly categories: CategoriesService,
    private readonly brands: BrandsService,
    private readonly cache: PublicCacheService,
  ) {}

  /** Cached public read; a key that is too long (hostile query) is simply not cached. */
  private cached<T>(key: string | null, ttl: number, loader: () => Promise<T>): Promise<T> {
    return key ? this.cache.wrap(key, TAGS, ttl, loader) : loader();
  }

  @Public()
  @Get("products")
  @Header("Cache-Control", PUBLIC_CACHE)
  @ApiOperation({ summary: "Published products with search, filters (incl. attr_<key>=value), sort, pagination and facets" })
  @ApiQuery({
    name: "attr_<key>",
    required: false,
    description: "Attribute/variant option filter, repeatable; AND across keys, OR within a key",
  })
  list(@Query() raw: Record<string, unknown>) {
    const { dto, attrs } = parseListProductsQuery(raw);
    return this.cached(cacheKey("products", { dto, attrs }), TTL.list, () => this.products.list(dto, attrs));
  }

  @Public()
  @Get("products/slugs")
  @Header("Cache-Control", PUBLIC_CACHE)
  @ApiOperation({ summary: "All published product slugs (Next proxy 404 check)" })
  slugs() {
    return this.cached("products:slugs", TTL.slugs, () => this.products.slugs());
  }

  @Public()
  @Get("products/:slug")
  @Header("Cache-Control", PUBLIC_CACHE)
  bySlug(@Param("slug") slug: string) {
    return this.cached(cacheKey("product", slug, 200), TTL.detail, () => this.products.bySlug(slug));
  }

  @Public()
  @Get("products/:slug/related")
  @Header("Cache-Control", PUBLIC_CACHE)
  related(@Param("slug") slug: string, @Query() q: RelatedQueryDto) {
    const limit = q.limit ?? 5;
    return this.cached(cacheKey("related", { slug, limit }, 240), TTL.detail, () => this.products.related(slug, limit));
  }

  @Public()
  @Get("categories")
  @Header("Cache-Control", PUBLIC_CACHE)
  @ApiOperation({ summary: "Active categories as a tree ({ items: [...children] }) or flat (?flat=true), with rolled-up product counts" })
  categoriesList(@Query() q: CategoriesQueryDto) {
    const flat = q.flat ?? false;
    return this.cached(`categories:${flat}`, TTL.categories, () => this.categories.publicList(flat));
  }

  @Public()
  @Get("categories/:slug")
  @Header("Cache-Control", PUBLIC_CACHE)
  categoryBySlug(@Param("slug") slug: string) {
    return this.cached(cacheKey("category", slug, 200), TTL.categories, () => this.categories.publicBySlug(slug));
  }

  @Public()
  @Get("brands")
  @Header("Cache-Control", PUBLIC_CACHE)
  brandsList() {
    return this.cached("brands", TTL.brands, () => this.brands.publicList());
  }

  @Public()
  @Get("search/suggestions")
  @Header("Cache-Control", PUBLIC_CACHE)
  suggestions(@Query() q: SuggestionsQueryDto) {
    return this.cached(cacheKey("suggestions", q.q ?? "", 240), TTL.suggestions, () => this.products.suggestions(q.q));
  }
}
