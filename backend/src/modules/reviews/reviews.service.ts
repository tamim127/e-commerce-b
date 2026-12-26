import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppError, type AuthenticatedUser } from "../../common/contracts";
import { Prisma, type Review } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService, auditContext } from "../audit/audit.service";
import { PUBLIC_PRODUCT_WHERE } from "../catalog/domain/product-where";
import { RevalidateTags, StorefrontRevalidateService } from "../promotions/storefront-revalidate.service";
import type { AdminReviewsQueryDto, CreateReviewDto, ModerateReviewDto, ReviewsQueryDto } from "./dto/reviews.dto";

export function toReviewDto(r: Review) {
  return {
    id: r.id,
    productId: r.productId,
    authorName: r.authorName,
    rating: r.rating,
    title: r.title ?? "",
    comment: r.comment,
    createdAt: r.createdAt.toISOString(),
    verifiedPurchase: r.verifiedPurchase,
  };
}

const PRODUCT_NOT_FOUND = () => new AppError(404, "NOT_FOUND", "পণ্যটি পাওয়া যায়নি");

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly revalidate: StorefrontRevalidateService,
  ) {}

  private async publicProduct(slug: string) {
    const p = await this.prisma.product.findFirst({ where: { slug, ...PUBLIC_PRODUCT_WHERE }, select: { id: true, slug: true } });
    if (!p) throw PRODUCT_NOT_FOUND();
    return p;
  }

  async listForProduct(slug: string, q: ReviewsQueryDto) {
    const product = await this.publicProduct(slug);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 10;
    const where: Prisma.ReviewWhereInput = { productId: product.id, status: "APPROVED" };
    const orderBy: Prisma.ReviewOrderByWithRelationInput[] =
      q.sort === "highest"
        ? [{ rating: "desc" }, { createdAt: "desc" }]
        : q.sort === "lowest"
          ? [{ rating: "asc" }, { createdAt: "desc" }]
          : [{ createdAt: "desc" }];
    const [total, rows, groups] = await Promise.all([
      this.prisma.review.count({ where }),
      this.prisma.review.findMany({ where, orderBy: [...orderBy, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.review.groupBy({ by: ["rating"], where, _count: { _all: true } }),
    ]);
    const distribution: Record<string, number> = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
    let sum = 0;
    for (const g of groups) {
      distribution[String(g.rating)] = g._count._all;
      sum += g.rating * g._count._all;
    }
    return {
      items: rows.map(toReviewDto),
      total,
      page,
      pageSize,
      summary: { average: total > 0 ? Math.round((sum / total) * 100) / 100 : 0, count: total, distribution },
    };
  }

  /** Verified purchase = the user has a DELIVERED order containing the product (read-only query on A05's tables). */
  private async deliveredOrderId(userId: string, productId: string): Promise<string | null> {
    const order = await this.prisma.order.findFirst({
      where: { userId, status: "DELIVERED", items: { some: { productId } } },
      orderBy: [{ deliveredAt: "desc" }, { createdAt: "desc" }],
      select: { id: true },
    });
    return order?.id ?? null;
  }

  async eligibility(slug: string, user: AuthenticatedUser) {
    const product = await this.publicProduct(slug);
    const existing = await this.prisma.review.findUnique({
      where: { productId_userId: { productId: product.id, userId: user.id } },
      select: { id: true, status: true },
    });
    if (existing) return { eligible: false, reason: "ALREADY_REVIEWED", review: existing };
    const orderId = await this.deliveredOrderId(user.id, product.id);
    return orderId ? { eligible: true, reason: null, review: null } : { eligible: false, reason: "NOT_PURCHASED", review: null };
  }

  async create(slug: string, dto: CreateReviewDto, user: AuthenticatedUser) {
    const product = await this.publicProduct(slug);
    const orderId = await this.deliveredOrderId(user.id, product.id);
    if (!orderId) throw new AppError(403, "REVIEW_NOT_ALLOWED", "শুধু ডেলিভারি পাওয়া পণ্যের রিভিউ দেওয়া যায়");
    try {
      const review = await this.prisma.review.create({
        data: {
          productId: product.id,
          userId: user.id,
          orderId,
          authorName: (user.fullName || "গ্রাহক").slice(0, 120),
          rating: dto.rating,
          title: dto.title ?? null,
          comment: dto.comment,
          status: "PENDING",
          verifiedPurchase: true,
        },
      });
      return { ...toReviewDto(review), status: review.status };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new AppError(409, "REVIEW_EXISTS", "আপনি এই পণ্যের রিভিউ আগেই দিয়েছেন");
      }
      throw err;
    }
  }

  // ───────────── moderation ─────────────

  async adminList(q: AdminReviewsQueryDto) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const where: Prisma.ReviewWhereInput = {
      status: q.status,
      productId: q.productId,
      rating: q.rating,
      ...(q.q
        ? {
            OR: [
              { comment: { contains: q.q, mode: "insensitive" } },
              { title: { contains: q.q, mode: "insensitive" } },
              { authorName: { contains: q.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.review.count({ where }),
      this.prisma.review.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { product: { select: { id: true, slug: true, name: true } }, order: { select: { orderNumber: true } } },
      }),
    ]);
    return {
      items: rows.map((r) => ({
        ...toReviewDto(r),
        status: r.status,
        userId: r.userId,
        product: r.product,
        orderNumber: r.order?.orderNumber ?? null,
        moderatedById: r.moderatedById,
        moderatedAt: r.moderatedAt,
        moderationNote: r.moderationNote,
      })),
      total,
      page,
      pageSize,
    };
  }

  /** Changes status and recomputes the product's rating aggregates from APPROVED reviews in the same transaction. */
  async moderate(id: string, dto: ModerateReviewDto, actor: AuthenticatedUser, req: Request) {
    const review = await this.prisma.review.findUnique({ where: { id }, include: { product: { select: { slug: true } } } });
    if (!review) throw new AppError(404, "NOT_FOUND", "রিভিউটি পাওয়া যায়নি");
    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await tx.review.update({
        where: { id },
        data: { status: dto.status, moderationNote: dto.moderationNote, moderatedById: actor.id, moderatedAt: new Date() },
      });
      await this.recomputeAggregates(tx, review.productId);
      await this.audit.record(
        {
          actorId: actor.id,
          action: "review.moderate",
          entityType: "Review",
          entityId: id,
          metadata: { from: review.status, to: dto.status, productId: review.productId },
          ...auditContext(req),
        },
        tx,
      );
      return r;
    });
    if (review.status !== dto.status)
      this.revalidate.notify([RevalidateTags.product(review.product.slug), RevalidateTags.reviews(review.product.slug)], "review.moderate");
    return { ...toReviewDto(updated), status: updated.status, moderatedAt: updated.moderatedAt, moderationNote: updated.moderationNote };
  }

  async recomputeAggregates(tx: Prisma.TransactionClient, productId: string): Promise<void> {
    // Lock the product row so concurrent moderations write consistent aggregates.
    await tx.$queryRaw`SELECT id FROM products WHERE id = ${productId}::uuid FOR UPDATE`;
    const agg = await tx.review.aggregate({ where: { productId, status: "APPROVED" }, _avg: { rating: true }, _count: { _all: true } });
    const avg = agg._avg.rating ?? 0;
    await tx.product.update({
      where: { id: productId },
      data: { ratingAvg: (Math.round(avg * 100) / 100).toFixed(2), reviewsCount: agg._count._all },
    });
  }
}
