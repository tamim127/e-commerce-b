import { Injectable } from "@nestjs/common";
import { InventoryService } from "../inventory/inventory.service";
import { CouponService } from "../promotions/coupon.service";
import { PricingService } from "../promotions/pricing.service";
import { lineKey, type CommercePort, type CouponQuote, type StockLine, type Tx, type UnitPrice } from "./ports";

/** Binds CommercePort to A04's PricingService, CouponService and InventoryService. */
@Injectable()
export class CommerceAdapter implements CommercePort {
  constructor(
    private readonly pricing: PricingService,
    private readonly coupons: CouponService,
    private readonly inventory: InventoryService,
  ) {}

  async unitPrices(refs: Array<{ productId: string; variantId: string | null }>, at: Date, tx: Tx): Promise<Map<string, UnitPrice>> {
    const out = new Map<string, UnitPrice>();
    if (refs.length === 0) return out;
    const products = await tx.product.findMany({
      where: { id: { in: [...new Set(refs.map((r) => r.productId))] } },
      include: { variants: true },
    });
    const rules = await this.pricing.rulesFor(
      products.map((p) => p.id),
      at,
      tx,
    );
    for (const r of refs) {
      const p = products.find((x) => x.id === r.productId);
      if (!p) continue;
      const v = r.variantId ? p.variants.find((x) => x.id === r.variantId) : null;
      if (r.variantId && !v) continue;
      const price = this.pricing.price(rules, p, v ?? null, at);
      out.set(lineKey(r.productId, r.variantId), {
        unitPricePaisa: price.unitPrice,
        compareAtPricePaisa: price.compareAtPrice,
        campaignId: price.campaignId,
      });
    }
    return out;
  }

  async evaluateCoupon(input: {
    code: string;
    lines: Array<StockLine & { unitPricePaisa: number }>;
    userId: string | null;
    tx: Tx;
    at: Date;
  }): Promise<CouponQuote> {
    const ev = await this.coupons.evaluate(
      input.lines.map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity, unitPricePaisa: l.unitPricePaisa })),
      input.code,
      input.userId,
      input.tx,
      input.at,
    );
    if (ev.ok)
      return { ok: true, couponId: ev.coupon.id, code: ev.coupon.code, discountPaisa: ev.discountPaisa, freeShipping: ev.freeShipping };
    return {
      ok: false,
      code: ev.coupon?.code ?? input.code.trim().toUpperCase(),
      discountPaisa: 0,
      freeShipping: false,
      message: ev.message,
      reason: ev.reason,
    };
  }

  redeemCoupon(tx: Tx, input: { couponId: string; orderId: string; userId: string | null; amountPaisa: number }): Promise<void> {
    return this.coupons.redeem(tx, input);
  }

  releaseCoupon(tx: Tx, orderId: string): Promise<void> {
    return this.coupons.releaseForOrder(tx, orderId);
  }

  decrementForOrder(tx: Tx, lines: StockLine[], ref: { id: string; actorId?: string | null }): Promise<void> {
    return this.inventory.decrementForOrder(tx, lines, { type: "order", id: ref.id, actorId: ref.actorId ?? null });
  }

  restockForOrder(
    tx: Tx,
    lines: StockLine[],
    ref: { id: string; actorId?: string | null; reason: "ORDER_CANCELLED" | "RETURN" },
  ): Promise<void> {
    return this.inventory.restockForOrder(tx, lines, { type: "order", id: ref.id, actorId: ref.actorId ?? null, reason: ref.reason });
  }
}
