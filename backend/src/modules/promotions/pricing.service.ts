import { Injectable } from "@nestjs/common";
import type { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { toPaisa, toPaisaOrNull, type DecimalLike } from "../catalog/domain/money";
import { effectiveUnitPrice, type EffectivePrice, type SaleRule } from "./domain/pricing";

type Db = PrismaService | Prisma.TransactionClient;

export interface PricedProduct {
  id: string;
  price: DecimalLike;
  compareAtPrice: DecimalLike | null;
}
export interface PricedVariant {
  id: string;
  price: DecimalLike;
  compareAtPrice: DecimalLike | null;
}

/**
 * Effective unit prices (list price + active flash-sale campaign). Exported for checkout (A05):
 * `effectiveUnitPrice(product, variant, at)` returns paisa amounts.
 */
@Injectable()
export class PricingService {
  constructor(private readonly prisma: PrismaService) {}

  /** Sale rules of campaigns running at `at` for the given products. */
  async rulesFor(productIds: readonly string[], at: Date = new Date(), db: Db = this.prisma): Promise<SaleRule[]> {
    if (productIds.length === 0) return [];
    const rows = await db.campaignProduct.findMany({
      where: {
        productId: { in: [...new Set(productIds)] },
        campaign: { isActive: true, startsAt: { lte: at }, endsAt: { gt: at } },
      },
      include: { campaign: { select: { startsAt: true, endsAt: true, isActive: true } } },
    });
    return rows.map((row) => ({
      campaignId: row.campaignId,
      productId: row.productId,
      variantId: row.variantId,
      salePricePaisa: toPaisa(row.salePrice),
      discountPercent: null,
      startsAt: row.campaign.startsAt,
      endsAt: row.campaign.endsAt,
      isActive: row.campaign.isActive,
      stockLimit: row.stockLimit,
      soldCount: row.soldCount,
    }));
  }

  /** Synchronous pricing when the rules are already loaded (lists). */
  price(rules: readonly SaleRule[], product: PricedProduct, variant: PricedVariant | null, at: Date = new Date()): EffectivePrice {
    const source = variant ?? product;
    return effectiveUnitPrice(
      {
        productId: product.id,
        variantId: variant?.id ?? null,
        listPricePaisa: toPaisa(source.price),
        compareAtPricePaisa: toPaisaOrNull(source.compareAtPrice),
      },
      rules,
      at,
    );
  }

  async effectiveUnitPrice(
    product: PricedProduct,
    variant: PricedVariant | null,
    at: Date = new Date(),
    db: Db = this.prisma,
  ): Promise<EffectivePrice> {
    return this.price(await this.rulesFor([product.id], at, db), product, variant, at);
  }
}
