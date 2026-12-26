import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppError, type AuthenticatedUser } from "../../common/contracts";
import type { Brand } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService, auditContext } from "../audit/audit.service";
import { RevalidateTags, StorefrontRevalidateService } from "../promotions/storefront-revalidate.service";
import { PUBLIC_PRODUCT_WHERE } from "./domain/product-where";
import type { CreateBrandDto, UpdateBrandDto } from "./dto/admin-catalog.dto";

export function toBrandDto(b: Brand, productCount = 0) {
  return { id: b.id, slug: b.slug, name: b.name, description: b.description, logo: b.logoUrl, isFeatured: b.isFeatured, productCount };
}

const NOT_FOUND = () => new AppError(404, "NOT_FOUND", "ব্র্যান্ডটি পাওয়া যায়নি");
const SLUG_TAKEN = () => new AppError(409, "CONFLICT", "এই স্লাগ ইতিমধ্যে ব্যবহৃত", { fieldErrors: { slug: "এই স্লাগ ইতিমধ্যে ব্যবহৃত" } });
const isUniqueViolation = (err: unknown) => typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002";

@Injectable()
export class BrandsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly revalidate: StorefrontRevalidateService,
  ) {}

  private async counts(where: object): Promise<Map<string, number>> {
    const groups = await this.prisma.product.groupBy({ by: ["brandId"], where, _count: { _all: true } });
    return new Map(groups.filter((g) => g.brandId).map((g) => [g.brandId as string, g._count._all]));
  }

  async publicList() {
    const [brands, counts] = await Promise.all([
      this.prisma.brand.findMany({ where: { isActive: true }, orderBy: [{ isFeatured: "desc" }, { name: "asc" }] }),
      this.counts(PUBLIC_PRODUCT_WHERE),
    ]);
    return { items: brands.map((b) => toBrandDto(b, counts.get(b.id) ?? 0)) };
  }

  async adminList() {
    const [brands, counts] = await Promise.all([
      this.prisma.brand.findMany({ orderBy: { name: "asc" } }),
      this.counts({ deletedAt: null }),
    ]);
    return {
      items: brands.map((b) => ({
        ...toBrandDto(b, counts.get(b.id) ?? 0),
        isActive: b.isActive,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
      })),
    };
  }

  async adminGet(id: string) {
    const b = await this.prisma.brand.findUnique({ where: { id } });
    if (!b) throw NOT_FOUND();
    const count = await this.prisma.product.count({ where: { brandId: id, deletedAt: null } });
    return { ...toBrandDto(b, count), isActive: b.isActive, createdAt: b.createdAt, updatedAt: b.updatedAt };
  }

  async create(dto: CreateBrandDto, actor: AuthenticatedUser, req: Request) {
    try {
      const b = await this.prisma.$transaction(async (tx) => {
        const created = await tx.brand.create({
          data: {
            slug: dto.slug,
            name: dto.name,
            description: dto.description,
            logoUrl: dto.logo,
            isFeatured: dto.isFeatured ?? false,
            isActive: dto.isActive ?? true,
          },
        });
        await this.audit.record(
          {
            actorId: actor.id,
            action: "brand.create",
            entityType: "Brand",
            entityId: created.id,
            metadata: { slug: created.slug },
            ...auditContext(req),
          },
          tx,
        );
        return created;
      });
      this.revalidate.notify([RevalidateTags.brands], "brand.create");
      return this.adminGet(b.id);
    } catch (err) {
      if (isUniqueViolation(err)) throw SLUG_TAKEN();
      throw err;
    }
  }

  async update(id: string, dto: UpdateBrandDto, actor: AuthenticatedUser, req: Request) {
    const before = await this.prisma.brand.findUnique({ where: { id } });
    if (!before) throw NOT_FOUND();
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.brand.update({
          where: { id },
          data: {
            slug: dto.slug,
            name: dto.name,
            description: dto.description,
            logoUrl: dto.logo,
            isFeatured: dto.isFeatured,
            isActive: dto.isActive,
          },
        });
        await this.audit.record(
          {
            actorId: actor.id,
            action: "brand.update",
            entityType: "Brand",
            entityId: id,
            metadata: { changes: dto },
            ...auditContext(req),
          },
          tx,
        );
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw SLUG_TAKEN();
      throw err;
    }
    this.revalidate.notify([RevalidateTags.brands, RevalidateTags.products], "brand.update");
    return this.adminGet(id);
  }

  async remove(id: string, actor: AuthenticatedUser, req: Request): Promise<void> {
    const b = await this.prisma.brand.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
    if (!b) throw NOT_FOUND();
    if (b._count.products > 0) {
      throw new AppError(409, "CONFLICT", "এই ব্র্যান্ডের পণ্য আছে; আগে পণ্যগুলো সরান অথবা ব্র্যান্ডটি নিষ্ক্রিয় করুন", {
        details: { products: b._count.products },
      });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.brand.delete({ where: { id } });
      await this.audit.record(
        { actorId: actor.id, action: "brand.delete", entityType: "Brand", entityId: id, metadata: { slug: b.slug }, ...auditContext(req) },
        tx,
      );
    });
    this.revalidate.notify([RevalidateTags.brands], "brand.delete");
  }
}
