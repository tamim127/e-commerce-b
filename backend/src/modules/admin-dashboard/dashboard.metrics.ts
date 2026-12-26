/**
 * Pure helpers for dashboard figures (unit-tested in dashboard.metrics.spec.ts).
 *
 * REVENUE DEFINITION (documented in engineering/contracts/api-admin.md):
 *   An order counts toward revenue when
 *     status NOT IN (CANCELLED, RETURNED)
 *     AND ( paymentStatus IN (PAID, PARTIALLY_REFUNDED)            -- money received online / marked paid
 *           OR (paymentProvider = COD AND status = DELIVERED) )   -- cash collected on delivery
 *   gross    = SUM(order.grandTotal) of counted orders
 *   refunded = SUM(refund.amount WHERE refund.status = SUCCEEDED) of counted orders
 *   net      = gross - refunded
 *   Orders are attributed to the calendar day of `placedAt` in Asia/Dhaka (UTC+6, no DST).
 */

export const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** "YYYY-MM-DD" of the instant in Asia/Dhaka. */
export function dhakaDay(d: Date): string {
  return new Date(d.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

/** UTC instant of 00:00 Asia/Dhaka on the day that is `daysAgo` days before the Dhaka day of `now`. */
export function dhakaStartOfDay(now: Date, daysAgo = 0): Date {
  const day = dhakaDay(now);
  const midnightUtcOfDhakaDay = Date.parse(`${day}T00:00:00.000Z`) - DHAKA_OFFSET_MS;
  return new Date(midnightUtcOfDhakaDay - daysAgo * 24 * 60 * 60 * 1000);
}

/** The `days` consecutive Dhaka days ending today, oldest first. */
export function dhakaDayRange(now: Date, days: number): string[] {
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i--) out.push(dhakaDay(new Date(dhakaStartOfDay(now, i).getTime() + DHAKA_OFFSET_MS / 2)));
  return out;
}

export interface TrendRow {
  day: string;
  orders: number;
  gross: number;
  refunded: number;
}

export interface TrendPoint {
  date: string;
  orders: number;
  revenue: number;
}

/** Fills days without orders with zeros and computes net revenue (rounded to paisa). */
export function fillTrend(range: string[], rows: TrendRow[]): TrendPoint[] {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  return range.map((date) => {
    const r = byDay.get(date);
    if (!r) return { date, orders: 0, revenue: 0 };
    return { date, orders: r.orders, revenue: Math.round((r.gross - r.refunded) * 100) / 100 };
  });
}

export const ALLOWED_TREND_DAYS = [7, 14, 30, 90] as const;

/** Percent change from `previous` to `current`, rounded to one decimal; null when there is no base to compare with. */
export function pctChange(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}
