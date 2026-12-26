import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/prisma/prisma.service";
import { toTaka } from "./admin-common";
import { dhakaDayRange, dhakaStartOfDay, fillTrend, pctChange, type TrendPoint } from "./dashboard.metrics";

/** Statuses that still need staff action. */
const OPEN_ORDER_STATUSES = ["PENDING_PAYMENT", "CONFIRMED", "PROCESSING"] as const;

export interface RevenueSummary {
  gross: number;
  refunded: number;
  net: number;
  orders: number;
}

export interface TopProduct {
  productId: string | null;
  name: string;
  slug: string;
  imageUrl: string | null;
  unitsSold: number;
  revenue: number;
  orders: number;
}

export interface LowStockItem {
  productId: string;
  variantId: string | null;
  name: string;
  slug: string;
  variantLabel: string | null;
  sku: string | null;
  stock: number;
  threshold: number;
  status: string;
}

/**
 * Read-only dashboard queries over A04/A05 tables (orders, refunds, products, variants, users).
 * Every figure comes from the database; an empty database yields zeros and empty lists.
 */
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /** Revenue of counted orders placed in [from, to) (see dashboard.metrics.ts for the definition). */
  async revenue(from?: Date, to?: Date): Promise<RevenueSummary> {
    const fromTs = from ?? new Date(0);
    const toTs = to ?? new Date("9999-12-31T00:00:00Z");
    const rows = await this.prisma.$queryRaw<{ orders: number; gross: unknown; refunded: unknown }[]>`
      SELECT COUNT(*)::int AS orders,
             COALESCE(SUM(o.grand_total), 0) AS gross,
             COALESCE(SUM((SELECT COALESCE(SUM(r.amount), 0) FROM refunds r WHERE r.order_id = o.id AND r.status = 'SUCCEEDED')), 0) AS refunded
      FROM orders o
      WHERE o.placed_at >= ${fromTs} AND o.placed_at < ${toTs}
        AND o.status NOT IN ('CANCELLED', 'RETURNED')
        AND (o.payment_status IN ('PAID', 'PARTIALLY_REFUNDED') OR (o.payment_provider = 'COD' AND o.status = 'DELIVERED'))`;
    const r = rows[0] ?? { orders: 0, gross: 0, refunded: 0 };
    const gross = toTaka(r.gross);
    const refunded = toTaka(r.refunded);
    return { gross, refunded, net: Math.round((gross - refunded) * 100) / 100, orders: Number(r.orders) };
  }

  async salesTrend(
    days: number,
    now = new Date(),
  ): Promise<{ days: number; timezone: string; points: TrendPoint[]; totals: { orders: number; revenue: number } }> {
    const from = dhakaStartOfDay(now, days - 1);
    const rows = await this.prisma.$queryRaw<{ day: string; orders: number; gross: unknown; refunded: unknown }[]>`
      WITH o AS (
        SELECT o.placed_at, o.grand_total,
               (o.status NOT IN ('CANCELLED', 'RETURNED')
                 AND (o.payment_status IN ('PAID', 'PARTIALLY_REFUNDED') OR (o.payment_provider = 'COD' AND o.status = 'DELIVERED'))) AS counted,
               (SELECT COALESCE(SUM(r.amount), 0) FROM refunds r WHERE r.order_id = o.id AND r.status = 'SUCCEEDED') AS refunded
        FROM orders o
        WHERE o.placed_at >= ${from}
      )
      SELECT to_char(o.placed_at AT TIME ZONE 'Asia/Dhaka', 'YYYY-MM-DD') AS day,
             COUNT(*)::int AS orders,
             COALESCE(SUM(o.grand_total) FILTER (WHERE o.counted), 0) AS gross,
             COALESCE(SUM(o.refunded) FILTER (WHERE o.counted), 0) AS refunded
      FROM o
      GROUP BY 1
      ORDER BY 1`;
    const points = fillTrend(
      dhakaDayRange(now, days),
      rows.map((r) => ({ day: r.day, orders: Number(r.orders), gross: toTaka(r.gross), refunded: toTaka(r.refunded) })),
    );
    const totals = points.reduce(
      (acc, p) => ({ orders: acc.orders + p.orders, revenue: Math.round((acc.revenue + p.revenue) * 100) / 100 }),
      {
        orders: 0,
        revenue: 0,
      },
    );
    return { days, timezone: "Asia/Dhaka", points, totals };
  }

  async lowStock(limit = 50): Promise<{ items: LowStockItem[]; total: number }> {
    const take = Math.max(1, Math.min(200, limit));
    const [items, countRows] = await Promise.all([
      this.prisma.$queryRaw<LowStockItem[]>`
        SELECT * FROM (
          SELECT p.id AS "productId", NULL::uuid AS "variantId", p.name, p.slug, NULL::varchar AS "variantLabel", p.sku,
                 p.stock, p.low_stock_threshold AS threshold, p.status::text AS status
          FROM products p
          WHERE p.deleted_at IS NULL AND p.status <> 'ARCHIVED'
            AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active)
            AND p.stock <= p.low_stock_threshold
          UNION ALL
          SELECT p.id, v.id, p.name, p.slug, v.label, v.sku, v.stock, p.low_stock_threshold, p.status::text
          FROM product_variants v JOIN products p ON p.id = v.product_id
          WHERE p.deleted_at IS NULL AND p.status <> 'ARCHIVED' AND v.is_active AND v.stock <= p.low_stock_threshold
        ) x
        ORDER BY x.stock ASC, x.name ASC
        LIMIT ${take}`,
      this.lowStockCountQuery(),
    ]);
    return { items: items.map((i) => ({ ...i, stock: Number(i.stock), threshold: Number(i.threshold) })), total: countRows };
  }

  /**
   * Best sellers of the last `days` Asia/Dhaka days by units sold. Counts every order that went ahead
   * (status not PENDING_PAYMENT, CANCELLED or RETURNED), including COD orders not yet delivered: this is a
   * demand ranking, not revenue (see the revenue definition above). Grouped by product; lines of deleted
   * products are grouped by their snapshot slug. Name and image come from the live product when it exists.
   */
  async topProducts(days: number, limit = 5, now = new Date()): Promise<{ days: number; items: TopProduct[] }> {
    const from = dhakaStartOfDay(now, days - 1);
    const take = Math.max(1, Math.min(20, limit));
    const rows = await this.prisma.$queryRaw<
      {
        productId: string | null;
        name: string;
        slug: string;
        imageUrl: string | null;
        unitsSold: unknown;
        revenue: unknown;
        orders: unknown;
      }[]
    >`
      WITH sold AS (
        SELECT i.product_id, MAX(i.product_name) AS snap_name, MAX(i.product_slug) AS snap_slug, MAX(i.image_url) AS snap_image,
               SUM(i.quantity) AS units, SUM(i.line_total) AS revenue, COUNT(DISTINCT i.order_id) AS orders
        FROM order_items i JOIN orders o ON o.id = i.order_id
        WHERE o.placed_at >= ${from} AND o.status NOT IN ('PENDING_PAYMENT', 'CANCELLED', 'RETURNED')
        GROUP BY i.product_id, CASE WHEN i.product_id IS NULL THEN i.product_slug END
      )
      SELECT s.product_id AS "productId",
             COALESCE(p.name, s.snap_name) AS name,
             COALESCE(p.slug, s.snap_slug) AS slug,
             COALESCE((SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.position ASC LIMIT 1), s.snap_image) AS "imageUrl",
             s.units AS "unitsSold", s.revenue, s.orders
      FROM sold s LEFT JOIN products p ON p.id = s.product_id
      ORDER BY s.units DESC, s.revenue DESC, name ASC
      LIMIT ${take}`;
    return {
      days,
      items: rows.map((r) => ({ ...r, unitsSold: Number(r.unitsSold), revenue: toTaka(r.revenue), orders: Number(r.orders) })),
    };
  }

  private async lowStockCountQuery(): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ n: number }[]>`
      SELECT (
        (SELECT COUNT(*) FROM products p
          WHERE p.deleted_at IS NULL AND p.status <> 'ARCHIVED'
            AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active)
            AND p.stock <= p.low_stock_threshold)
        +
        (SELECT COUNT(*) FROM product_variants v JOIN products p ON p.id = v.product_id
          WHERE p.deleted_at IS NULL AND p.status <> 'ARCHIVED' AND v.is_active AND v.stock <= p.low_stock_threshold)
      )::int AS n`;
    return Number(rows[0]?.n ?? 0);
  }

  async overview(now = new Date()) {
    const todayStart = dhakaStartOfDay(now, 0);
    const last30Start = dhakaStartOfDay(now, 29);
    const [
      ordersTotal,
      ordersToday,
      openOrders,
      pendingPayment,
      revenueAll,
      revenueToday,
      revenue30,
      customers,
      newCustomers30,
      productsTotal,
      productsActive,
      lowStockCount,
      newContacts,
      pendingReviews,
      pendingProofs,
      recent,
    ] = await Promise.all([
      this.prisma.order.count(),
      this.prisma.order.count({ where: { placedAt: { gte: todayStart } } }),
      this.prisma.order.count({ where: { status: { in: [...OPEN_ORDER_STATUSES] } } }),
      this.prisma.order.count({ where: { status: "PENDING_PAYMENT" } }),
      this.revenue(),
      this.revenue(todayStart),
      this.revenue(last30Start),
      this.prisma.user.count({ where: { deletedAt: null, roles: { some: { role: { name: "customer" } } } } }),
      this.prisma.user.count({
        where: { deletedAt: null, createdAt: { gte: last30Start }, roles: { some: { role: { name: "customer" } } } },
      }),
      this.prisma.product.count({ where: { deletedAt: null } }),
      this.prisma.product.count({ where: { deletedAt: null, status: "ACTIVE" } }),
      this.lowStockCountQuery(),
      this.prisma.contactSubmission.count({ where: { status: "NEW" } }),
      this.prisma.review.count({ where: { status: "PENDING" } }),
      this.prisma.paymentProof.count({ where: { status: "SUBMITTED" } }),
      this.prisma.order.findMany({
        orderBy: { placedAt: "desc" },
        take: 8,
        select: {
          orderNumber: true,
          customerName: true,
          grandTotal: true,
          status: true,
          paymentStatus: true,
          paymentProvider: true,
          placedAt: true,
          _count: { select: { items: true } },
        },
      }),
    ]);

    return {
      generatedAt: now.toISOString(),
      timezone: "Asia/Dhaka",
      revenueDefinition:
        "Net of successful refunds; counts orders not CANCELLED/RETURNED whose payment is PAID or PARTIALLY_REFUNDED, plus delivered COD orders.",
      orders: { total: ordersTotal, today: ordersToday, open: openOrders, pendingPayment },
      revenue: { allTime: revenueAll, today: revenueToday, last30Days: revenue30 },
      customers: { total: customers, newLast30Days: newCustomers30 },
      products: { total: productsTotal, active: productsActive, lowStock: lowStockCount },
      inbox: { newContactMessages: newContacts, pendingReviews, paymentProofs: pendingProofs },
      recentOrders: recent.map((o) => ({
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        total: toTaka(o.grandTotal),
        status: o.status,
        paymentStatus: o.paymentStatus,
        paymentProvider: o.paymentProvider,
        itemCount: o._count.items,
        placedAt: o.placedAt.toISOString(),
      })),
    };
  }

  /**
   * Period insights for the last `days` Asia/Dhaka days against the `days` before them: revenue, counted orders,
   * average order value and new customers with their change, plus the order status mix, payment methods and
   * revenue by top-level category of the current period. Same revenue definition as revenue().
   */
  async insights(days: number, now = new Date()) {
    const from = dhakaStartOfDay(now, days - 1);
    const prevFrom = dhakaStartOfDay(now, days * 2 - 1);
    const customerWhere = (gte: Date, lt?: Date) => ({
      deletedAt: null,
      createdAt: lt ? { gte, lt } : { gte },
      roles: { some: { role: { name: "customer" } } },
    });
    const [cur, prev, newCustomers, prevCustomers, statusRows, paymentRows, categoryRows] = await Promise.all([
      this.revenue(from),
      this.revenue(prevFrom, from),
      this.prisma.user.count({ where: customerWhere(from) }),
      this.prisma.user.count({ where: customerWhere(prevFrom, from) }),
      this.prisma.order.groupBy({ by: ["status"], where: { placedAt: { gte: from } }, _count: { _all: true } }),
      this.prisma.$queryRaw<{ provider: string; orders: number; revenue: unknown }[]>`
        SELECT o.payment_provider::text AS provider, COUNT(*)::int AS orders, COALESCE(SUM(o.grand_total), 0) AS revenue
        FROM orders o
        WHERE o.placed_at >= ${from} AND o.status NOT IN ('CANCELLED', 'RETURNED')
        GROUP BY 1
        ORDER BY 2 DESC`,
      this.prisma.$queryRaw<{ id: string; name: string; nameEn: string | null; revenue: unknown; units: unknown }[]>`
        SELECT top.id, top.name, top.name_en AS "nameEn", SUM(i.line_total) AS revenue, SUM(i.quantity) AS units
        FROM order_items i
        JOIN orders o ON o.id = i.order_id
        JOIN products p ON p.id = i.product_id
        JOIN categories c ON c.id = p.category_id
        JOIN categories top ON top.id = COALESCE(c.parent_id, c.id)
        WHERE o.placed_at >= ${from} AND o.status NOT IN ('PENDING_PAYMENT', 'CANCELLED', 'RETURNED')
        GROUP BY top.id, top.name, top.name_en
        ORDER BY 4 DESC
        LIMIT 6`,
    ]);
    const aov = (r: RevenueSummary) => (r.orders > 0 ? Math.round((r.net / r.orders) * 100) / 100 : 0);
    return {
      days,
      timezone: "Asia/Dhaka",
      kpis: {
        revenue: { value: cur.net, previous: prev.net, change: pctChange(cur.net, prev.net) },
        orders: { value: cur.orders, previous: prev.orders, change: pctChange(cur.orders, prev.orders) },
        averageOrderValue: { value: aov(cur), previous: aov(prev), change: pctChange(aov(cur), aov(prev)) },
        newCustomers: { value: newCustomers, previous: prevCustomers, change: pctChange(newCustomers, prevCustomers) },
      },
      statusMix: statusRows.map((r) => ({ status: r.status, orders: r._count._all })).sort((a, b) => b.orders - a.orders),
      paymentMethods: paymentRows.map((r) => ({ provider: r.provider, orders: Number(r.orders), revenue: toTaka(r.revenue) })),
      categories: categoryRows.map((r) => ({
        id: r.id,
        name: r.name,
        nameEn: r.nameEn,
        revenue: toTaka(r.revenue),
        units: Number(r.units),
      })),
    };
  }
}
