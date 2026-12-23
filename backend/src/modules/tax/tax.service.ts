import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";

export interface TaxPolicy {
  /** Basis points (750 = 7.5 %). */
  rateBps: number;
  /** true = catalogue prices already include tax (tax reported, total unchanged). */
  inclusive: boolean;
  /** false until the business confirms VAT treatment (engineering/BLOCKERS.md B3). */
  confirmed: boolean;
  /** Codes of the active TaxRate rows used. */
  codes: string[];
}

export interface TaxRateRow {
  code: string;
  ratePercent: { toString(): string };
  inclusive: boolean;
  isActive: boolean;
  notes: string | null;
}

/** "15.0000" -> 1500 bps. Rates finer than 0.01 % are rounded to the nearest basis point. */
export function percentToBps(ratePercent: { toString(): string }): number {
  const s = ratePercent.toString().trim();
  if (!/^\d{1,3}(\.\d+)?$/.test(s)) throw new RangeError(`invalid tax rate ${s}`);
  const bps = Math.round(Number(s) * 100);
  if (bps < 0 || bps > 10_000) throw new RangeError(`tax rate out of range ${s}`);
  return bps;
}

/**
 * Combines active TaxRate rows. No active row = 0 % (the default, UNCONFIRMED).
 * Rows with different inclusive flags cannot be combined safely: configuration error.
 */
export function policyFromRates(rows: TaxRateRow[]): TaxPolicy {
  const active = rows.filter((r) => r.isActive);
  if (active.length === 0) return { rateBps: 0, inclusive: true, confirmed: false, codes: [] };
  const inclusive = active[0].inclusive;
  if (active.some((r) => r.inclusive !== inclusive)) throw new RangeError("active tax rates mix inclusive and exclusive pricing");
  return {
    rateBps: active.reduce((sum, r) => sum + percentToBps(r.ratePercent), 0),
    inclusive,
    confirmed: active.every((r) => !/UNCONFIRMED/i.test(r.notes ?? "")),
    codes: active.map((r) => r.code),
  };
}

/**
 * Tax interface: the rate is configuration (`tax_rates` rows, managed in the DB/admin), never code.
 * Whether shipping is taxable is an open business decision; shipping is not taxed (see PAYMENTS.md).
 */
@Injectable()
export class TaxService {
  constructor(private readonly prisma: PrismaService) {}

  async getPolicy(): Promise<TaxPolicy> {
    const rows = await this.prisma.taxRate.findMany({ where: { isActive: true }, orderBy: { code: "asc" } });
    return policyFromRates(rows);
  }
}
