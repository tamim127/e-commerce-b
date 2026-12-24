import { Injectable } from "@nestjs/common";
import { AppError } from "../../common/contracts";
import { PrismaService } from "../../prisma/prisma.service";
import { PricingService } from "../promotions/pricing.service";
import { PUBLIC_PRODUCT_WHERE } from "./domain/product-where";
import { publicProductInclude, toProductDto, type ProductDto } from "./product.mapper";

/** Most suggestions returned (Features v2 #10). */
export const BOUGHT_TOGETHER_LIMIT = 3;

/** Products bought together with a product (Features v2 #10). Co-purchases first, then the most sold products of the same category. */
@Injectable()
export class BoughtTogetherService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
  ) {}

  /** `GET /products/:slug/bought-together`: public, in-stock products only, at most three. */
  async forSlug(slug: string): Promise<{ items: ProductDto[] }> {
    const source = await this.prisma.product.findFirst({
      where: { slug, ...PUBLIC_PRODUCT_WHERE },
      select: { id: true, categoryId: true },
    });
    if (!source) throw new AppError(404, "NOT_FOUND", "পণ্যটি পাওয়া যায়নি");

    const coBought = await this.prisma.$queryRaw<{ productId: string }[]>`
      SELECT oi2.product_id::text AS "productId"
      FROM order_items oi1
      JOIN orders o ON o.id = oi1.order_id
      JOIN order_items oi2 ON oi2.order_id = oi1.order_id AND oi2.product_id <> oi1.product_id
      WHERE oi1.product_id = ${source.id}::uuid
        AND oi2.product_id IS NOT NULL
        AND (o.status::text IN ('CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED') OR o.payment_status = 'PAID')
      GROUP BY oi2.product_id
      ORDER BY COUNT(DISTINCT oi1.order_id) DESC, oi2.product_id ASC
      LIMIT 20`;

    const inStock = [{ stock: { gt: 0 } }, { variants: { some: { isActive: true, stock: { gt: 0 } } } }];
    const picked: string[] = [];
    const fetchPublic = (ids: string[]) =>
      ids.length
        ? this.prisma.product.findMany({
            where: { id: { in: ids }, ...PUBLIC_PRODUCT_WHERE, OR: inStock },
            include: publicProductInclude,
          })
        : Promise.resolve([]);

    // The co-purchase list is ranked in SQL; keep only products that are still public and buyable.
    const rankedRows = await fetchPublic(coBought.map((r) => r.productId));
    const rankIndex = new Map(coBought.map((r, i) => [r.productId, i]));
    rankedRows.sort((a, b) => (rankIndex.get(a.id) ?? 0) - (rankIndex.get(b.id) ?? 0));
    for (const row of rankedRows) {
      if (picked.length >= BOUGHT_TOGETHER_LIMIT) break;
      picked.push(row.id);
    }

    if (picked.length < BOUGHT_TOGETHER_LIMIT) {
      const fallback = await this.prisma.product.findMany({
        where: {
          ...PUBLIC_PRODUCT_WHERE,
          categoryId: source.categoryId,
          id: { notIn: [source.id, ...picked] },
          OR: inStock,
        },
        orderBy: [{ soldCount: "desc" }, { id: "asc" }],
        take: BOUGHT_TOGETHER_LIMIT - picked.length,
        select: { id: true },
      });
      picked.push(...fallback.map((f) => f.id));
    }

    if (picked.length === 0) return { items: [] };
    const rows = await fetchPublic(picked);
    const order = new Map(picked.map((id, i) => [id, i]));
    rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    const at = new Date();
    const rules = await this.pricing.rulesFor(
      rows.map((r) => r.id),
      at,
    );
    return { items: rows.map((r) => toProductDto(r, rules, at)) };
  }
}
