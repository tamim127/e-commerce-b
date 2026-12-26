import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppError, type AuthenticatedUser } from "../../common/contracts";
import type { Category, Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService, auditContext } from "../audit/audit.service";
import { RevalidateTags, StorefrontRevalidateService } from "../promotions/storefront-revalidate.service";
import { buildTree, descendantIds, wouldCreateCycle } from "./domain/catalog-query";
import { PUBLIC_PRODUCT_WHERE } from "./domain/product-where";
import type { CreateCategoryDto, UpdateCategoryDto } from "./dto/admin-catalog.dto";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string) => UUID.test(v);

export interface CategoryDto {
  id: string;
  slug: string;
  name: string;
  nameEn: string | null;
  description: string | null;
  image: string | null;
  icon: string | null;
  parentId: string | null;
  filterableAttributes: string[];
  order: number;
  productCount: number;
  seoTitle: string | null;
  seoDescription: string | null;
}

export function toCategoryDto(c: Category, productCount = 0): CategoryDto {
  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    nameEn: c.nameEn,
    description: c.description,
    image: c.imageUrl,
    icon: c.icon,
    parentId: c.parentId,
    filterableAttributes: c.filterableAttributes,
    order: c.position,
    productCount,
    seoTitle: c.seoTitle,
    seoDescription: c.seoDescription,
  };
}

const NOT_FOUND = () => new AppError(404, "NOT_FOUND", "ক্যাটাগরিটি পাওয়া যায়নি");

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly revalidate: StorefrontRevalidateService,
  ) {}

  /** Category (by slug or id) and its descendants, active only. null when not found. */
  async resolveWithDescendants(slugOrId: string): Promise<{ category: Category; ids: string[] } | null> {
    const all = await this.prisma.category.findMany({ where: { isActive: true } });
    const category = all.find((c) => c.slug === slugOrId || (isUuid(slugOrId) && c.id === slugOrId));
    if (!category) return null;
    return { category, ids: descendantIds(all, category.id) };
  }

  /** Direct published product counts per category, rolled up to ancestors. */
  private async rolledUpCounts(categories: Category[]): Promise<Map<string, number>> {
    const grouped = await this.prisma.product.groupBy({ by: ["categoryId"], where: PUBLIC_PRODUCT_WHERE, _count: { _all: true } });
    const direct = new Map(grouped.map((g) => [g.categoryId, g._count._all]));
    const totals = new Map<string, number>();
    for (const c of categories) {
      totals.set(
        c.id,
        descendantIds(categories, c.id).reduce((sum, id) => sum + (direct.get(id) ?? 0), 0),
      );
    }
    return totals;
  }

  async publicList(flat: boolean) {
    const categories = await this.prisma.category.findMany({ where: { isActive: true }, orderBy: [{ position: "asc" }, { name: "asc" }] });
    // Children of hidden parents are hidden too.
    const activeIds = new Set(categories.map((c) => c.id));
    const visible = categories.filter((c) => !c.parentId || activeIds.has(c.parentId));
    const counts = await this.rolledUpCounts(visible);
    const dtos = visible.map((c) => toCategoryDto(c, counts.get(c.id) ?? 0));
    return { items: flat ? dtos : buildTree(dtos.map((d) => ({ ...d, position: d.order }))).map(stripPosition) };
  }

  async publicBySlug(slug: string) {
    const all = await this.prisma.category.findMany({ where: { isActive: true }, orderBy: [{ position: "asc" }, { name: "asc" }] });
    const category = all.find((c) => c.slug === slug);
    if (!category) throw NOT_FOUND();
    const counts = await this.rolledUpCounts(all);
    const byId = new Map(all.map((c) => [c.id, c]));
    const breadcrumbs: CategoryDto[] = [];
    let cursor: Category | undefined = category;
    const guard = new Set<string>();
    while (cursor && !guard.has(cursor.id)) {
      guard.add(cursor.id);
      breadcrumbs.unshift(toCategoryDto(cursor, counts.get(cursor.id) ?? 0));
      cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
    }
    if (category.parentId && !byId.has(category.parentId)) throw NOT_FOUND(); // parent hidden
    return {
      ...toCategoryDto(category, counts.get(category.id) ?? 0),
      parent: category.parentId ? toCategoryDto(byId.get(category.parentId)!, counts.get(category.parentId) ?? 0) : null,
      children: all.filter((c) => c.parentId === category.id).map((c) => toCategoryDto(c, counts.get(c.id) ?? 0)),
      breadcrumbs,
    };
  }

  // ───────────── admin ─────────────

  async adminList() {
    const categories = await this.prisma.category.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }] });
    const grouped = await this.prisma.product.groupBy({ by: ["categoryId"], where: { deletedAt: null }, _count: { _all: true } });
    const direct = new Map(grouped.map((g) => [g.categoryId, g._count._all]));
    return {
      items: categories.map((c) => ({
        ...toCategoryDto(c, direct.get(c.id) ?? 0),
        isActive: c.isActive,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
    };
  }

  async adminGet(id: string) {
    const c = await this.prisma.category.findUnique({ where: { id } });
    if (!c) throw NOT_FOUND();
    const count = await this.prisma.product.count({ where: { categoryId: id, deletedAt: null } });
    return { ...toCategoryDto(c, count), isActive: c.isActive, createdAt: c.createdAt, updatedAt: c.updatedAt };
  }

  private async assertParent(id: string | null, parentId: string | null | undefined): Promise<void> {
    if (!parentId) return;
    const all = await this.prisma.category.findMany({ select: { id: true, parentId: true } });
    if (!all.some((c) => c.id === parentId))
      throw new AppError(400, "VALIDATION_FAILED", "প্যারেন্ট ক্যাটাগরি পাওয়া যায়নি", {
        fieldErrors: { parentId: "প্যারেন্ট ক্যাটাগরি পাওয়া যায়নি" },
      });
    if (id && wouldCreateCycle(all, id, parentId)) {
      throw new AppError(400, "VALIDATION_FAILED", "ক্যাটাগরি নিজের বা নিজের সাব-ক্যাটাগরির অধীনে রাখা যায় না", {
        fieldErrors: { parentId: "চক্রাকার সম্পর্ক তৈরি হবে" },
      });
    }
  }

  private slugTaken(err: unknown): boolean {
    return typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002";
  }

  async create(dto: CreateCategoryDto, actor: AuthenticatedUser, req: Request) {
    await this.assertParent(null, dto.parentId);
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const c = await tx.category.create({ data: this.toData(dto) as Prisma.CategoryUncheckedCreateInput });
        await this.audit.record(
          {
            actorId: actor.id,
            action: "category.create",
            entityType: "Category",
            entityId: c.id,
            metadata: { slug: c.slug, name: c.name },
            ...auditContext(req),
          },
          tx,
        );
        return c;
      });
      this.revalidate.notify([RevalidateTags.categories], "category.create");
      return this.adminGet(created.id);
    } catch (err) {
      if (this.slugTaken(err))
        throw new AppError(409, "CONFLICT", "এই স্লাগ ইতিমধ্যে ব্যবহৃত", { fieldErrors: { slug: "এই স্লাগ ইতিমধ্যে ব্যবহৃত" } });
      throw err;
    }
  }

  async update(id: string, dto: UpdateCategoryDto, actor: AuthenticatedUser, req: Request) {
    const before = await this.prisma.category.findUnique({ where: { id } });
    if (!before) throw NOT_FOUND();
    if (dto.parentId !== undefined) await this.assertParent(id, dto.parentId);
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.category.update({ where: { id }, data: this.toData(dto) });
        await this.audit.record(
          {
            actorId: actor.id,
            action: "category.update",
            entityType: "Category",
            entityId: id,
            metadata: { changes: dto },
            ...auditContext(req),
          },
          tx,
        );
      });
    } catch (err) {
      if (this.slugTaken(err))
        throw new AppError(409, "CONFLICT", "এই স্লাগ ইতিমধ্যে ব্যবহৃত", { fieldErrors: { slug: "এই স্লাগ ইতিমধ্যে ব্যবহৃত" } });
      throw err;
    }
    this.revalidate.notify([RevalidateTags.categories, RevalidateTags.category(before.slug), RevalidateTags.products], "category.update");
    return this.adminGet(id);
  }

  async remove(id: string, actor: AuthenticatedUser, req: Request): Promise<void> {
    const c = await this.prisma.category.findUnique({ where: { id }, include: { _count: { select: { children: true, products: true } } } });
    if (!c) throw NOT_FOUND();
    if (c._count.children > 0 || c._count.products > 0) {
      throw new AppError(409, "CONFLICT", "এই ক্যাটাগরিতে সাব-ক্যাটাগরি বা পণ্য আছে; আগে সেগুলো সরান অথবা ক্যাটাগরিটি নিষ্ক্রিয় করুন", {
        details: { children: c._count.children, products: c._count.products },
      });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.category.delete({ where: { id } });
      await this.audit.record(
        {
          actorId: actor.id,
          action: "category.delete",
          entityType: "Category",
          entityId: id,
          metadata: { slug: c.slug },
          ...auditContext(req),
        },
        tx,
      );
    });
    this.revalidate.notify([RevalidateTags.categories, RevalidateTags.category(c.slug)], "category.delete");
  }

  private toData(dto: UpdateCategoryDto): Prisma.CategoryUncheckedUpdateInput {
    return {
      slug: dto.slug,
      name: dto.name,
      nameEn: dto.nameEn,
      description: dto.description,
      imageUrl: dto.image,
      icon: dto.icon,
      parentId: dto.parentId,
      filterableAttributes: dto.filterableAttributes,
      position: dto.order,
      isActive: dto.isActive,
      seoTitle: dto.seoTitle,
      seoDescription: dto.seoDescription,
    };
  }
}

function stripPosition<T extends { position: number; children: T[] }>(node: T): Omit<T, "position"> {
  const { position: _position, children, ...rest } = node;
  return { ...rest, children: children.map(stripPosition) } as unknown as Omit<T, "position">;
}
