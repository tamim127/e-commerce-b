/**
 * Order totals in integer paisa (1 Taka = 100 paisa). No floating-point money anywhere:
 * DB Decimal(12,2) values are converted with `toPaisa`, JSON responses with `paisaToTaka`.
 */

import {
  assertSafePaisa as assertPaisa,
  legacyToPaisa,
  percentOfBps,
  safePaisaToDecimalString,
  safePaisaToTaka,
} from "../../../common/money";

// The money helpers live in ONE place (common/money.ts); these are the names the order/checkout/payments code uses.
export { assertSafePaisa as assertPaisa } from "../../../common/money";
export const toPaisa = (value: { toString(): string } | number | string): number => legacyToPaisa(value, "order");
/** Integer paisa -> Taka number with at most 2 decimals (API JSON). */
export const paisaToTaka = safePaisaToTaka;
/** Integer paisa -> "123.45" string for Prisma Decimal columns. */
export const paisaToDecimalString = safePaisaToDecimalString;
/** Basis-point percentage of an amount (Math.round). */
export const percentOf = percentOfBps;

export interface TotalsLine {
  unitPricePaisa: number;
  quantity: number;
}

export interface TotalsInput {
  lines: TotalsLine[];
  /** Coupon discount already evaluated by CouponService (capped at the subtotal here). */
  discountPaisa: number;
  /** Shipping fee after shipping rules and any free-shipping coupon. */
  shippingPaisa: number;
  /** Tax rate in basis points (e.g. 750 = 7.5 %). Default configuration: 0 (UNCONFIRMED). */
  taxRateBps: number;
  /** true: prices already include tax (tax is reported, total unchanged). false: tax is added. */
  taxInclusive: boolean;
}

export interface Totals {
  subtotalPaisa: number;
  discountPaisa: number;
  shippingPaisa: number;
  taxPaisa: number;
  totalPaisa: number;
}

export function lineTotalPaisa(line: TotalsLine): number {
  assertPaisa(line.unitPricePaisa);
  if (!Number.isInteger(line.quantity) || line.quantity <= 0) throw new RangeError("quantity must be a positive integer");
  if (line.unitPricePaisa < 0) throw new RangeError("unit price must not be negative");
  return line.unitPricePaisa * line.quantity;
}

/**
 * subtotal = sum(unit * qty); discount capped to [0, subtotal]; tax on (subtotal - discount);
 * total = subtotal - discount + shipping (+ tax when exclusive).
 * Whether shipping is taxable is an open business decision; it is not taxed here (documented).
 */
export function computeTotals(input: TotalsInput): Totals {
  const subtotalPaisa = input.lines.reduce((sum, l) => sum + lineTotalPaisa(l), 0);
  assertPaisa(input.discountPaisa);
  assertPaisa(input.shippingPaisa);
  if (input.shippingPaisa < 0) throw new RangeError("shipping must not be negative");
  const discountPaisa = Math.min(Math.max(input.discountPaisa, 0), subtotalPaisa);
  const taxBase = subtotalPaisa - discountPaisa;
  let taxPaisa: number;
  if (input.taxRateBps === 0) taxPaisa = 0;
  else if (input.taxInclusive) taxPaisa = Math.round((taxBase * input.taxRateBps) / (10_000 + input.taxRateBps));
  else taxPaisa = percentOf(taxBase, input.taxRateBps);
  const totalPaisa = taxBase + input.shippingPaisa + (input.taxInclusive ? 0 : taxPaisa);
  return { subtotalPaisa, discountPaisa, shippingPaisa: input.shippingPaisa, taxPaisa, totalPaisa };
}
