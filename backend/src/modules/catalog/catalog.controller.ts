import { Controller, Get, Header, Param, Query } from "@nestjs/common";
import { ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { Public } from "../../common/contracts";
import { BrandsService } from "./brands.service";
import { CategoriesService } from "./categories.service";
import { CategoriesQueryDto, parseListProductsQuery, RelatedQueryDto, SuggestionsQueryDto } from "./dto/catalog-query.dto";
import { ProductsService } from "./products.service";

const PUBLIC_CACHE = "public, max-age=60, stale-while-revalidate=300";

@ApiTags("catalog")
@Controller()
export class CatalogController {
  constructor(
    private readonly products: ProductsService,
    private readonly categories: CategoriesService,
    private readonly brands: BrandsService,
  ) {}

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
    return this.products.list(dto, attrs);
  }

  @Public()
  @Get("products/slugs")
  @Header("Cache-Control", PUBLIC_CACHE)
  @ApiOperation({ summary: "All published product slugs (Next proxy 404 check)" })
  slugs() {
    return this.products.slugs();
  }

  @Public()
  @Get("products/:slug")
  @Header("Cache-Control", PUBLIC_CACHE)
  bySlug(@Param("slug") slug: string) {
    return this.products.bySlug(slug);
  }

  @Public()
  @Get("products/:slug/related")
  @Header("Cache-Control", PUBLIC_CACHE)
  related(@Param("slug") slug: string, @Query() q: RelatedQueryDto) {
    return this.products.related(slug, q.limit ?? 5);
  }

  @Public()
  @Get("categories")
  @Header("Cache-Control", PUBLIC_CACHE)
  @ApiOperation({ summary: "Active categories as a tree ({ items: [...children] }) or flat (?flat=true), with rolled-up product counts" })
  categoriesList(@Query() q: CategoriesQueryDto) {
    return this.categories.publicList(q.flat ?? false);
  }

  @Public()
  @Get("categories/:slug")
  @Header("Cache-Control", PUBLIC_CACHE)
  categoryBySlug(@Param("slug") slug: string) {
    return this.categories.publicBySlug(slug);
  }

  @Public()
  @Get("brands")
  @Header("Cache-Control", PUBLIC_CACHE)
  brandsList() {
    return this.brands.publicList();
  }

  @Public()
  @Get("search/suggestions")
  @Header("Cache-Control", PUBLIC_CACHE)
  suggestions(@Query() q: SuggestionsQueryDto) {
    return this.products.suggestions(q.q);
  }
}
