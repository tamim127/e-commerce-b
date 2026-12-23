/*
 * Money helpers for the commerce modules (integer paisa in code, Decimal(12,2) Taka in the DB, Taka numbers in JSON).
 * Same semantics as A01's common/money.ts; kept local so A04 has no hard dependency on its exact API.
 */

export type DecimalLike = { toString(): string } | number | string;

export function toPaisa(value: DecimalLike): number {
  const raw = typeof value === "number" ? value.toFixed(2) : value.toString();
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(raw.trim());
  if (!match) throw new RangeError(`not a money amount: ${raw}`);
  const [, neg, whole, frac = ""] = match;
  const paisa = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  if (!Number.isSafeInteger(paisa)) throw new RangeError(`amount too large: ${raw}`);
  return neg && paisa !== 0 ? -paisa : paisa;
}

export function toPaisaOrNull(value: DecimalLike | null | undefined): number | null {
  return value === null || value === undefined ? null : toPaisa(value);
}

/** Integer paisa -> Taka number (max 2 decimals) for JSON. */
export function paisaToTaka(paisa: number): number {
  return Math.round(paisa) / 100;
}

export function paisaToTakaOrNull(paisa: number | null | undefined): number | null {
  return paisa === null || paisa === undefined ? null : paisaToTaka(paisa);
}

/** Integer paisa -> "123.45" for Prisma Decimal columns. */
export function paisaToDecimalString(paisa: number): string {
  if (!Number.isSafeInteger(paisa)) throw new RangeError(`paisa must be a safe integer, got ${paisa}`);
  const abs = Math.abs(paisa);
  return `${paisa < 0 ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Taka number from a request DTO (validated to max 2 decimals) -> paisa. */
export function takaToPaisa(taka: number): number {
  return toPaisa(taka.toFixed(2));
}
