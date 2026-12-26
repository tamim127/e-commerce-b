import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import { CartService } from "../cart/cart.service";
import type { CartPort, CheckoutCart, Tx } from "./ports";

/**
 * Binds CART_PORT to A04's CartService. Only line identity and quantity are taken from the cart:
 * checkout re-prices every line from the DB inside the order transaction.
 */
@Injectable()
export class CartAdapter implements CartPort {
  constructor(private readonly carts: CartService) {}

  async getCart(req: Request): Promise<CheckoutCart | null> {
    const cart = await this.carts.getForRequest(req);
    if (!cart.cartId) return null;
    return {
      cartId: cart.cartId,
      couponCode: cart.coupon?.code ?? null,
      // Requested quantities (A04 lines carry the purchasable quantity, 0 when unavailable): pricing then reports the real issue.
      lines: cart.lines
        .filter((l) => l.requestedQuantity > 0)
        .map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.requestedQuantity })),
      issues: cart.lines
        .filter((l) => l.issue !== null)
        .map((l) => ({
          productId: l.productId,
          variantId: l.variantId,
          issue: l.issue as string,
          requestedQuantity: l.requestedQuantity,
          availableQuantity: l.quantity,
        })),
    };
  }

  clearCart(cartId: string, tx: Tx): Promise<void> {
    return this.carts.clear(cartId, tx);
  }
}
