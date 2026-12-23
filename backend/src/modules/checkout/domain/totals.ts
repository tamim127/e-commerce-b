/**
 * Order totals in integer paisa (1 Taka = 100 paisa). No floating-point money anywhere:
 * DB Decimal(12,2) values are converted with `toPaisa`, JSON responses with `paisaToTaka`.
 */

/** Converts a Prisma Decimal / numeric string / number in Taka to integer paisa without float drift. */
export function toPaisa(value: { toString(): string } | number | string): number {
  const raw = typeof value === "number" ? value.toFixed(2) : value.toString();
  const s = raw.trim();
  const match = /^(-)?(\d+)(?:\.(\d{1,}))?$/.exec(s);
  if (!match) throw new RangeError(`not a money amount: ${s}`);
  const [, neg, whole, frac = ""] = match;
  if (frac.length > 2 && /[1-9]/.test(frac.slice(2))) throw new RangeError(`more than 2 decimals: ${s}`);
  const paisa = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  if (!Number.isSafeInteger(paisa)) throw new RangeError(`amount too large: ${s}`);
  return neg ? -paisa : paisa;
}

/** Integer paisa -> Taka number with at most 2 decimals (API JSON). */
export function paisaToTaka(paisa: number): number {
  assertPaisa(paisa);
  return Math.round(paisa) / 100;
}

/** Integer paisa -> "123.45" string for Prisma Decimal columns. */
export function paisaToDecimalString(paisa: number): string {
  assertPaisa(paisa);
  const neg = paisa < 0;
  const abs = Math.abs(paisa);
  return `${neg ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function assertPaisa(paisa: number): void {
  if (!Number.isSafeInteger(paisa)) throw new RangeError(`paisa must be a safe integer, got ${paisa}`);
}

/** Basis-point percentage of an amount, rounded half away from zero (to the nearest paisa). */
export function percentOf(amountPaisa: number, basisPoints: number): number {
  assertPaisa(amountPaisa);
  if (!Number.isInteger(basisPoints) || basisPoints < 0) throw new RangeError("basis points must be a non-negative integer");
  return Math.round((amountPaisa * basisPoints) / 10_000);
}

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
