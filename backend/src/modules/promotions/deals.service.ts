import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppError, type AuthenticatedUser } from "../../common/contracts";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService, auditContext } from "../audit/audit.service";
import { paisaToDecimalString, paisaToTaka, takaToPaisa, toPaisa } from "../catalog/domain/money";
import { PUBLIC_PRODUCT_WHERE } from "../catalog/domain/product-where";
import { priceProduct, publicProductInclude, toProductDto } from "../catalog/product.mapper";
import { toAdminCampaignDto } from "./campaigns.service";
import type { SetDailyDealDto } from "./dto/deals.dto";
import { PricingService } from "./pricing.service";
import { RevalidateTags, StorefrontRevalidateService } from "./storefront-revalidate.service";

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000; // Asia/Dhaka, UTC+6, no daylight saving

/** End of the Asia/Dhaka calendar day that contains `at`. */
export function endOfDhakaDay(at: Date): Date {
  const local = new Date(at.getTime() + DHAKA_OFFSET_MS);
  const endLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 23, 59, 59, 999);
  return new Date(endLocal - DHAKA_OFFSET_MS);
}

/** Calendar date (Asia/Dhaka) as YYYY-MM-DD. */
export function dhakaDateLabel(at: Date): string {
  return new Date(at.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

const invalid = (fieldErrors: Record<string, string>) =>
  new AppError(400, "VALIDATION_FAILED", "প্রদত্ত তথ্য সঠিক নয়। অনুগ্রহ করে চিহ্নিত ঘরগুলো ঠিক করুন।", { fieldErrors });

/**
 * Today's deal (Features v2 #14). A deal is a Campaign of type DAILY_DEAL with one CampaignProduct; PricingService prices
 * it like a flash sale, so cart, quote and order charge the deal price with no extra code path. Only one deal runs at a time:
 * setting a new deal deactivates the running or upcoming ones.
 */
@Injectable()
export class DealsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly audit: AuditService,
    private readonly revalidate: StorefrontRevalidateService,
  ) {}

  /** `GET /deals/today` (public): the running deal, or null. Prices are the ones the server charges right now. */
  async today() {
    const at = new Date();
    const deal = await this.prisma.campaign.findFirst({
      where: { type: "DAILY_DEAL", isActive: true, startsAt: { lte: at }, endsAt: { gt: at } },
      orderBy: [{ startsAt: "desc" }, { id: "asc" }],
      include: { products: { orderBy: { position: "asc" }, take: 1 } },
    });
    const row = deal?.products[0];
    if (!deal || !row) return null;
    const product = await this.prisma.product.findFirst({
      where: { id: row.productId, ...PUBLIC_PRODUCT_WHERE },
      include: publicProductInclude,
    });
    if (!product) return null;
    const variant = row.variantId ? (product.variants.find((v) => v.id === row.variantId) ?? null) : null;
    if (row.variantId && !variant) return null;
    const rules = await this.pricing.rulesFor([product.id], at);
    const price = priceProduct(product, variant, rules, at);
    return {
      product: toProductDto(product, rules, at),
      dealPrice: paisaToTaka(price.unitPrice),
      regularPrice: paisaToTaka(price.listPrice),
      startsAt: deal.startsAt.toISOString(),
      endsAt: deal.endsAt.toISOString(),
      stockLeft: row.stockLimit === null ? null : Math.max(0, row.stockLimit - row.soldCount),
      serverTime: at.toISOString(),
    };
  }

  /** `GET /admin/deals/today`: the running or next upcoming deal as `{ deal }` (admin DTO; `deal` is null when none). */
  async current() {
    const at = new Date();
    const deal = await this.prisma.campaign.findFirst({
      where: { type: "DAILY_DEAL", isActive: true, endsAt: { gt: at } },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      include: { products: { orderBy: { position: "asc" } } },
    });
    return { deal: deal ? toAdminCampaignDto(deal) : null };
  }

  /** `PUT /admin/deals/today`: replaces the current deal. Runs from now until the end of today (Dhaka) unless `endsAt` is given. */
  async set(dto: SetDailyDealDto, actor: AuthenticatedUser, req: Request) {
    const at = new Date();
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : endOfDhakaDay(at);
    if (Number.isNaN(endsAt.getTime()) || endsAt <= at) throw invalid({ endsAt: "শেষের সময় এখনকার পরে হতে হবে" });

    const product = await this.prisma.product.findFirst({ where: { id: dto.productId, deletedAt: null }, include: { variants: true } });
    if (!product) throw invalid({ productId: "পণ্যটি পাওয়া যায়নি" });
    if (dto.variantId && !product.variants.some((v) => v.id === dto.variantId)) throw invalid({ variantId: "ভ্যারিয়েন্টটি এই পণ্যের নয়" });
    const variant = dto.variantId ? (product.variants.find((v) => v.id === dto.variantId) ?? null) : null;
    // Same list price as CampaignsService: the variant's, else the cheapest active variant's, else the base price.
    const candidates = variant ? [variant.price] : product.variants.filter((v) => v.isActive).map((v) => v.price);
    const listPaisa = candidates.length > 0 ? Math.min(...candidates.map(toPaisa)) : toPaisa(product.price);
    const salePaisa = takaToPaisa(dto.dealPrice);
    if (salePaisa >= listPaisa) throw invalid({ dealPrice: "অফার মূল্য বর্তমান দামের চেয়ে কম হতে হবে" });

    const id = await this.prisma.$transaction(async (tx) => {
      await tx.campaign.updateMany({ where: { type: "DAILY_DEAL", isActive: true, endsAt: { gt: at } }, data: { isActive: false } });
      const c = await tx.campaign.create({
        data: {
          type: "DAILY_DEAL",
          name: `আজকের অফার ${dhakaDateLabel(at)}`,
          startsAt: at,
          endsAt,
          isActive: true,
          products: {
            create: {
              productId: product.id,
              variantId: variant?.id ?? null,
              salePrice: paisaToDecimalString(salePaisa),
              stockLimit: dto.stockLimit ?? null,
            },
          },
        },
      });
      await this.audit.record(
        {
          actorId: actor.id,
          action: "deal.set",
          entityType: "Campaign",
          entityId: c.id,
          metadata: { productId: product.id, variantId: variant?.id ?? null, dealPrice: dto.dealPrice, endsAt: endsAt.toISOString() },
          ...auditContext(req),
        },
        tx,
      );
      return c.id;
    });
    this.revalidate.notify([RevalidateTags.campaigns, RevalidateTags.products], "deal.set");
    const saved = await this.prisma.campaign.findUnique({ where: { id }, include: { products: { orderBy: { position: "asc" } } } });
    return saved ? toAdminCampaignDto(saved) : null;
  }

  /** `DELETE /admin/deals/today`: ends every running or upcoming deal now. */
  async clear(actor: AuthenticatedUser, req: Request): Promise<void> {
    const at = new Date();
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.campaign.updateMany({
        where: { type: "DAILY_DEAL", isActive: true, endsAt: { gt: at } },
        data: { isActive: false },
      });
      await this.audit.record(
        {
          actorId: actor.id,
          action: "deal.clear",
          entityType: "Campaign",
          entityId: "daily-deal",
          metadata: { deactivated: count },
          ...auditContext(req),
        },
        tx,
      );
    });
    this.revalidate.notify([RevalidateTags.campaigns, RevalidateTags.products], "deal.clear");
  }
}
