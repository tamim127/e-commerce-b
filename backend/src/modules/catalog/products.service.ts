import { Injectable } from "@nestjs/common";
import { AppError } from "../../common/contracts";
import type { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { PricingService } from "../promotions/pricing.service";
import { CategoriesService, isUuid } from "./categories.service";
import { buildAttributeFacets, escapeLike, priceRange, relevanceWindows, type SortKey } from "./domain/catalog-query";
import { paisaToDecimalString, takaToPaisa } from "./domain/money";
import { buildProductWhere, productOrderBy, PUBLIC_PRODUCT_WHERE, type ProductFilters } from "./domain/product-where";
import type { ListProductsQueryDto } from "./dto/catalog-query.dto";
import {
  parseOptions,
  parseVariantOptions,
  publicProductInclude,
  toProductDto,
  type ProductDto,
  type PublicProductRow,
} from "./product.mapper";

const TEXT_MATCH_CAP = 5000;
const FACET_SAMPLE = 1000;

export interface ProductFacetsDto {
  brands: { id: string; slug: string; name: string; count: number }[];
  priceRange: { min: number; max: number };
  attributes: { key: string; label: string; values: { value: string; label: string; count: number }[] }[];
}

export type ProductListDto = { items: ProductDto[]; total: number; page: number; pageSize: number; facets?: ProductFacetsDto };

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly categories: CategoriesService,
  ) {}

  /**
   * Ids of public products matching q (name, English name, brand, tags, SKUs), and the subset matching by name.
   * One index-friendly branch per column (each can use its own pg_trgm GIN index: products name / name_en / sku, brands name,
   * product_variants sku, kb_tags_text(tags)), combined with UNION ALL. The former single WHERE with COALESCE(...) and an EXISTS
   * inside one OR could not use any index and scanned every product (capacity audit, products.service.ts). Same result set.
   */
  async textMatch(q: string): Promise<{ all: string[]; byName: string[] }> {
    const like = `%${escapeLike(q.trim().toLowerCase())}%`;
    const rows = await this.prisma.$queryRaw<{ id: string; name_match: boolean }[]>`
      SELECT id::text AS id, bool_or(by_name) AS name_match FROM (
        SELECT p.id, TRUE AS by_name FROM products p WHERE p.deleted_at IS NULL AND p.status = 'ACTIVE' AND p.name ILIKE ${like}
        UNION ALL
        SELECT p.id, TRUE FROM products p WHERE p.deleted_at IS NULL AND p.status = 'ACTIVE' AND p.name_en ILIKE ${like}
        UNION ALL
        SELECT p.id, FALSE FROM products p JOIN brands b ON b.id = p.brand_id
          WHERE p.deleted_at IS NULL AND p.status = 'ACTIVE' AND b.name ILIKE ${like}
        UNION ALL
        SELECT p.id, FALSE FROM products p WHERE p.deleted_at IS NULL AND p.status = 'ACTIVE' AND p.sku ILIKE ${like}
        UNION ALL
        SELECT p.id, FALSE FROM products p WHERE p.deleted_at IS NULL AND p.status = 'ACTIVE' AND kb_tags_text(p.tags) ILIKE ${like}
        UNION ALL
        SELECT p.id, FALSE FROM product_variants v JOIN products p ON p.id = v.product_id
          WHERE p.deleted_at IS NULL AND p.status = 'ACTIVE' AND v.is_active AND v.sku ILIKE ${like}
      ) m
      GROUP BY id
      LIMIT ${TEXT_MATCH_CAP}`;
    return { all: rows.map((r) => r.id), byName: rows.filter((r) => r.name_match).map((r) => r.id) };
  }

  private async resolveBrandIds(values: string[]): Promise<string[]> {
    const ids = values.filter(isUuid);
    const slugs = values.filter((v) => !isUuid(v));
    const brands = await this.prisma.brand.findMany({
      where: { OR: [{ id: { in: ids } }, { slug: { in: slugs } }] },
      select: { id: true },
    });
    return brands.map((b) => b.id);
  }

  async list(dto: ListProductsQueryDto, attrs: Record<string, string[]>): Promise<ProductListDto> {
    const at = new Date();
    const page = dto.page ?? 1;
    const pageSize = dto.pageSize ?? 20;
    const sort: SortKey = dto.sort ?? "relevance";
    const empty: ProductListDto = {
      items: [],
      total: 0,
      page,
      pageSize,
      facets: dto.facets === false ? undefined : { brands: [], priceRange: { min: 0, max: 0 }, attributes: [] },
    };

    let categoryIds: string[] | undefined;
    let filterableKeys: string[] | null = null;
    if (dto.category) {
      const resolved = await this.categories.resolveWithDescendants(dto.category);
      if (!resolved) return empty;
      categoryIds = resolved.ids;
      filterableKeys = resolved.category.filterableAttributes.length > 0 ? resolved.category.filterableAttributes : null;
    }
    const text = dto.q ? await this.textMatch(dto.q) : null;
    if (text && text.all.length === 0) return empty;

    const base: ProductFilters = { ids: text?.all, categoryIds };
    const filters: ProductFilters = {
      ...base,
      brandIds: dto.brand?.length ? await this.resolveBrandIds(dto.brand) : undefined,
      minPrice: dto.minPrice !== undefined ? paisaToDecimalString(takaToPaisa(dto.minPrice)) : undefined,
      maxPrice: dto.maxPrice !== undefined ? paisaToDecimalString(takaToPaisa(dto.maxPrice)) : undefined,
      minRating: dto.minRating,
      inStock: dto.inStock,
      attrs,
    };
    const where = buildProductWhere(filters);
    const extra: Prisma.ProductWhereInput[] = [];
    if (dto.featured) extra.push({ isFeatured: true });
    if (dto.onSale) extra.push({ campaignProducts: { some: { campaign: { isActive: true, startsAt: { lte: at }, endsAt: { gt: at } } } } });
    const finalWhere: Prisma.ProductWhereInput = extra.length ? { AND: [where, ...extra] } : where;

    const total = await this.prisma.product.count({ where: finalWhere });
    let rows: PublicProductRow[];
    const orderBy = productOrderBy(sort);
    if (sort === "relevance" && text) {
      // Name matches first, then the rest (brand/tag/SKU matches), each in the default order.
      const nameWhere: Prisma.ProductWhereInput = { AND: [finalWhere, { id: { in: text.byName } }] };
      const otherWhere: Prisma.ProductWhereInput = { AND: [finalWhere, { id: { notIn: text.byName } }] };
      const nameCount = await this.prisma.product.count({ where: nameWhere });
      const w = relevanceWindows(page, pageSize, nameCount);
      const first =
        w.first.take > 0
          ? await this.prisma.product.findMany({
              where: nameWhere,
              orderBy,
              skip: w.first.skip,
              take: w.first.take,
              include: publicProductInclude,
            })
          : [];
      const second =
        w.second.take > 0
          ? await this.prisma.product.findMany({
              where: otherWhere,
              orderBy,
              skip: w.second.skip,
              take: w.second.take,
              include: publicProductInclude,
            })
          : [];
      rows = [...first, ...second];
    } else {
      rows = await this.prisma.product.findMany({
        where: finalWhere,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: publicProductInclude,
      });
    }

    const rules = await this.pricing.rulesFor(
      rows.map((r) => r.id),
      at,
    );
    const items = rows.map((r) => toProductDto(r, rules, at));
    const facets = dto.facets === false ? undefined : await this.facets(buildProductWhere(base), filterableKeys);
    return { items, total, page, pageSize, facets };
  }

  /** Facets over the base set (text + category), not the active filters, like the storefront. */
  async facets(baseWhere: Prisma.ProductWhereInput, keys: string[] | null): Promise<ProductFacetsDto> {
    const [brandGroups, agg, sample] = await Promise.all([
      this.prisma.product.groupBy({ by: ["brandId"], where: { AND: [baseWhere, { brandId: { not: null } }] }, _count: { _all: true } }),
      this.prisma.product.aggregate({ where: baseWhere, _min: { price: true }, _max: { price: true } }),
      this.prisma.product.findMany({
        where: baseWhere,
        take: FACET_SAMPLE,
        orderBy: { id: "asc" },
        select: {
          attributes: { select: { key: true, label: true, value: true, unit: true } },
          variantOptions: true,
          variants: { where: { isActive: true }, select: { options: true } },
        },
      }),
    ]);
    const brandIds = brandGroups.map((g) => g.brandId).filter((id): id is string => !!id);
    const brands = await this.prisma.brand.findMany({ where: { id: { in: brandIds } }, select: { id: true, slug: true, name: true } });
    const counts = new Map(brandGroups.map((g) => [g.brandId, g._count._all]));
    const range = priceRange(
      agg._min.price ? Number(agg._min.price.toString()) : null,
      agg._max.price ? Number(agg._max.price.toString()) : null,
    );
    const attributes = buildAttributeFacets(
      sample.map((p) => ({
        attributes: p.attributes,
        variantOptions: parseVariantOptions(p.variantOptions),
        variants: p.variants.map((v) => ({ options: parseOptions(v.options) })),
      })),
      keys,
    );
    return {
      brands: brands.map((b) => ({ ...b, count: counts.get(b.id) ?? 0 })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      priceRange: { min: range.priceMin, max: range.priceMax },
      attributes: attributes.map((a) => ({ key: a.key, label: a.label, values: a.options })),
    };
  }

  async bySlug(slug: string): Promise<ProductDto> {
    const at = new Date();
    const row = await this.prisma.product.findFirst({ where: { slug, ...PUBLIC_PRODUCT_WHERE }, include: publicProductInclude });
    if (!row) throw new AppError(404, "NOT_FOUND", "পণ্যটি পাওয়া যায়নি");
    return toProductDto(row, await this.pricing.rulesFor([row.id], at), at);
  }

  /** Other public products from the same category family (category, its parent and its children), best rated first. */
  async related(slug: string, limit = 5): Promise<{ items: ProductDto[] }> {
    const product = await this.prisma.product.findFirst({
      where: { slug, ...PUBLIC_PRODUCT_WHERE },
      select: { id: true, categoryId: true, category: { select: { parentId: true } } },
    });
    if (!product) throw new AppError(404, "NOT_FOUND", "পণ্যটি পাওয়া যায়নি");
    const children = await this.prisma.category.findMany({ where: { parentId: product.categoryId }, select: { id: true } });
    const family = [product.categoryId, ...(product.category.parentId ? [product.category.parentId] : []), ...children.map((c) => c.id)];
    const at = new Date();
    const rows = await this.prisma.product.findMany({
      where: buildProductWhere({ categoryIds: family, excludeIds: [product.id] }),
      orderBy: [{ ratingAvg: "desc" }, { reviewsCount: "desc" }, { id: "asc" }],
      take: limit,
      include: publicProductInclude,
    });
    const rules = await this.pricing.rulesFor(
      rows.map((r) => r.id),
      at,
    );
    return { items: rows.map((r) => toProductDto(r, rules, at)) };
  }

  async slugs(): Promise<{ items: string[] }> {
    const rows = await this.prisma.product.findMany({ where: PUBLIC_PRODUCT_WHERE, select: { slug: true }, orderBy: { slug: "asc" } });
    return { items: rows.map((r) => r.slug) };
  }

  /** Public products by id, keeping the given order (wishlist, cart, campaigns). */
  async byIds(ids: string[], at = new Date()): Promise<Map<string, ProductDto>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.product.findMany({ where: { id: { in: ids }, ...PUBLIC_PRODUCT_WHERE }, include: publicProductInclude });
    const rules = await this.pricing.rulesFor(
      rows.map((r) => r.id),
      at,
    );
    return new Map(rows.map((r) => [r.id, toProductDto(r, rules, at)]));
  }

  async suggestions(q: string | undefined) {
    const term = q?.trim() ?? "";
    if (term.length === 0) return { products: [], categories: [], brands: [] };
    const like = { contains: term, mode: "insensitive" as const };
    const text = await this.textMatch(term);
    const ordered = [...text.byName, ...text.all.filter((id) => !text.byName.includes(id))].slice(0, 6);
    const at = new Date();
    const [productMap, categories, brands] = await Promise.all([
      this.byIds(ordered, at),
      this.prisma.category.findMany({
        where: { isActive: true, OR: [{ name: like }, { nameEn: like }] },
        select: { slug: true, name: true },
        take: 4,
        orderBy: { position: "asc" },
      }),
      this.prisma.brand.findMany({
        where: { isActive: true, name: like },
        select: { slug: true, name: true },
        take: 4,
        orderBy: { name: "asc" },
      }),
    ]);
    const products = ordered
      .map((id) => productMap.get(id))
      .filter((p): p is ProductDto => !!p)
      .map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        image: p.images[0] ?? null,
        price: p.price,
        compareAtPrice: p.compareAtPrice ?? null,
      }));
    return { products, categories, brands };
  }
}
