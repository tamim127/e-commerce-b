import type { CartTotals } from "@/lib/cart";
import type { Coupon } from "@/types";
import type { ServerCart } from "./mappers";

/**
 * Cart-page totals from the server cart. Delivery depends on the address and method, so it is quoted at
 * checkout (`POST /checkout/quote`) and not guessed here; the total is subtotal minus discount.
 */
export function serverCartTotals(cart: ServerCart): CartTotals {
  const appliedCoupon: Coupon | undefined = cart.couponCode
    ? {
        code: cart.couponCode,
        type: cart.couponFreeShipping ? "delivery" : "fixed",
        value: cart.discount,
        minSubtotal: 0,
        description: cart.couponDescription ?? "",
        expiresAt: "",
        isActive: true,
      }
    : undefined;
  return {
    itemCount: cart.lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotal: cart.subtotal,
    discount: cart.discount,
    delivery: 0,
    total: Math.max(0, cart.subtotal - cart.discount),
    freeDeliveryRemaining: 0,
    ...(appliedCoupon ? { appliedCoupon } : {}),
    ...(cart.couponError ? { couponError: cart.couponError } : {}),
  };
}
