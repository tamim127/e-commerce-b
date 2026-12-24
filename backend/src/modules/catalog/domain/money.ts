/*
 * Money helpers for the commerce modules (integer paisa in code, Decimal(12,2) Taka in the DB, Taka numbers in JSON).
 * The implementation lives in common/money.ts (single source); this file keeps the names the catalogue, promotion and cart
 * modules import. The "catalog" profile truncates extra decimals instead of throwing (pinned by
 * common/money.characterisation.spec.ts): new code should use the strict helpers in common/money.ts.
 */
import { legacyToPaisa, roundedPaisaToTaka, safePaisaToDecimalString, type LegacyDecimalLike } from "../../../common/money";

export type DecimalLike = LegacyDecimalLike;

export function toPaisa(value: DecimalLike): number {
  return legacyToPaisa(value, "catalog");
}

export function toPaisaOrNull(value: DecimalLike | null | undefined): number | null {
  return value === null || value === undefined ? null : toPaisa(value);
}

/** Integer paisa -> Taka number (max 2 decimals) for JSON. */
export const paisaToTaka = roundedPaisaToTaka;

export function paisaToTakaOrNull(paisa: number | null | undefined): number | null {
  return paisa === null || paisa === undefined ? null : paisaToTaka(paisa);
}

/** Integer paisa -> "123.45" for Prisma Decimal columns. */
export const paisaToDecimalString = safePaisaToDecimalString;

/** Taka number from a request DTO (validated to max 2 decimals) -> paisa. */
export function takaToPaisa(taka: number): number {
  return toPaisa(taka.toFixed(2));
}
