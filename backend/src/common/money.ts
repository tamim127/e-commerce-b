/**
 * Money helpers (decision D5): the DB stores Taka as Decimal(12,2), code works in integer paisa
 * (1 Taka = 100 paisa), the API returns Taka as a JSON number with at most 2 decimals.
 *
 * Paisa values are plain JS integers. Decimal(12,2) max is 9,999,999,999.99 Taka = ~1e12 paisa, far inside
 * Number.MAX_SAFE_INTEGER (~9e15). Intermediate products (percentages) use BigInt so they cannot overflow.
 *
 * Rounding rule (documented contract): percentages round HALF-UP on the absolute value, i.e. half away from
 * zero ("৳0.005 -> ৳0.01", "-৳0.005 -> -৳0.01"). This matches how a cashier rounds and is symmetric for refunds.
 */
export type Paisa = number;

/** Anything with a decimal string form: Prisma.Decimal, decimal.js, or our own strings. */
export interface DecimalLike {
  toString(): string;
  toFixed?(dp?: number): string;
}

const DECIMAL_STRING = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoneyError";
  }
}

function assertPaisa(value: number, label = "amount"): Paisa {
  if (!Number.isSafeInteger(value)) throw new MoneyError(`${label} must be a safe integer number of paisa, got ${value}`);
  return value;
}

/**
 * Converts Taka to paisa.
 * - string / Decimal: must have at most 2 decimals ("199", "199.5", "199.50"); more decimals throw.
 * - number: must be a finite Taka amount with at most 2 decimals (floating noise like 19.990000000000002 is tolerated).
 */
export function toPaisa(value: DecimalLike | string | number): Paisa {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new MoneyError(`not a finite amount: ${value}`);
    const scaled = value * 100;
    const rounded = Math.round(scaled);
    if (Math.abs(scaled - rounded) > 1e-6) throw new MoneyError(`more than 2 decimals: ${value}`);
    return assertPaisa(rounded === 0 ? 0 : rounded);
  }
  const text = (typeof value === "string" ? value : value.toString()).trim();
  const m = DECIMAL_STRING.exec(text);
  if (!m) throw new MoneyError(`not a 2-decimal amount: "${text}"`);
  const [, sign, whole, frac = ""] = m;
  const paisa = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return assertPaisa(sign && paisa !== 0 ? -paisa : paisa);
}

/** Paisa -> Taka JSON number (e.g. 19950 -> 199.5). */
export function toTaka(paisa: Paisa): number {
  assertPaisa(paisa);
  return paisa / 100;
}

/** Paisa -> exact decimal string for Prisma Decimal writes (e.g. 19950 -> "199.50"). */
export function toDecimalString(paisa: Paisa): string {
  assertPaisa(paisa);
  const sign = paisa < 0 ? "-" : "";
  const abs = Math.abs(paisa);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function addPaisa(...values: Paisa[]): Paisa {
  return assertPaisa(
    values.reduce((sum, v) => sum + assertPaisa(v), 0),
    "sum",
  );
}

export function subtractPaisa(a: Paisa, b: Paisa): Paisa {
  return assertPaisa(assertPaisa(a) - assertPaisa(b), "difference");
}

/** Unit price x quantity. Quantity must be a non-negative integer. */
export function multiplyPaisa(unit: Paisa, quantity: number): Paisa {
  if (!Number.isSafeInteger(quantity) || quantity < 0) throw new MoneyError(`quantity must be a non-negative integer, got ${quantity}`);
  return assertPaisa(assertPaisa(unit) * quantity, "line total");
}

/** Integer division of BigInts rounding half away from zero. */
function divRoundHalfUp(n: bigint, d: bigint): bigint {
  const neg = n < 0n !== d < 0n;
  const an = n < 0n ? -n : n;
  const ad = d < 0n ? -d : d;
  const q = (an * 2n + ad) / (ad * 2n);
  return neg ? -q : q;
}

/**
 * `percent`% of `amount`, rounded half-up to whole paisa. `percent` may have up to 4 decimals (12.5, 7.25).
 * Example: percentOf(1999, 10) = 200 (199.9 -> 200), percentOf(5, 10) = 1 (0.5 -> 1).
 */
export function percentOf(amount: Paisa, percent: number | string | DecimalLike): Paisa {
  assertPaisa(amount);
  const text = typeof percent === "number" ? String(percent) : typeof percent === "string" ? percent : percent.toString();
  const m = /^(-)?(\d+)(?:\.(\d{1,4}))?$/.exec(text.trim());
  if (!m) throw new MoneyError(`percent must have at most 4 decimals, got "${text}"`);
  const [, sign, whole, frac = ""] = m;
  let basis = BigInt(whole) * 10000n + BigInt(frac.padEnd(4, "0")); // percent x 10_000
  if (sign) basis = -basis;
  return assertPaisa(Number(divRoundHalfUp(BigInt(amount) * basis, 1_000_000n)), "percentage");
}

export function minPaisa(...values: Paisa[]): Paisa {
  return Math.min(...values.map((v) => assertPaisa(v)));
}

export function maxPaisa(...values: Paisa[]): Paisa {
  return Math.max(...values.map((v) => assertPaisa(v)));
}

/** Clamps to [0, upper]: e.g. a discount can never exceed the subtotal or go negative. */
export function clampPaisa(value: Paisa, upper: Paisa): Paisa {
  return Math.max(0, Math.min(assertPaisa(value), assertPaisa(upper)));
}

/**
 * Splits `total` across `weights` proportionally (largest-remainder method), so the parts always sum to
 * exactly `total`. Use it to spread an order-level discount over lines or to split a partial refund.
 * Ties go to the earlier index. Weights must be non-negative integers (e.g. line totals in paisa).
 */
export function allocatePaisa(total: Paisa, weights: number[]): Paisa[] {
  assertPaisa(total);
  if (!weights.length) return [];
  if (weights.some((w) => !Number.isSafeInteger(w) || w < 0)) throw new MoneyError("weights must be non-negative integers");
  const sumW = weights.reduce((a, b) => a + b, 0);
  if (sumW === 0) {
    const out = weights.map(() => 0);
    out[0] = total;
    return out;
  }
  const sign = total < 0 ? -1n : 1n;
  const abs = BigInt(Math.abs(total));
  const W = BigInt(sumW);
  const base = weights.map((w) => (abs * BigInt(w)) / W);
  const rema = weights.map((w, i) => ({ i, r: (abs * BigInt(w)) % W }));
  let left = abs - base.reduce((a, b) => a + b, 0n);
  rema.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  for (const { i } of rema) {
    if (left <= 0n) break;
    base[i] += 1n;
    left -= 1n;
  }
  return base.map((v) => Number(v * sign));
}

/** Convenience: Decimal/string/number Taka in, Taka JSON number out (normalised to 2 decimals). */
export function takaJson(value: DecimalLike | string | number): number {
  return toTaka(toPaisa(value));
}
