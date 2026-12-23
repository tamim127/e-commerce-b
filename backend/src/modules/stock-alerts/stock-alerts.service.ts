import { Inject, Injectable, Logger } from "@nestjs/common";
import { AppError, type AuthenticatedUser, type Page } from "../../common/contracts";
import { appConfig, type AppConfig } from "../../config/app.config";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { paisaToTaka } from "../catalog/domain/money";
import { PUBLIC_PRODUCT_WHERE } from "../catalog/domain/product-where";
import { publicProductInclude, toProductDto, type ProductDto } from "../catalog/product.mapper";
import { MailService } from "../mail/mail.service";
import { renderMail, type MailTemplates } from "../mail/templates";
import { PricingService } from "../promotions/pricing.service";
import { checkAlertTarget, isRestock, MAX_PENDING_ALERTS_PER_EMAIL, normalizeAlertEmail } from "./domain/stock-alerts";
import type { AdminStockAlertsQueryDto, SubscribeStockAlertDto } from "./dto/stock-alerts.dto";

type Tx = Prisma.TransactionClient;

/** A change of one stock unit, as InventoryService sees it. */
export interface StockChange {
  productId: string;
  variantId: string | null;
  before: number;
  after: number;
}

export interface MyStockAlertView {
  id: string;
  productId: string;
  variantId: string | null;
  variantLabel: string | null;
  status: "PENDING" | "NOTIFIED";
  createdAt: Date;
  notifiedAt: Date | null;
  /** Null when the product is no longer published. */
  product: ProductDto | null;
}

const NOT_FOUND = () => new AppError(404, "NOT_FOUND", "পণ্যটি পাওয়া যায়নি");

/**
 * Back-in-stock alerts (Features v2 #16). Subscriptions are idempotent per product/variant/email; when a stock unit
 * goes from 0 to > 0 (InventoryService: adjustment, order cancellation/return restock, new variant stock) every
 * matching PENDING alert is claimed (status NOTIFIED) and one Bengali "back-in-stock" email is queued in the outbox,
 * all inside the same transaction as the stock change (no mail for a rolled-back restock, never two mails).
 */
@Injectable()
export class StockAlertsService {
  private readonly logger = new Logger(StockAlertsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly mail: MailService,
    @Inject(appConfig.KEY) private readonly app: AppConfig,
  ) {}

  async subscribe(productId: string, dto: SubscribeStockAlertDto, user: AuthenticatedUser | undefined): Promise<{ status: "PENDING" }> {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, ...PUBLIC_PRODUCT_WHERE },
      select: { id: true, stock: true, variants: { select: { id: true, isActive: true, stock: true } } },
    });
    if (!product) throw NOT_FOUND();
    const rawEmail = user?.email ?? dto.email;
    if (!rawEmail) {
      throw new AppError(400, "VALIDATION_FAILED", "স্টকে এলে জানাতে আপনার ইমেইল ঠিকানা দিন", {
        fieldErrors: { email: "ইমেইল ঠিকানা দিন" },
      });
    }
    const email = normalizeAlertEmail(rawEmail);
    const variantId = dto.variantId ?? null;
    const check = checkAlertTarget(product, variantId);
    if (!check.ok) {
      if (check.code === "VARIANT_NOT_FOUND") {
        throw new AppError(400, "VALIDATION_FAILED", check.message, { fieldErrors: { variantId: check.message } });
      }
      throw new AppError(409, "IN_STOCK", check.message);
    }

    const existing = await this.prisma.stockAlert.findFirst({ where: { productId, variantId, email } });
    if (existing) {
      if (existing.status !== "PENDING" || (user && !existing.userId)) {
        await this.prisma.stockAlert.update({
          where: { id: existing.id },
          data: { status: "PENDING", notifiedAt: null, userId: existing.userId ?? user?.id ?? null },
        });
      }
      return { status: "PENDING" };
    }
    const pending = await this.prisma.stockAlert.count({ where: { email, status: "PENDING" } });
    if (pending >= MAX_PENDING_ALERTS_PER_EMAIL) {
      throw new AppError(429, "RATE_LIMITED", "এই ইমেইলে অনেকগুলো অ্যালার্ট চালু আছে। কিছু অ্যালার্ট বন্ধ করে আবার চেষ্টা করুন।");
    }
    try {
      await this.prisma.stockAlert.create({ data: { productId, variantId, email, userId: user?.id ?? null } });
    } catch (err) {
      // A concurrent identical request created it first: same result.
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
    }
    return { status: "PENDING" };
  }

  private mineWhere(user: AuthenticatedUser): Prisma.StockAlertWhereInput {
    return { OR: [{ userId: user.id }, { email: normalizeAlertEmail(user.email) }] };
  }

  async listMine(user: AuthenticatedUser): Promise<{ items: MyStockAlertView[] }> {
    const rows = await this.prisma.stockAlert.findMany({
      where: this.mineWhere(user),
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 100,
      include: { variant: { select: { label: true } } },
    });
    const ids = [...new Set(rows.map((r) => r.productId))];
    const at = new Date();
    const products = ids.length
      ? await this.prisma.product.findMany({ where: { id: { in: ids }, ...PUBLIC_PRODUCT_WHERE }, include: publicProductInclude })
      : [];
    const rules = await this.pricing.rulesFor(
      products.map((p) => p.id),
      at,
    );
    const byId = new Map(products.map((p) => [p.id, toProductDto(p, rules, at)]));
    return {
      items: rows.map((r) => ({
        id: r.id,
        productId: r.productId,
        variantId: r.variantId,
        variantLabel: r.variant?.label ?? null,
        status: r.status,
        createdAt: r.createdAt,
        notifiedAt: r.notifiedAt,
        product: byId.get(r.productId) ?? null,
      })),
    };
  }

  async removeMine(user: AuthenticatedUser, id: string): Promise<void> {
    const { count } = await this.prisma.stockAlert.deleteMany({ where: { id, ...this.mineWhere(user) } });
    if (count === 0) throw new AppError(404, "NOT_FOUND", "অ্যালার্টটি পাওয়া যায়নি");
  }

  async adminList(q: AdminStockAlertsQueryDto) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const where: Prisma.StockAlertWhereInput = { status: q.status, productId: q.productId };
    const [total, rows] = await Promise.all([
      this.prisma.stockAlert.count({ where }),
      this.prisma.stockAlert.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          product: { select: { id: true, name: true, slug: true, stock: true } },
          variant: { select: { id: true, sku: true, label: true, stock: true } },
        },
      }),
    ]);
    const result: Page<unknown> = {
      items: rows.map((r) => ({
        id: r.id,
        email: r.email,
        userId: r.userId,
        status: r.status,
        createdAt: r.createdAt,
        notifiedAt: r.notifiedAt,
        product: { id: r.product.id, name: r.product.name, slug: r.product.slug },
        variant: r.variant ? { id: r.variant.id, sku: r.variant.sku, label: r.variant.label } : null,
        currentStock: r.variant ? r.variant.stock : r.product.stock,
      })),
      total,
      page,
      pageSize,
    };
    return result;
  }

  /**
   * Called by InventoryService inside the stock-changing transaction. On a 0 -> > 0 change of a published product,
   * claims the matching PENDING alerts and queues one email each. Returns the number of alerts notified.
   */
  async onStockChanged(tx: Tx, change: StockChange): Promise<number> {
    if (!isRestock(change.before, change.after)) return 0;
    const product = await tx.product.findFirst({
      where: { id: change.productId, ...PUBLIC_PRODUCT_WHERE },
      select: { id: true, name: true, slug: true, price: true, compareAtPrice: true },
    });
    if (!product) return 0; // drafts/archived: alerts stay pending until a later restock
    const variant = change.variantId
      ? await tx.productVariant.findFirst({
          where: { id: change.variantId, productId: change.productId, isActive: true },
          select: { id: true, label: true, price: true, compareAtPrice: true },
        })
      : null;
    if (change.variantId && !variant) return 0;

    // Exact variant alerts + product-level alerts. `= NULL` never matches, so a product without variants only
    // claims product-level alerts.
    const claimed = await tx.$queryRaw<{ id: string; email: string }[]>`
      UPDATE stock_alerts SET status = 'NOTIFIED', notified_at = now(), updated_at = now()
      WHERE product_id = ${change.productId}::uuid AND status = 'PENDING'
        AND (variant_id IS NULL OR variant_id = ${change.variantId}::uuid)
      RETURNING id::text AS id, email`;
    if (claimed.length === 0) return 0;

    const price = await this.pricing.effectiveUnitPrice(product, variant, new Date(), tx);
    const data: MailTemplates["back-in-stock"] = {
      productName: product.name,
      variantLabel: variant?.label ?? null,
      price: paisaToTaka(price.unitPrice),
      productUrl: `${this.app.appUrl}/product/${encodeURIComponent(product.slug)}`,
    };
    const rendered = renderMail("back-in-stock", data);
    // Queued in the outbox inside the stock transaction. With MAIL_TRANSPORT=outbox nothing is ever delivered
    // (CAPTURED, like MailService.send); other transports leave the row PENDING for delivery.
    const status = this.mail.transportName === "outbox" ? "CAPTURED" : "PENDING";
    await tx.emailOutbox.createMany({
      data: claimed.map((a) => ({
        to: a.email,
        template: "back-in-stock",
        subject: rendered.subject,
        bodyText: rendered.text,
        bodyHtml: rendered.html,
        data: { ...data, alertId: a.id },
        status,
        transport: this.mail.transportName,
      })),
    });
    this.logger.log({ productId: change.productId, variantId: change.variantId, notified: claimed.length }, "back-in-stock alerts queued");
    return claimed.length;
  }
}
