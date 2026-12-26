import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppError, type AuthenticatedUser, type Page } from "../../common/contracts";
import { Prisma, type Campaign, type CampaignProduct } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService, auditContext } from "../audit/audit.service";
import { PUBLIC_PRODUCT_WHERE } from "../catalog/domain/product-where";
import { paisaToDecimalString, paisaToTaka, takaToPaisa, toPaisa } from "../catalog/domain/money";
import { publicProductInclude, toProductDto } from "../catalog/product.mapper";
import type { CampaignProductInput, CampaignsQueryDto, CreateCampaignDto, UpdateCampaignDto } from "./dto/promotions.dto";
import { PricingService } from "./pricing.service";
import { RevalidateTags, StorefrontRevalidateService } from "./storefront-revalidate.service";

const NOT_FOUND = () => new AppError(404, "NOT_FOUND", "ক্যাম্পেইনটি পাওয়া যায়নি");
const invalid = (fieldErrors: Record<string, string>) =>
  new AppError(400, "VALIDATION_FAILED", "প্রদত্ত তথ্য সঠিক নয়। অনুগ্রহ করে চিহ্নিত ঘরগুলো ঠিক করুন।", { fieldErrors });

export function toAdminCampaignDto(c: Campaign & { products?: CampaignProduct[] }) {
  return {
    id: c.id,
    type: c.type,
    name: c.name,
    slug: c.slug,
    title: c.title,
    subtitle: c.subtitle,
    imageUrl: c.imageUrl,
    linkUrl: c.linkUrl,
    startsAt: c.startsAt,
    endsAt: c.endsAt,
    isActive: c.isActive,
    position: c.position,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    products: c.products?.map((p) => ({
      id: p.id,
      productId: p.productId,
      variantId: p.variantId,
      salePrice: paisaToTaka(toPaisa(p.salePrice)),
      stockLimit: p.stockLimit,
      soldCount: p.soldCount,
    })),
  };
}

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly audit: AuditService,
    private readonly revalidate: StorefrontRevalidateService,
  ) {}

  /** `GET /campaigns/active`: the running flash sale (first by position) with its products, and running banners. */
  async active() {
    const at = new Date();
    const running = await this.prisma.campaign.findMany({
      where: { isActive: true, startsAt: { lte: at }, endsAt: { gt: at } },
      orderBy: [{ position: "asc" }, { startsAt: "asc" }],
      include: { products: { orderBy: { position: "asc" } } },
    });
    const flash = running.find((c) => c.type === "FLASH_SALE" && c.products.length > 0);
    let flashSale = null;
    if (flash) {
      const ids = [...new Set(flash.products.map((p) => p.productId))];
      const rows = await this.prisma.product.findMany({
        where: { id: { in: ids }, ...PUBLIC_PRODUCT_WHERE },
        include: publicProductInclude,
      });
      const rules = await this.pricing.rulesFor(ids, at);
      const byId = new Map(rows.map((r) => [r.id, toProductDto(r, rules, at)]));
      flashSale = {
        id: flash.id,
        name: flash.name,
        title: flash.title,
        subtitle: flash.subtitle,
        startsAt: flash.startsAt.toISOString(),
        endsAt: flash.endsAt.toISOString(),
        products: ids.map((id) => byId.get(id)).filter((p) => !!p),
      };
    }
    const banners = running
      .filter((c) => c.imageUrl)
      .map((c) => ({
        id: c.id,
        type: c.type,
        title: c.title ?? c.name,
        subtitle: c.subtitle,
        image: c.imageUrl,
        href: c.linkUrl,
        startsAt: c.startsAt.toISOString(),
        endsAt: c.endsAt.toISOString(),
      }));
    return { flashSale, banners, serverTime: at.toISOString() };
  }

  async list(q: CampaignsQueryDto): Promise<Page<ReturnType<typeof toAdminCampaignDto> & { productCount: number }>> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const now = new Date();
    const where: Prisma.CampaignWhereInput = {
      type: q.type,
      ...(q.state === "running" ? { startsAt: { lte: now }, endsAt: { gt: now } } : {}),
      ...(q.state === "upcoming" ? { startsAt: { gt: now } } : {}),
      ...(q.state === "ended" ? { endsAt: { lte: now } } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.campaign.count({ where }),
      this.prisma.campaign.findMany({
        where,
        orderBy: [{ startsAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { _count: { select: { products: true } } },
      }),
    ]);
    return { items: rows.map((c) => ({ ...toAdminCampaignDto(c), productCount: c._count.products })), total, page, pageSize };
  }

  async get(id: string) {
    const c = await this.prisma.campaign.findUnique({ where: { id }, include: { products: { orderBy: { position: "asc" } } } });
    if (!c) throw NOT_FOUND();
    return toAdminCampaignDto(c);
  }

  /** Resolve sale prices (salePrice or discountPercent of the current list price) and validate they discount. */
  private async resolveProducts(
    items: CampaignProductInput[],
  ): Promise<{ productId: string; variantId: string | null; salePrice: string; stockLimit: number | null }[]> {
    const products = await this.prisma.product.findMany({
      where: { id: { in: items.map((i) => i.productId) }, deletedAt: null },
      include: { variants: true },
    });
    const errors: Record<string, string> = {};
    const seen = new Set<string>();
    const out = items.map((item, i) => {
      const p = products.find((x) => x.id === item.productId);
      if (!p) {
        errors[`products.${i}.productId`] = "পণ্যটি পাওয়া যায়নি";
        return null;
      }
      const v = item.variantId ? p.variants.find((x) => x.id === item.variantId) : undefined;
      if (item.variantId && !v) {
        errors[`products.${i}.variantId`] = "ভ্যারিয়েন্টটি এই পণ্যের নয়";
        return null;
      }
      const key = `${item.productId}:${item.variantId ?? ""}`;
      if (seen.has(key)) errors[`products.${i}.productId`] = "একই পণ্য দুবার দেওয়া হয়েছে";
      seen.add(key);
      // Product-wide rules are compared with the cheapest active variant (or the base price).
      const candidates = v ? [v.price] : p.variants.filter((x) => x.isActive).map((x) => x.price);
      const listPaisa = candidates.length > 0 ? Math.min(...candidates.map(toPaisa)) : toPaisa(p.price);
      const salePaisa =
        item.salePrice !== undefined ? takaToPaisa(item.salePrice) : Math.round((listPaisa * (100 - (item.discountPercent ?? 0))) / 100);
      if (salePaisa >= listPaisa) errors[`products.${i}.salePrice`] = "অফার মূল্য বর্তমান দামের চেয়ে কম হতে হবে";
      return {
        productId: item.productId,
        variantId: item.variantId ?? null,
        salePrice: paisaToDecimalString(salePaisa),
        stockLimit: item.stockLimit ?? null,
      };
    });
    if (Object.keys(errors).length) throw invalid(errors);
    return out.filter((x): x is NonNullable<typeof x> => x !== null);
  }

  private checkWindow(startsAt: Date, endsAt: Date): void {
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || startsAt >= endsAt)
      throw invalid({ endsAt: "শেষের সময় শুরুর পরে হতে হবে" });
  }

  private conflict(err: unknown): never {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")
      throw new AppError(409, "CONFLICT", "এই স্লাগ ইতিমধ্যে ব্যবহৃত", { fieldErrors: { slug: "এই স্লাগ ইতিমধ্যে ব্যবহৃত" } });
    throw err;
  }

  async create(dto: CreateCampaignDto, actor: AuthenticatedUser, req: Request) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    this.checkWindow(startsAt, endsAt);
    if (dto.type === "BANNER" && dto.products?.length) throw invalid({ products: "ব্যানার ক্যাম্পেইনে পণ্য যোগ করা যায় না" });
    const products = await this.resolveProducts(dto.products ?? []);
    try {
      const id = await this.prisma.$transaction(async (tx) => {
        const c = await tx.campaign.create({
          data: {
            type: dto.type,
            name: dto.name,
            slug: dto.slug ?? null,
            title: dto.title,
            subtitle: dto.subtitle,
            imageUrl: dto.imageUrl ?? null,
            linkUrl: dto.linkUrl ?? null,
            startsAt,
            endsAt,
            isActive: dto.isActive ?? true,
            position: dto.position ?? 0,
          },
        });
        for (const [position, p] of products.entries()) await tx.campaignProduct.create({ data: { campaignId: c.id, ...p, position } });
        await this.audit.record(
          {
            actorId: actor.id,
            action: "campaign.create",
            entityType: "Campaign",
            entityId: c.id,
            metadata: { name: c.name, type: c.type, products: products.length },
            ...auditContext(req),
          },
          tx,
        );
        return c.id;
      });
      this.revalidate.notify([RevalidateTags.campaigns, RevalidateTags.products], "campaign.create");
      return this.get(id);
    } catch (err) {
      return this.conflict(err);
    }
  }

  async update(id: string, dto: UpdateCampaignDto, actor: AuthenticatedUser, req: Request) {
    const current = await this.prisma.campaign.findUnique({ where: { id } });
    if (!current) throw NOT_FOUND();
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : current.startsAt;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : current.endsAt;
    this.checkWindow(startsAt, endsAt);
    const type = dto.type ?? current.type;
    if (type === "BANNER" && dto.products?.length) throw invalid({ products: "ব্যানার ক্যাম্পেইনে পণ্য যোগ করা যায় না" });
    const products = dto.products ? await this.resolveProducts(dto.products) : null;
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.campaign.update({
          where: { id },
          data: {
            type,
            name: dto.name,
            slug: dto.slug,
            title: dto.title,
            subtitle: dto.subtitle,
            imageUrl: dto.imageUrl,
            linkUrl: dto.linkUrl,
            startsAt,
            endsAt,
            isActive: dto.isActive,
            position: dto.position,
          },
        });
        if (products) {
          // Keep soldCount of rows that stay (stock limits keep counting); replace the rest.
          const existing = await tx.campaignProduct.findMany({ where: { campaignId: id } });
          const key = (x: { productId: string; variantId: string | null }) => `${x.productId}:${x.variantId ?? ""}`;
          const wanted = new Map(products.map((p, position) => [key(p), { ...p, position }]));
          for (const row of existing) {
            const next = wanted.get(key(row));
            if (!next) await tx.campaignProduct.delete({ where: { id: row.id } });
            else {
              await tx.campaignProduct.update({
                where: { id: row.id },
                data: { salePrice: next.salePrice, stockLimit: next.stockLimit, position: next.position },
              });
              wanted.delete(key(row));
            }
          }
          for (const p of wanted.values()) await tx.campaignProduct.create({ data: { campaignId: id, ...p } });
        }
        await this.audit.record(
          {
            actorId: actor.id,
            action: "campaign.update",
            entityType: "Campaign",
            entityId: id,
            metadata: { fields: Object.keys(dto) },
            ...auditContext(req),
          },
          tx,
        );
      });
    } catch (err) {
      this.conflict(err);
    }
    this.revalidate.notify([RevalidateTags.campaigns, RevalidateTags.products], "campaign.update");
    return this.get(id);
  }

  async remove(id: string, actor: AuthenticatedUser, req: Request): Promise<void> {
    const c = await this.prisma.campaign.findUnique({ where: { id } });
    if (!c) throw NOT_FOUND();
    await this.prisma.$transaction(async (tx) => {
      await tx.campaign.delete({ where: { id } });
      await this.audit.record(
        {
          actorId: actor.id,
          action: "campaign.delete",
          entityType: "Campaign",
          entityId: id,
          metadata: { name: c.name },
          ...auditContext(req),
        },
        tx,
      );
    });
    this.revalidate.notify([RevalidateTags.campaigns, RevalidateTags.products], "campaign.delete");
  }
}
