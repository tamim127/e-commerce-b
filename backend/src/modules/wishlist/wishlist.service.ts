import { Injectable } from "@nestjs/common";
import { AppError } from "../../common/contracts";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { PUBLIC_PRODUCT_WHERE } from "../catalog/domain/product-where";
import { ProductsService } from "../catalog/products.service";

export const WISHLIST_MAX = 200;

@Injectable()
export class WishlistService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
  ) {}

  /** Newest first; products that are no longer published are listed with `product: null` so the UI can drop them. */
  async list(userId: string) {
    const rows = await this.prisma.wishlistItem.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: WISHLIST_MAX,
    });
    const products = await this.products.byIds(rows.map((r) => r.productId));
    return {
      items: rows.map((r) => ({ productId: r.productId, addedAt: r.createdAt.toISOString(), product: products.get(r.productId) ?? null })),
      total: rows.length,
    };
  }

  async add(userId: string, productId: string) {
    const product = await this.prisma.product.findFirst({ where: { id: productId, ...PUBLIC_PRODUCT_WHERE }, select: { id: true } });
    if (!product) throw new AppError(404, "NOT_FOUND", "পণ্যটি পাওয়া যায়নি");
    const existing = await this.prisma.wishlistItem.findUnique({ where: { userId_productId: { userId, productId } } });
    if (existing) return { productId, addedAt: existing.createdAt.toISOString(), created: false };
    const count = await this.prisma.wishlistItem.count({ where: { userId } });
    if (count >= WISHLIST_MAX) throw new AppError(409, "CONFLICT", `উইশলিস্টে সর্বোচ্চ ${WISHLIST_MAX}টি পণ্য রাখা যায়`);
    try {
      const row = await this.prisma.wishlistItem.create({ data: { userId, productId } });
      return { productId, addedAt: row.createdAt.toISOString(), created: true };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        const row = await this.prisma.wishlistItem.findUniqueOrThrow({ where: { userId_productId: { userId, productId } } });
        return { productId, addedAt: row.createdAt.toISOString(), created: false };
      }
      throw err;
    }
  }

  async remove(userId: string, productId: string): Promise<void> {
    await this.prisma.wishlistItem.deleteMany({ where: { userId, productId } });
  }
}
