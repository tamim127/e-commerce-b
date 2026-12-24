import { Inject, Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { createHash, randomBytes } from "node:crypto";
import type { CookieOptions, Request, Response } from "express";
import { ipRateKey } from "../../common/client-ip";
import { AppError, type AuthenticatedUser } from "../../common/contracts";
import { consumeLimit, RateLimitService } from "../../common/rate-limit.service";
import { appConfig, type AppConfig } from "../../config/app.config";
import type { AuthRateLimiter } from "../auth/rate-limiter";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuthEventsService } from "../auth/auth-events.service";
import { commerceConfig, type CommerceConfig } from "../catalog/commerce.config";
import { paisaToTaka } from "../catalog/domain/money";
import { priceProduct, publicProductInclude, toProductDto, type ProductDto, type ProductVariantDto } from "../catalog/product.mapper";
import { CouponService, toCouponRecord, toPublicCoupon } from "../promotions/coupon.service";
import { evaluateCouponRules, normalizeCouponCode, type CouponEvaluation } from "../promotions/domain/coupon-rules";
import { PricingService } from "../promotions/pricing.service";
import { computeCartTotals, MAX_LINE_QUANTITY, mergeLineQuantities, resolveLine, type LineIssue } from "./domain/cart-totals";
import type { AddCartItemDto, UpdateCartItemDto } from "./dto/cart.dto";

export const CART_COOKIE = "kb_cart";
type Db = PrismaService | Prisma.TransactionClient;
type RequestWithUser = Request & { user?: AuthenticatedUser; cookies?: Record<string, unknown> };

const cartProductInclude = {
  ...publicProductInclude,
  category: { select: { id: true, slug: true, name: true, parentId: true, isActive: true } },
} satisfies Prisma.ProductInclude;

/** Line as checkout (A05) needs it: integer paisa, purchasable quantity, snapshot fields. */
export interface ResolvedCartLine {
  id: string;
  productId: string;
  variantId: string | null;
  /** Purchasable quantity right now (0 when unavailable). */
  quantity: number;
  requestedQuantity: number;
  unitPricePaisa: number;
  listPricePaisa: number;
  compareAtPricePaisa: number | null;
  lineTotalPaisa: number;
  available: boolean;
  issue: LineIssue | null;
  /** Campaign giving the sale price (pass to InventoryService.decrementForOrder). */
  campaignId: string | null;
  productName: string;
  productSlug: string;
  sku: string | null;
  variantLabel: string | null;
  options: Record<string, string> | null;
  imageUrl: string | null;
}

export interface ResolvedCart {
  cartId: string | null;
  userId: string | null;
  lines: ResolvedCartLine[];
  itemCount: number;
  subtotalPaisa: number;
  discountPaisa: number;
  freeShipping: boolean;
  coupon: { id: string; code: string; type: string } | null;
  couponEvaluation: CouponEvaluation | null;
  /** True when any line is unavailable or reduced: checkout should ask the shopper to review the cart. */
  hasIssues: boolean;
}

interface ViewLine {
  id: string;
  productId: string;
  variantId: string | null;
  product: ProductDto;
  variant: ProductVariantDto | null;
  quantity: number;
  availableQuantity: number;
  stock: number;
  maxQuantity: number;
  unitPrice: number;
  compareAtPrice?: number;
  listPrice: number;
  lineTotal: number;
  available: boolean;
  issue: LineIssue | null;
}

export function hashCartToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

const ISSUE_MESSAGES: Record<LineIssue, string> = {
  UNAVAILABLE: "পণ্যটি এখন পাওয়া যাচ্ছে না",
  VARIANT_REQUIRED: "একটি ভ্যারিয়েন্ট নির্বাচন করুন",
  OUT_OF_STOCK: "স্টক শেষ",
  QUANTITY_REDUCED: "স্টক কম থাকায় পরিমাণ কমানো হয়েছে",
};

@Injectable()
export class CartService implements OnModuleInit {
  private readonly logger = new Logger(CartService.name);
  /** New cookie-less guest carts per IP (/64 for IPv6): every first add-to-cart without a cookie inserts a row. */
  private readonly cartCreateLimiter: AuthRateLimiter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly coupons: CouponService,
    private readonly moduleRef: ModuleRef,
    @Inject(commerceConfig.KEY) private readonly cfg: CommerceConfig,
    @Inject(appConfig.KEY) app: AppConfig,
    rateLimits: RateLimitService,
  ) {
    this.cartCreateLimiter = rateLimits.create("cart-create", app.throttle.cartCreate.limit, app.throttle.cartCreate.ttlMs);
  }

  /** Merge the guest cart on every sign-in (A03 AuthEventsService.onLogin). */
  onModuleInit(): void {
    let events: AuthEventsService | undefined;
    try {
      // Resolved globally so the cart module does not depend on how the auth module is wired.
      events = this.moduleRef.get(AuthEventsService, { strict: false });
    } catch {
      events = undefined;
    }
    if (!events) {
      this.logger.warn("AuthEventsService not available: guest carts are merged only via POST /cart/merge");
      return;
    }
    events.onLogin(async ({ userId, req, res }) => {
      await this.mergeFromRequest(userId, req, res);
    });
  }

  // ───────────── cookie / lookup ─────────────

  private cookieOptions(): CookieOptions {
    return { httpOnly: true, sameSite: "lax", secure: this.cfg.cookieSecure, path: "/" };
  }

  private readToken(req: RequestWithUser): string | null {
    const raw = req.cookies?.[CART_COOKIE];
    return typeof raw === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(raw) ? raw : null;
  }

  private expiry(): Date {
    return new Date(Date.now() + this.cfg.cartTtlDays * 24 * 60 * 60 * 1000);
  }

  private async findCartId(req: RequestWithUser, db: Db = this.prisma): Promise<string | null> {
    if (req.user) {
      const cart = await db.cart.findFirst({ where: { userId: req.user.id, status: "ACTIVE" }, select: { id: true } });
      return cart?.id ?? null;
    }
    const token = this.readToken(req);
    if (!token) return null;
    const cart = await db.cart.findFirst({
      where: {
        guestTokenHash: hashCartToken(token),
        status: "ACTIVE",
        userId: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { id: true },
    });
    return cart?.id ?? null;
  }

  private async ensureCartId(req: RequestWithUser, res: Response): Promise<string> {
    const existing = await this.findCartId(req);
    if (existing) {
      if (!req.user) {
        await this.prisma.cart.update({ where: { id: existing }, data: { expiresAt: this.expiry() } });
        res.cookie(CART_COOKIE, this.readToken(req)!, { ...this.cookieOptions(), maxAge: this.cfg.cartTtlDays * 86_400_000 });
      }
      return existing;
    }
    if (req.user) {
      try {
        return (await this.prisma.cart.create({ data: { userId: req.user.id, status: "ACTIVE" }, select: { id: true } })).id;
      } catch (err) {
        // A concurrent request created it first (one ACTIVE cart per user).
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
          const again = await this.findCartId(req);
          if (again) return again;
        }
        throw err;
      }
    }
    // Cap guest cart rows per IP before inserting (bots add to cart without ever sending the cookie back).
    await consumeLimit(this.cartCreateLimiter, ipRateKey(req.ip), res);
    const token = randomBytes(32).toString("base64url");
    const cart = await this.prisma.cart.create({
      data: { guestTokenHash: hashCartToken(token), status: "ACTIVE", expiresAt: this.expiry() },
      select: { id: true },
    });
    res.cookie(CART_COOKIE, token, { ...this.cookieOptions(), maxAge: this.cfg.cartTtlDays * 86_400_000 });
    (req.cookies ??= {})[CART_COOKIE] = token;
    return cart.id;
  }

  // ───────────── resolution ─────────────

  /** Server-side pricing and availability of a cart (never trusts client prices). */
  async resolve(
    cartId: string | null,
    userId: string | null,
    db: Db = this.prisma,
    at: Date = new Date(),
  ): Promise<{ resolved: ResolvedCart; view: ViewLine[] }> {
    const empty: ResolvedCart = {
      cartId,
      userId,
      lines: [],
      itemCount: 0,
      subtotalPaisa: 0,
      discountPaisa: 0,
      freeShipping: false,
      coupon: null,
      couponEvaluation: null,
      hasIssues: false,
    };
    if (!cartId) return { resolved: empty, view: [] };
    const cart = await db.cart.findUnique({
      where: { id: cartId },
      include: { items: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] }, coupon: true },
    });
    if (!cart) return { resolved: { ...empty, cartId: null }, view: [] };

    const products = await db.product.findMany({ where: { id: { in: cart.items.map((i) => i.productId) } }, include: cartProductInclude });
    const byId = new Map(products.map((p) => [p.id, p]));
    const rules = await this.pricing.rulesFor(
      products.map((p) => p.id),
      at,
      db,
    );

    const lines: ResolvedCartLine[] = [];
    const view: ViewLine[] = [];
    for (const item of cart.items) {
      const p = byId.get(item.productId);
      if (!p) continue; // product rows are never hard-deleted; cascade removes the line otherwise
      const variant = item.variantId ? (p.variants.find((v) => v.id === item.variantId) ?? null) : null;
      const price = priceProduct(p, variant, rules, at);
      const r = resolveLine({
        id: item.id,
        quantity: item.quantity,
        variantId: item.variantId,
        unitPricePaisa: price.unitPrice,
        product: {
          isPublished: p.status === "ACTIVE" && p.category.isActive,
          isVisible: true,
          deleted: p.deletedAt !== null,
          hasVariants: p.variants.length > 0,
          stock: p.stock,
        },
        variant: variant ? { isActive: variant.isActive, stock: variant.stock } : null,
      });
      const productDto = toProductDto(p, rules, at);
      const variantDto = variant ? (productDto.variants.find((v) => v.id === variant.id) ?? null) : null;
      lines.push({
        id: item.id,
        productId: p.id,
        variantId: item.variantId,
        quantity: r.purchasableQuantity,
        requestedQuantity: item.quantity,
        unitPricePaisa: price.unitPrice,
        listPricePaisa: price.listPrice,
        compareAtPricePaisa: price.compareAtPrice,
        lineTotalPaisa: r.lineTotalPaisa,
        available: r.available,
        issue: r.issue,
        campaignId: price.campaignId,
        productName: p.name,
        productSlug: p.slug,
        sku: variant?.sku ?? p.sku,
        variantLabel: variant?.label ?? null,
        options: variantDto?.options ?? null,
        imageUrl: variant?.imageUrl ?? p.images[0]?.url ?? null,
      });
      view.push({
        id: item.id,
        productId: p.id,
        variantId: item.variantId,
        product: productDto,
        variant: variantDto,
        quantity: item.quantity,
        availableQuantity: r.purchasableQuantity,
        stock: r.stock,
        maxQuantity: Math.min(MAX_LINE_QUANTITY, r.stock),
        unitPrice: paisaToTaka(price.unitPrice),
        compareAtPrice:
          price.compareAtPrice !== null && price.compareAtPrice > price.unitPrice ? paisaToTaka(price.compareAtPrice) : undefined,
        listPrice: paisaToTaka(price.listPrice),
        lineTotal: paisaToTaka(r.lineTotalPaisa),
        available: r.available,
        issue: r.issue,
      });
    }

    const preliminary = computeCartTotals(
      lines.map((l) => ({
        id: l.id,
        requestedQuantity: l.requestedQuantity,
        purchasableQuantity: l.quantity,
        stock: 0,
        unitPricePaisa: l.unitPricePaisa,
        lineTotalPaisa: l.lineTotalPaisa,
        available: l.available,
        issue: l.issue,
      })),
      0,
    );
    let evaluation: CouponEvaluation | null = null;
    if (cart.coupon) {
      const userRedemptions =
        userId && cart.coupon.perUserLimit !== null ? await db.couponRedemption.count({ where: { couponId: cart.coupon.id, userId } }) : 0;
      const priorOrders = cart.coupon.firstOrderOnly && userId ? await this.coupons.priorOrdersForUser(userId, db) : 0;
      evaluation = evaluateCouponRules(toCouponRecord(cart.coupon), {
        subtotalPaisa: preliminary.subtotalPaisa,
        now: at,
        userId,
        userRedemptions,
        priorOrders,
      });
    }
    const discount = evaluation?.ok ? evaluation.discountPaisa : 0;
    const totals = computeCartTotals(
      lines.map((l) => ({
        id: l.id,
        requestedQuantity: l.requestedQuantity,
        purchasableQuantity: l.quantity,
        stock: 0,
        unitPricePaisa: l.unitPricePaisa,
        lineTotalPaisa: l.lineTotalPaisa,
        available: l.available,
        issue: l.issue,
      })),
      discount,
    );
    return {
      resolved: {
        cartId: cart.id,
        userId,
        lines,
        itemCount: totals.itemCount,
        subtotalPaisa: totals.subtotalPaisa,
        discountPaisa: totals.discountPaisa,
        freeShipping: evaluation?.ok ? evaluation.freeShipping : false,
        coupon: cart.coupon ? { id: cart.coupon.id, code: cart.coupon.code, type: cart.coupon.type } : null,
        couponEvaluation: evaluation,
        hasIssues: lines.some((l) => l.issue !== null),
      },
      view,
    };
  }

  /** Contract for checkout (A05): the current request's cart, priced on the server. */
  async getForRequest(req: Request, db: Db = this.prisma): Promise<ResolvedCart> {
    const r = req as RequestWithUser;
    const cartId = await this.findCartId(r, db);
    return (await this.resolve(cartId, r.user?.id ?? null, db)).resolved;
  }

  /** Contract for checkout (A05): empty a cart after the order is placed (inside the order transaction when `tx` is given). */
  async clear(cartId: string, tx?: Prisma.TransactionClient): Promise<void> {
    const db = tx ?? this.prisma;
    await db.cartItem.deleteMany({ where: { cartId } });
    await db.cart.update({ where: { id: cartId }, data: { couponId: null } });
  }

  private async view(req: RequestWithUser) {
    const cartId = await this.findCartId(req);
    const { resolved, view } = await this.resolve(cartId, req.user?.id ?? null);
    const ev = resolved.couponEvaluation;
    return {
      id: resolved.cartId,
      lines: view.map((l) => ({ ...l, issueMessage: l.issue ? ISSUE_MESSAGES[l.issue] : null })),
      itemCount: resolved.itemCount,
      subtotal: paisaToTaka(resolved.subtotalPaisa),
      discount: paisaToTaka(resolved.discountPaisa),
      total: paisaToTaka(resolved.subtotalPaisa - resolved.discountPaisa),
      freeShipping: resolved.freeShipping,
      coupon: ev?.ok
        ? toPublicCoupon(ev.coupon, ev.discountPaisa, ev.freeShipping)
        : resolved.coupon
          ? { code: resolved.coupon.code, type: resolved.coupon.type, discount: 0, freeShipping: false, description: null }
          : null,
      couponError: ev && !ev.ok ? ev.message : null,
      hasIssues: resolved.hasIssues,
      maxLineQuantity: MAX_LINE_QUANTITY,
    };
  }

  get(req: Request) {
    return this.view(req as RequestWithUser);
  }

  // ───────────── mutations ─────────────

  async addItem(req: Request, res: Response, dto: AddCartItemDto) {
    const r = req as RequestWithUser;
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId, status: "ACTIVE", deletedAt: null, category: { isActive: true } },
      select: { id: true, stock: true, variants: { where: { isActive: true }, select: { id: true, stock: true } } },
    });
    if (!product) throw new AppError(404, "NOT_FOUND", "পণ্যটি পাওয়া যায়নি");
    if (product.variants.length > 0 && !dto.variantId) {
      throw new AppError(400, "VALIDATION_FAILED", "একটি ভ্যারিয়েন্ট নির্বাচন করুন", {
        fieldErrors: { variantId: "একটি ভ্যারিয়েন্ট নির্বাচন করুন" },
      });
    }
    const variant = dto.variantId ? product.variants.find((v) => v.id === dto.variantId) : undefined;
    if (dto.variantId && !variant) throw new AppError(404, "NOT_FOUND", "ভ্যারিয়েন্টটি পাওয়া যায়নি");
    const stock = variant ? variant.stock : product.stock;
    if (stock <= 0) {
      throw new AppError(409, "OUT_OF_STOCK", "দুঃখিত, পণ্যটির স্টক শেষ", {
        details: { lines: [{ productId: product.id, variantId: dto.variantId ?? null, requested: dto.quantity, available: 0 }] },
      });
    }

    const cartId = await this.ensureCartId(r, res);
    const variantId = dto.variantId ?? null;
    const upsert = async () => {
      const line = await this.prisma.cartItem.findFirst({ where: { cartId, productId: product.id, variantId } });
      const quantity = Math.min((line?.quantity ?? 0) + dto.quantity, stock, MAX_LINE_QUANTITY);
      if (line) await this.prisma.cartItem.update({ where: { id: line.id }, data: { quantity } });
      else await this.prisma.cartItem.create({ data: { cartId, productId: product.id, variantId, quantity } });
    };
    try {
      await upsert();
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") await upsert();
      else throw err;
    }
    return this.view(r);
  }

  private async ownLine(req: RequestWithUser, itemId: string) {
    const cartId = await this.findCartId(req);
    const line = cartId ? await this.prisma.cartItem.findFirst({ where: { id: itemId, cartId } }) : null;
    if (!line) throw new AppError(404, "NOT_FOUND", "কার্টে এই পণ্যটি নেই");
    return line;
  }

  async updateItem(req: Request, itemId: string, dto: UpdateCartItemDto) {
    const r = req as RequestWithUser;
    const line = await this.ownLine(r, itemId);
    const stockRow = line.variantId
      ? await this.prisma.productVariant.findUnique({ where: { id: line.variantId }, select: { stock: true } })
      : await this.prisma.product.findUnique({ where: { id: line.productId }, select: { stock: true } });
    const stock = stockRow?.stock ?? 0;
    if (stock <= 0) {
      throw new AppError(409, "OUT_OF_STOCK", "দুঃখিত, পণ্যটির স্টক শেষ", {
        details: { lines: [{ productId: line.productId, variantId: line.variantId, requested: dto.quantity, available: 0 }] },
      });
    }
    await this.prisma.cartItem.update({ where: { id: line.id }, data: { quantity: Math.min(dto.quantity, stock, MAX_LINE_QUANTITY) } });
    return this.view(r);
  }

  async removeItem(req: Request, itemId: string) {
    const r = req as RequestWithUser;
    const line = await this.ownLine(r, itemId);
    await this.prisma.cartItem.delete({ where: { id: line.id } });
    return this.view(r);
  }

  async clearForRequest(req: Request) {
    const r = req as RequestWithUser;
    const cartId = await this.findCartId(r);
    if (cartId) await this.clear(cartId);
    return this.view(r);
  }

  async applyCoupon(req: Request, rawCode: string) {
    const r = req as RequestWithUser;
    const cartId = await this.findCartId(r);
    const code = normalizeCouponCode(rawCode);
    const coupon = await this.prisma.coupon.findUnique({ where: { code } });
    const { resolved } = await this.resolve(cartId, r.user?.id ?? null);
    const userRedemptions =
      coupon && r.user && coupon.perUserLimit !== null
        ? await this.prisma.couponRedemption.count({ where: { couponId: coupon.id, userId: r.user.id } })
        : 0;
    const priorOrders = coupon?.firstOrderOnly && r.user ? await this.coupons.priorOrdersForUser(r.user.id) : 0;
    const ev = evaluateCouponRules(coupon ? toCouponRecord(coupon) : null, {
      subtotalPaisa: resolved.subtotalPaisa,
      now: new Date(),
      userId: r.user?.id ?? null,
      userRedemptions,
      priorOrders,
    });
    if (!ev.ok || !cartId) {
      const message = ev.ok ? "কুপন ব্যবহার করতে কার্টে পণ্য যোগ করুন" : ev.message;
      throw new AppError(422, "COUPON_INVALID", message, {
        fieldErrors: { code: message },
        details: { reason: ev.ok ? "EMPTY_CART" : ev.reason },
      });
    }
    await this.prisma.cart.update({ where: { id: cartId }, data: { couponId: ev.coupon.id } });
    return this.view(r);
  }

  async removeCoupon(req: Request) {
    const r = req as RequestWithUser;
    const cartId = await this.findCartId(r);
    if (cartId) await this.prisma.cart.update({ where: { id: cartId }, data: { couponId: null } });
    return this.view(r);
  }

  // ───────────── merge ─────────────

  /** Moves the guest cart identified by the request's kb_cart cookie into the user's cart and clears the cookie. */
  async mergeFromRequest(userId: string, req: Request, res: Response): Promise<boolean> {
    const token = this.readToken(req as RequestWithUser);
    if (!token) return false;
    const merged = await this.mergeGuestCart(userId, token);
    res.clearCookie(CART_COOKIE, this.cookieOptions());
    return merged;
  }

  async mergeGuestCart(userId: string, token: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const guest = await tx.cart.findFirst({
        where: { guestTokenHash: hashCartToken(token), status: "ACTIVE", userId: null },
        include: { items: true },
      });
      if (!guest) return false;
      const userCart = await tx.cart.findFirst({ where: { userId, status: "ACTIVE" }, include: { items: true } });
      if (!userCart) {
        await tx.cart.update({ where: { id: guest.id }, data: { userId, guestTokenHash: null, expiresAt: null } });
        return true;
      }
      const lines = mergeLineQuantities(userCart.items, guest.items);
      for (const line of lines) {
        const existing = userCart.items.find((i) => i.productId === line.productId && i.variantId === line.variantId);
        if (existing) {
          if (existing.quantity !== line.quantity)
            await tx.cartItem.update({ where: { id: existing.id }, data: { quantity: line.quantity } });
        } else {
          await tx.cartItem.create({
            data: { cartId: userCart.id, productId: line.productId, variantId: line.variantId, quantity: line.quantity },
          });
        }
      }
      await tx.cartItem.deleteMany({ where: { cartId: guest.id } });
      // carts_owner_chk needs an owner: the absorbed cart is attributed to the user (MERGED carts are not ACTIVE,
      // so the one-active-cart-per-user index does not apply) and its guest token stops working.
      await tx.cart.update({ where: { id: guest.id }, data: { status: "MERGED", guestTokenHash: null, userId } });
      if (!userCart.couponId && guest.couponId) await tx.cart.update({ where: { id: userCart.id }, data: { couponId: guest.couponId } });
      return true;
    });
  }

  async mergeForRequest(req: Request, res: Response) {
    const r = req as RequestWithUser;
    if (!r.user) throw new AppError(401, "UNAUTHENTICATED", "অনুগ্রহ করে লগইন করুন।");
    await this.mergeFromRequest(r.user.id, req, res);
    return this.view(r);
  }
}
