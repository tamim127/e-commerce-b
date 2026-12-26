import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppError, type AuthenticatedUser, type Page } from "../../common/contracts";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService, auditContext } from "../audit/audit.service";
import { InventoryService } from "../inventory/inventory.service";
import { RevalidateTags, StorefrontRevalidateService } from "../promotions/storefront-revalidate.service";
import { paisaToDecimalString, paisaToTaka, takaToPaisa, toPaisa } from "./domain/money";
import { publishErrors, validateAttributes, validateCompareAt, validateVariants } from "./domain/product-validation";
import type { AdminProductsQueryDto, CreateProductDto, UpdateProductDto, VariantInput } from "./dto/admin-catalog.dto";
import { parseOptions, parseVariantOptions } from "./product.mapper";

const adminInclude = {
  brand: { select: { id: true, slug: true, name: true } },
  category: { select: { id: true, slug: true, name: true, isActive: true } },
  images: { orderBy: { position: "asc" } },
  attributes: { orderBy: { position: "asc" } },
  variants: { orderBy: { position: "asc" } },
} satisfies Prisma.ProductInclude;
type AdminProductRow = Prisma.ProductGetPayload<{ include: typeof adminInclude }>;

const NOT_FOUND = () => new AppError(404, "NOT_FOUND", "পণ্যটি পাওয়া যায়নি");
const invalid = (fieldErrors: Record<string, string>) =>
  new AppError(400, "VALIDATION_FAILED", "প্রদত্ত তথ্য সঠিক নয়। অনুগ্রহ করে চিহ্নিত ঘরগুলো ঠিক করুন।", { fieldErrors });

const money = (d: Prisma.Decimal | null) => (d === null ? null : paisaToTaka(toPaisa(d)));
const dec = (taka: number) => paisaToDecimalString(takaToPaisa(taka));

export function toAdminProductDto(p: AdminProductRow) {
  const activeVariants = p.variants.filter((v) => v.isActive);
  const stock = p.variants.length > 0 ? activeVariants.reduce((s, v) => s + v.stock, 0) : p.stock;
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    nameEn: p.nameEn,
    description: p.description,
    status: p.status,
    isFeatured: p.isFeatured,
    categoryId: p.categoryId,
    category: p.category,
    brandId: p.brandId,
    brand: p.brand,
    sku: p.sku,
    price: money(p.price),
    compareAtPrice: money(p.compareAtPrice),
    stock,
    productStock: p.stock,
    lowStockThreshold: p.lowStockThreshold,
    isLowStock: stock <= p.lowStockThreshold,
    tags: p.tags,
    deliveryDays: p.deliveryDays,
    weightGrams: p.weightGrams,
    seoTitle: p.seoTitle,
    seoDescription: p.seoDescription,
    rating: Number(p.ratingAvg.toString()),
    reviewsCount: p.reviewsCount,
    soldCount: p.soldCount,
    variantOptions: parseVariantOptions(p.variantOptions),
    variants: p.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      options: parseOptions(v.options),
      label: v.label,
      price: money(v.price),
      compareAtPrice: money(v.compareAtPrice),
      stock: v.stock,
      image: v.imageUrl,
      position: v.position,
      isActive: v.isActive,
    })),
    images: p.images.map((i) => ({ id: i.id, url: i.url, alt: i.alt, mediaAssetId: i.mediaAssetId, position: i.position })),
    attributes: p.attributes.map((a) => ({ key: a.key, label: a.label, value: a.value, valueType: a.valueType, unit: a.unit })),
    publishedAt: p.publishedAt,
    deletedAt: p.deletedAt,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}
export type AdminProductDto = ReturnType<typeof toAdminProductDto>;

function variantLabel(options: Record<string, string>, defs: { key: string; label: string }[]): string {
  return defs
    .map((d) => (options[d.key] ? `${d.label}: ${options[d.key]}` : ""))
    .filter(Boolean)
    .join(" · ");
}

function uniqueViolation(err: unknown): AppError | null {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") return null;
  const target = JSON.stringify(err.meta ?? {});
  if (target.includes("slug"))
    return new AppError(409, "CONFLICT", "এই স্লাগ ইতিমধ্যে ব্যবহৃত", { fieldErrors: { slug: "এই স্লাগ ইতিমধ্যে ব্যবহৃত" } });
  if (target.includes("sku"))
    return new AppError(409, "CONFLICT", "এই SKU ইতিমধ্যে ব্যবহৃত", { fieldErrors: { sku: "এই SKU ইতিমধ্যে ব্যবহৃত" } });
  return new AppError(409, "CONFLICT", "তথ্যটি ইতিমধ্যে বিদ্যমান");
}

@Injectable()
export class AdminProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly revalidate: StorefrontRevalidateService,
  ) {}

  async list(q: AdminProductsQueryDto): Promise<Page<AdminProductDto>> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const and: Prisma.ProductWhereInput[] = [{ deletedAt: q.deleted ? { not: null } : null }];
    if (q.q) {
      const like = { contains: q.q, mode: "insensitive" as const };
      and.push({ OR: [{ name: like }, { nameEn: like }, { slug: like }, { sku: like }, { variants: { some: { sku: like } } }] });
    }
    if (q.status) and.push({ status: q.status });
    if (q.categoryId) and.push({ categoryId: q.categoryId });
    if (q.brandId) and.push({ brandId: q.brandId });
    if (q.featured !== undefined) and.push({ isFeatured: q.featured });
    const sort = q.sort ?? "-updatedAt";
    const field = sort.replace(/^-/, "") as "updatedAt" | "createdAt" | "name" | "price" | "stock" | "soldCount";
    const orderBy: Prisma.ProductOrderByWithRelationInput[] = [{ [field]: sort.startsWith("-") ? "desc" : "asc" }, { id: "asc" }];
    const where: Prisma.ProductWhereInput = { AND: and };
    const [total, rows] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize, include: adminInclude }),
    ]);
    return { items: rows.map(toAdminProductDto), total, page, pageSize };
  }

  async get(id: string): Promise<AdminProductDto> {
    const p = await this.prisma.product.findUnique({ where: { id }, include: adminInclude });
    if (!p) throw NOT_FOUND();
    return toAdminProductDto(p);
  }

  private async assertRefs(categoryId: string | undefined, brandId: string | null | undefined): Promise<void> {
    const errors: Record<string, string> = {};
    if (categoryId && !(await this.prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } })))
      errors.categoryId = "ক্যাটাগরি পাওয়া যায়নি";
    if (brandId && !(await this.prisma.brand.findUnique({ where: { id: brandId }, select: { id: true } })))
      errors.brandId = "ব্র্যান্ড পাওয়া যায়নি";
    if (Object.keys(errors).length) throw invalid(errors);
  }

  async create(dto: CreateProductDto, actor: AuthenticatedUser, req: Request): Promise<AdminProductDto> {
    const optionDefs = dto.variantOptions ?? [];
    const variants = dto.variants ?? [];
    const errors = {
      ...validateVariants(optionDefs, variants),
      ...validateAttributes(dto.attributes ?? []),
      ...validateCompareAt(dto.price, dto.compareAtPrice),
    };
    if (variants.some((v) => v.id)) errors.variants = "নতুন পণ্যের ভ্যারিয়েন্টে id দেওয়া যাবে না";
    if (variants.length > 0 && dto.stock) errors.stock = "ভ্যারিয়েন্টসহ পণ্যের স্টক প্রতিটি ভ্যারিয়েন্টে দিন";
    if (Object.keys(errors).length) throw invalid(errors);
    await this.assertRefs(dto.categoryId, dto.brandId);

    const activePrices = variants.filter((v) => v.isActive !== false).map((v) => v.price);
    const basePrice = activePrices.length > 0 ? Math.min(...activePrices) : dto.price;
    try {
      const id = await this.prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: {
            slug: dto.slug,
            name: dto.name,
            nameEn: dto.nameEn,
            description: dto.description ?? "",
            categoryId: dto.categoryId,
            brandId: dto.brandId ?? null,
            sku: dto.sku ?? null,
            price: dec(basePrice),
            compareAtPrice: variants.length > 0 || dto.compareAtPrice == null ? null : dec(dto.compareAtPrice),
            stock: variants.length > 0 ? 0 : (dto.stock ?? 0),
            lowStockThreshold: dto.lowStockThreshold ?? (await this.defaultLowStockThreshold(tx)),
            status: "DRAFT",
            isFeatured: dto.isFeatured ?? false,
            tags: dto.tags ?? [],
            deliveryDays: dto.deliveryDays ?? 3,
            weightGrams: dto.weightGrams,
            seoTitle: dto.seoTitle,
            seoDescription: dto.seoDescription,
            variantOptions: optionDefs as unknown as Prisma.InputJsonValue,
          },
        });
        if (variants.length === 0 && (dto.stock ?? 0) > 0) {
          await this.inventory.recordInitial(tx, { productId: product.id, variantId: null, quantity: dto.stock!, actorId: actor.id });
        }
        for (const [index, v] of variants.entries()) await this.createVariant(tx, product.id, v, index, optionDefs, actor.id);
        await this.replaceImages(tx, product.id, dto.images ?? []);
        await this.replaceAttributes(tx, product.id, dto.attributes ?? []);
        await this.audit.record(
          {
            actorId: actor.id,
            action: "product.create",
            entityType: "Product",
            entityId: product.id,
            metadata: { slug: product.slug, name: product.name },
            ...auditContext(req),
          },
          tx,
        );
        return product.id;
      });
      return this.get(id);
    } catch (err) {
      throw uniqueViolation(err) ?? err;
    }
  }

  async update(id: string, dto: UpdateProductDto, actor: AuthenticatedUser, req: Request): Promise<AdminProductDto> {
    const current = await this.prisma.product.findUnique({ where: { id }, include: adminInclude });
    if (!current) throw NOT_FOUND();
    const optionDefs = dto.variantOptions ?? parseVariantOptions(current.variantOptions);
    const existing = new Map(current.variants.map((v) => [v.id, v]));
    const finalVariants: (VariantInput & { isActive?: boolean })[] =
      dto.variants ??
      current.variants
        .filter((v) => v.isActive)
        .map((v) => ({ id: v.id, sku: v.sku, options: parseOptions(v.options), price: toPaisa(v.price) / 100, isActive: true }));

    const errors: Record<string, string> = {
      ...validateVariants(
        optionDefs,
        finalVariants.filter((v) => v.isActive !== false),
      ),
      ...validateAttributes(dto.attributes ?? []),
      ...validateCompareAt(dto.price ?? toPaisa(current.price) / 100, dto.compareAtPrice),
    };
    (dto.variants ?? []).forEach((v, i) => {
      if (!v.id) return;
      const before = existing.get(v.id);
      if (!before) errors[`variants.${i}.id`] = "এই ভ্যারিয়েন্ট এই পণ্যের নয়";
      else if (v.stock !== undefined && v.stock !== before.stock)
        errors[`variants.${i}.stock`] = "স্টক পরিবর্তন করতে ইনভেন্টরি অ্যাডজাস্টমেন্ট ব্যবহার করুন";
    });
    if (dto.stock !== undefined && dto.stock !== current.stock) errors.stock = "স্টক পরিবর্তন করতে ইনভেন্টরি অ্যাডজাস্টমেন্ট ব্যবহার করুন";
    if (Object.keys(errors).length) throw invalid(errors);
    await this.assertRefs(dto.categoryId, dto.brandId);

    try {
      await this.prisma.$transaction(async (tx) => {
        if (dto.variants) {
          const keep = new Set<string>();
          for (const [index, v] of dto.variants.entries()) {
            if (v.id) {
              keep.add(v.id);
              await tx.productVariant.update({
                where: { id: v.id },
                data: {
                  sku: v.sku,
                  options: v.options as Prisma.InputJsonValue,
                  label: v.label ?? variantLabel(v.options, optionDefs),
                  price: dec(v.price),
                  compareAtPrice: v.compareAtPrice == null ? null : dec(v.compareAtPrice),
                  imageUrl: v.image ?? null,
                  isActive: v.isActive ?? true,
                  position: index,
                },
              });
            } else {
              keep.add(await this.createVariant(tx, id, v, index, optionDefs, actor.id));
            }
          }
          // Variants left out are deactivated, not deleted: order history and the stock ledger keep pointing at them.
          await tx.productVariant.updateMany({ where: { productId: id, id: { notIn: [...keep] } }, data: { isActive: false } });
        }
        const active = await tx.productVariant.findMany({ where: { productId: id, isActive: true }, select: { price: true } });
        const lowest = active.length > 0 ? Math.min(...active.map((v) => toPaisa(v.price))) : null;
        await tx.product.update({
          where: { id },
          data: {
            slug: dto.slug,
            name: dto.name,
            nameEn: dto.nameEn,
            description: dto.description,
            categoryId: dto.categoryId,
            brandId: dto.brandId,
            sku: dto.sku,
            price: lowest !== null ? paisaToDecimalString(lowest) : dto.price !== undefined ? dec(dto.price) : undefined,
            compareAtPrice: dto.compareAtPrice === undefined ? undefined : dto.compareAtPrice === null ? null : dec(dto.compareAtPrice),
            lowStockThreshold: dto.lowStockThreshold,
            isFeatured: dto.isFeatured,
            tags: dto.tags,
            deliveryDays: dto.deliveryDays,
            weightGrams: dto.weightGrams,
            seoTitle: dto.seoTitle,
            seoDescription: dto.seoDescription,
            variantOptions: dto.variantOptions ? (dto.variantOptions as unknown as Prisma.InputJsonValue) : undefined,
          },
        });
        if (dto.images) await this.replaceImages(tx, id, dto.images);
        if (dto.attributes) await this.replaceAttributes(tx, id, dto.attributes);
        await this.audit.record(
          {
            actorId: actor.id,
            action: "product.update",
            entityType: "Product",
            entityId: id,
            metadata: { fields: Object.keys(dto) },
            ...auditContext(req),
          },
          tx,
        );
      });
    } catch (err) {
      throw uniqueViolation(err) ?? err;
    }
    const after = await this.get(id);
    this.revalidate.notify(
      [RevalidateTags.products, RevalidateTags.product(current.slug), RevalidateTags.product(after.slug)],
      "product.update",
    );
    return after;
  }

  private async createVariant(
    tx: Prisma.TransactionClient,
    productId: string,
    v: VariantInput,
    index: number,
    defs: { key: string; label: string }[],
    actorId: string,
  ): Promise<string> {
    const created = await tx.productVariant.create({
      data: {
        productId,
        sku: v.sku,
        options: v.options as Prisma.InputJsonValue,
        label: v.label ?? variantLabel(v.options, defs),
        price: dec(v.price),
        compareAtPrice: v.compareAtPrice == null ? null : dec(v.compareAtPrice),
        stock: v.stock ?? 0,
        imageUrl: v.image ?? null,
        isActive: v.isActive ?? true,
        position: index,
      },
    });
    if ((v.stock ?? 0) > 0) await this.inventory.recordInitial(tx, { productId, variantId: created.id, quantity: v.stock!, actorId });
    return created.id;
  }

  private async replaceImages(
    tx: Prisma.TransactionClient,
    productId: string,
    images: { url: string; alt?: string; mediaAssetId?: string }[],
  ): Promise<void> {
    await tx.productImage.deleteMany({ where: { productId } });
    if (images.length === 0) return;
    const assetIds = images.map((i) => i.mediaAssetId).filter((x): x is string => !!x);
    const known = new Set((await tx.mediaAsset.findMany({ where: { id: { in: assetIds } }, select: { id: true } })).map((a) => a.id));
    await tx.productImage.createMany({
      data: images.map((img, position) => ({
        productId,
        url: img.url,
        alt: img.alt ?? null,
        mediaAssetId: img.mediaAssetId && known.has(img.mediaAssetId) ? img.mediaAssetId : null,
        position,
      })),
    });
  }

  private async replaceAttributes(
    tx: Prisma.TransactionClient,
    productId: string,
    attributes: { key: string; label: string; value: string; valueType?: "STRING" | "NUMBER" | "BOOLEAN"; unit?: string }[],
  ): Promise<void> {
    await tx.productAttribute.deleteMany({ where: { productId } });
    if (attributes.length === 0) return;
    await tx.productAttribute.createMany({
      data: attributes.map((a, position) => ({
        productId,
        key: a.key,
        label: a.label,
        value: a.value,
        valueType: a.valueType ?? "STRING",
        unit: a.unit ?? null,
        position,
      })),
    });
  }

  /** `lowStockThreshold` business setting (A06 settings registry), default 5. */
  private async defaultLowStockThreshold(tx: Prisma.TransactionClient): Promise<number> {
    const row = await tx.businessSetting.findUnique({ where: { key: "lowStockThreshold" }, select: { value: true } });
    const value = row?.value;
    return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 5;
  }

  async setStatus(id: string, status: "ACTIVE" | "DRAFT" | "ARCHIVED", actor: AuthenticatedUser, req: Request): Promise<AdminProductDto> {
    const p = await this.prisma.product.findUnique({ where: { id }, include: adminInclude });
    if (!p || p.deletedAt) throw NOT_FOUND();
    if (status === "ACTIVE") {
      const errors = publishErrors({
        name: p.name,
        price: toPaisa(p.price),
        imageCount: p.images.length,
        hasOptions: parseVariantOptions(p.variantOptions).length > 0,
        activeVariantCount: p.variants.filter((v) => v.isActive).length,
        categoryActive: p.category.isActive,
      });
      if (Object.keys(errors).length) throw new AppError(422, "UNPROCESSABLE", "পণ্যটি এখনো প্রকাশের উপযোগী নয়", { fieldErrors: errors });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: { status, publishedAt: status === "ACTIVE" ? (p.publishedAt ?? new Date()) : undefined },
      });
      const action = status === "ACTIVE" ? "product.publish" : status === "DRAFT" ? "product.unpublish" : "product.archive";
      await this.audit.record(
        { actorId: actor.id, action, entityType: "Product", entityId: id, metadata: { from: p.status, to: status }, ...auditContext(req) },
        tx,
      );
    });
    this.revalidate.notify([RevalidateTags.products, RevalidateTags.product(p.slug)], `product.status.${status}`);
    return this.get(id);
  }

  async softDelete(id: string, actor: AuthenticatedUser, req: Request): Promise<void> {
    const p = await this.prisma.product.findUnique({ where: { id }, select: { id: true, slug: true, deletedAt: true, status: true } });
    if (!p || p.deletedAt) throw NOT_FOUND();
    await this.prisma.$transaction(async (tx) => {
      await tx.product.update({ where: { id }, data: { deletedAt: new Date(), status: "ARCHIVED" } });
      await this.audit.record(
        {
          actorId: actor.id,
          action: "product.delete",
          entityType: "Product",
          entityId: id,
          metadata: { slug: p.slug, previousStatus: p.status },
          ...auditContext(req),
        },
        tx,
      );
    });
    this.revalidate.notify([RevalidateTags.products, RevalidateTags.product(p.slug)], "product.delete");
  }

  async restore(id: string, actor: AuthenticatedUser, req: Request): Promise<AdminProductDto> {
    const p = await this.prisma.product.findUnique({ where: { id }, select: { id: true, deletedAt: true } });
    if (!p || !p.deletedAt) throw NOT_FOUND();
    await this.prisma.$transaction(async (tx) => {
      await tx.product.update({ where: { id }, data: { deletedAt: null, status: "DRAFT" } });
      await this.audit.record(
        { actorId: actor.id, action: "product.restore", entityType: "Product", entityId: id, ...auditContext(req) },
        tx,
      );
    });
    return this.get(id);
  }
}
