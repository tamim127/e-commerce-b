import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { toPaisa } from "../checkout/domain/totals";

/**
 * Order risk flags for staff (feature #19, fake-order warning). Advisory only: nothing is blocked automatically.
 * Computed for a whole page of orders with a fixed number of queries (no N+1): see OrderRiskService.flagsFor.
 */
export type RiskFlagCode = "REPEAT_PHONE_24H" | "PRIOR_CANCELLED_OR_RETURNED" | "HIGH_VALUE_NEW_CUSTOMER" | "ADDRESS_INCOMPLETE";

export interface RiskFlag {
  code: RiskFlagCode;
  label: string;
  /** REPEAT_PHONE_24H: orders in the 24 h window; PRIOR_CANCELLED_OR_RETURNED: earlier cancelled/returned orders. */
  count?: number;
}

export interface RiskOrderInput {
  id: string;
  customerPhone: string;
  userId: string | null;
  placedAt: Date;
  grandTotalPaisa: number;
  requiresAddress: boolean;
  shippingAddress: { division: string; district: string; upazila: string; addressLine: string } | null;
}

export interface RiskContext {
  /** Orders by the same phones placed within [min(placedAt) - 24 h, max(placedAt)]. */
  recentByPhone: Array<{ id: string; customerPhone: string; placedAt: Date }>;
  /** CANCELLED / RETURNED orders by the same phones. */
  cancelledByPhone: Array<{ id: string; customerPhone: string; placedAt: Date }>;
  /** Earliest order per phone / per user. */
  firstByPhone: Map<string, Date>;
  firstByUser: Map<string, Date>;
  highValueThresholdPaisa: number;
}

export const REPEAT_PHONE_WINDOW_MS = 24 * 60 * 60 * 1000;
export const REPEAT_PHONE_MIN_ORDERS = 3;
export const DEFAULT_HIGH_VALUE_THRESHOLD = 10_000;
/** business_settings key (A06 registry; coordinated in DECISION_LOG). Value: number or numeric string, Taka. */
export const HIGH_VALUE_SETTING_KEY = "highValueOrderThreshold";

const bn = (n: number) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

export function isAddressIncomplete(o: Pick<RiskOrderInput, "requiresAddress" | "shippingAddress">): boolean {
  if (!o.requiresAddress) return false;
  const a = o.shippingAddress;
  if (!a) return true;
  const line = a.addressLine.trim();
  // Too short, or no house/road/area detail (only punctuation or a single word).
  return !a.division.trim() || !a.district.trim() || !a.upazila.trim() || line.length < 10 || line.split(/\s+/).length < 2;
}

export function computeRiskFlags(o: RiskOrderInput, ctx: RiskContext): RiskFlag[] {
  const flags: RiskFlag[] = [];
  const t = o.placedAt.getTime();
  const inWindow = ctx.recentByPhone.filter(
    (r) => r.customerPhone === o.customerPhone && r.placedAt.getTime() <= t && r.placedAt.getTime() > t - REPEAT_PHONE_WINDOW_MS,
  ).length;
  if (inWindow >= REPEAT_PHONE_MIN_ORDERS) {
    flags.push({ code: "REPEAT_PHONE_24H", label: `২৪ ঘণ্টায় একই ফোন থেকে ${bn(inWindow)}টি অর্ডার`, count: inWindow });
  }
  const prior = ctx.cancelledByPhone.filter((r) => r.customerPhone === o.customerPhone && r.id !== o.id && r.placedAt.getTime() < t).length;
  if (prior > 0) {
    flags.push({ code: "PRIOR_CANCELLED_OR_RETURNED", label: `এই ফোনের আগের ${bn(prior)}টি অর্ডার বাতিল/ফেরত`, count: prior });
  }
  const firstPhone = ctx.firstByPhone.get(o.customerPhone);
  const firstUser = o.userId ? ctx.firstByUser.get(o.userId) : undefined;
  const isFirst = (!firstPhone || firstPhone.getTime() >= t) && (!firstUser || firstUser.getTime() >= t);
  if (isFirst && o.grandTotalPaisa > ctx.highValueThresholdPaisa) {
    flags.push({ code: "HIGH_VALUE_NEW_CUSTOMER", label: "নতুন গ্রাহকের প্রথম অর্ডার, বেশি মূল্যের" });
  }
  if (isAddressIncomplete(o)) flags.push({ code: "ADDRESS_INCOMPLETE", label: "ঠিকানা অসম্পূর্ণ" });
  return flags;
}

export function parseThreshold(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_HIGH_VALUE_THRESHOLD;
}

@Injectable()
export class OrderRiskService {
  constructor(private readonly prisma: PrismaService) {}

  /** Flags for a page of orders: 5 queries in parallel, whatever the page size. */
  async flagsFor(orders: RiskOrderInput[]): Promise<Map<string, RiskFlag[]>> {
    const out = new Map<string, RiskFlag[]>();
    if (orders.length === 0) return out;
    const phones = [...new Set(orders.map((o) => o.customerPhone))];
    const users = [...new Set(orders.map((o) => o.userId).filter((u): u is string => !!u))];
    const min = Math.min(...orders.map((o) => o.placedAt.getTime()));
    const max = Math.max(...orders.map((o) => o.placedAt.getTime()));
    const [recentByPhone, cancelledByPhone, firstPhones, firstUsers, setting] = await Promise.all([
      this.prisma.order.findMany({
        where: { customerPhone: { in: phones }, placedAt: { gt: new Date(min - REPEAT_PHONE_WINDOW_MS), lte: new Date(max) } },
        select: { id: true, customerPhone: true, placedAt: true },
        take: 5000,
      }),
      this.prisma.order.findMany({
        where: { customerPhone: { in: phones }, status: { in: ["CANCELLED", "RETURNED"] }, placedAt: { lt: new Date(max) } },
        select: { id: true, customerPhone: true, placedAt: true },
        take: 5000,
      }),
      this.prisma.order.groupBy({ by: ["customerPhone"], where: { customerPhone: { in: phones } }, _min: { placedAt: true } }),
      users.length
        ? this.prisma.order.groupBy({ by: ["userId"], where: { userId: { in: users } }, _min: { placedAt: true } })
        : Promise.resolve([] as Array<{ userId: string | null; _min: { placedAt: Date | null } }>),
      this.prisma.businessSetting.findUnique({ where: { key: HIGH_VALUE_SETTING_KEY }, select: { value: true } }),
    ]);
    const ctx: RiskContext = {
      recentByPhone,
      cancelledByPhone,
      firstByPhone: new Map(firstPhones.filter((g) => g._min.placedAt).map((g) => [g.customerPhone, g._min.placedAt as Date])),
      firstByUser: new Map(firstUsers.filter((g) => g.userId && g._min.placedAt).map((g) => [g.userId as string, g._min.placedAt as Date])),
      highValueThresholdPaisa: toPaisa(parseThreshold(setting?.value)),
    };
    for (const o of orders) out.set(o.id, computeRiskFlags(o, ctx));
    return out;
  }
}
