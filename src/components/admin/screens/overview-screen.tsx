"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CreditCard,
  FileText,
  Inbox,
  Info,
  Package,
  PackagePlus,
  ShoppingBag,
  Star,
  Smartphone,
  TrendingUp,
  TriangleAlert,
  UserPlus,
  Wallet,
} from "lucide-react";
import { can, homeFor } from "@/lib/admin/permissions";
import { ORDER_STATUS, PAYMENT_STATUS, statusOf } from "@/lib/admin/format";
import { useApiQuery } from "@/lib/admin/use-api";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { cn } from "@/lib/utils";
import { useAdminI18n } from "../admin-i18n";
import { useAdminUser } from "../admin-context";
import { TrendChart, type TrendMetric, type TrendPoint } from "../dashboard/trend-chart";
import { ActionTile, BarList, KpiCard, Segmented } from "../dashboard/widgets";
import { Card, EmptyState, ErrorState, LoadingState, StatusBadge, Table, Td, Th } from "../ui";

interface Revenue {
  gross: number;
  refunded: number;
  net: number;
  orders: number;
}

interface Overview {
  generatedAt: string;
  orders: { total: number; today: number; open: number; pendingPayment: number };
  revenue: { allTime: Revenue; today: Revenue; last30Days: Revenue };
  customers: { total: number; newLast30Days: number };
  products: { total: number; active: number; lowStock: number };
  inbox: { newContactMessages: number; pendingReviews: number; paymentProofs?: number };
  recentOrders: { orderNumber: string; customerName: string; total: number; status: string; paymentStatus: string; itemCount: number; placedAt: string }[];
}

interface Kpi {
  value: number;
  previous: number;
  change: number | null;
}

interface Insights {
  days: number;
  kpis: { revenue: Kpi; orders: Kpi; averageOrderValue: Kpi; newCustomers: Kpi };
  statusMix: { status: string; orders: number }[];
  paymentMethods: { provider: string; orders: number; revenue: number }[];
  categories: { id: string; name: string; nameEn: string | null; revenue: number; units: number }[];
}

interface TopProducts {
  days: number;
  items: { productId: string | null; name: string; slug: string; imageUrl: string | null; unitsSold: number; revenue: number; orders: number }[];
}

interface LowStock {
  total: number;
  items: { productId: string; variantId: string | null; name: string; variantLabel: string | null; sku: string | null; stock: number; threshold: number }[];
}

type Period = "7" | "14" | "30" | "90";

const PROVIDER_LABEL: Record<string, { bn: string; en: string }> = {
  COD: { bn: "ক্যাশ অন ডেলিভারি", en: "Cash on delivery" },
  SSLCOMMERZ: { bn: "SSLCommerz (কার্ড/মোবাইল)", en: "SSLCommerz (card/mobile)" },
  SANDBOX: { bn: "টেস্ট পেমেন্ট", en: "Test payment" },
  BKASH: { bn: "বিকাশ", en: "bKash" },
  NAGAD: { bn: "নগদ", en: "Nagad" },
};

function greeting(hour: number): { bn: string; en: string } {
  if (hour < 5) return { bn: "শুভ রাত্রি", en: "Good night" };
  if (hour < 12) return { bn: "শুভ সকাল", en: "Good morning" };
  if (hour < 17) return { bn: "শুভ বিকাল", en: "Good afternoon" };
  return { bn: "শুভ সন্ধ্যা", en: "Good evening" };
}

function dhakaHour(): number {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Dhaka" }).format(new Date()));
}

export function OverviewScreen() {
  const user = useAdminUser();
  const router = useRouter();
  const { pick, tx, count, taka, dateTime, locale } = useAdminI18n();
  const allowed = can(user, "dashboard:read");
  const [days, setDays] = useState<Period>("30");
  const [metric, setMetric] = useState<TrendMetric>("revenue");
  const hydrated = useIsHydrated();

  useEffect(() => {
    if (!allowed) router.replace(homeFor(user));
  }, [allowed, router, user]);

  const overview = useApiQuery<Overview>(allowed ? "/admin/dashboard/overview" : null);
  const insights = useApiQuery<Insights>(allowed ? "/admin/dashboard/insights" : null, { days });
  const trend = useApiQuery<{ points: TrendPoint[]; totals: { orders: number; revenue: number } }>(allowed ? "/admin/dashboard/sales-trend" : null, { days });
  const lowStock = useApiQuery<LowStock>(allowed ? "/admin/dashboard/low-stock" : null, { limit: 6 });
  const top = useApiQuery<TopProducts>(allowed ? "/admin/dashboard/top-products" : null, { days, limit: 5 });

  if (!allowed) return <LoadingState />;

  const o = overview.data;
  const k = insights.data?.kpis;
  const pts = trend.data?.points ?? [];
  const periodText = pick(`গত ${count(Number(days))} দিন`, `Last ${days} days`);
  // Clock-dependent text only after hydration, so server and client render the same first frame.
  const hello = hydrated ? greeting(dhakaHour()) : null;
  const firstName = user.fullName.split(" ")[0] ?? user.fullName;
  const today = !hydrated ? "" : new Date().toLocaleDateString(locale === "en" ? "en-GB" : "bn-BD", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Dhaka" });

  const todo = o
    ? [
        { key: "proof", n: o.inbox.paymentProofs ?? 0, icon: Smartphone, tone: "violet" as const, href: "/admin/orders?proof=SUBMITTED", label: pick("TrxID যাচাই করুন", "TrxIDs to verify") },
        { key: "pay", n: o.orders.pendingPayment, icon: Wallet, tone: "amber" as const, href: "/admin/orders?status=PENDING_PAYMENT", label: pick("পেমেন্টের অপেক্ষায়", "Awaiting payment") },
        { key: "open", n: o.orders.open, icon: ShoppingBag, tone: "brand" as const, href: "/admin/orders", label: pick("প্রক্রিয়া করতে হবে", "Orders to process") },
        { key: "stock", n: o.products.lowStock, icon: TriangleAlert, tone: "rose" as const, href: "/admin/inventory", label: pick("কম স্টক", "Low stock") },
        { key: "msg", n: o.inbox.newContactMessages, icon: Inbox, tone: "sky" as const, href: "/admin/communication", label: pick("নতুন বার্তা", "New messages") },
        { key: "rev", n: o.inbox.pendingReviews, icon: Star, tone: "violet" as const, href: "/admin/communication?tab=reviews", label: pick("রিভিউ অনুমোদন", "Reviews to approve") },
      ].filter((t) => t.n > 0)
    : [];

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-[#0b221b] p-6 text-white sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_120%_at_100%_0%,rgb(26_155_111/0.45),transparent_55%),radial-gradient(60%_90%_at_0%_100%,rgb(232_101_28/0.18),transparent_60%)]"
        />
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full border border-white/10" />
        <div aria-hidden className="pointer-events-none absolute -top-10 right-10 size-40 rounded-full border border-white/10" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-white/60">{today}</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              {hello ? `${pick(hello.bn, hello.en)}, ${firstName}` : firstName} <span aria-hidden>👋</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm text-white/70">
              {o
                ? pick(
                    `আজ এখন পর্যন্ত ${count(o.orders.today)}টি অর্ডার এসেছে, নিট আয় ${taka(o.revenue.today.net)}। ${count(o.orders.open)}টি অর্ডার আপনার অপেক্ষায়।`,
                    `So far today: ${count(o.orders.today)} orders and ${taka(o.revenue.today.net)} net revenue. ${count(o.orders.open)} orders are waiting on you.`,
                  )
                : pick("আপনার দোকানের আজকের অবস্থা লোড হচ্ছে…", "Loading your store's day…")}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {can(user, "products:write") ? (
                <Link href="/admin/products/new" className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-ink-900 shadow-sm transition hover:bg-brand-50">
                  <PackagePlus className="size-4" aria-hidden /> {pick("নতুন পণ্য", "New product")}
                </Link>
              ) : null}
              {can(user, "orders:read") ? (
                <Link href="/admin/orders" className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2 text-sm font-semibold text-white ring-1 ring-white/15 transition hover:bg-white/15">
                  <ShoppingBag className="size-4" aria-hidden /> {pick("অর্ডার দেখুন", "View orders")}
                </Link>
              ) : null}
              {can(user, "content:write") ? (
                <Link href="/admin/content" className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2 text-sm font-semibold text-white ring-1 ring-white/15 transition hover:bg-white/15">
                  <FileText className="size-4" aria-hidden /> {pick("ব্যানার ও কনটেন্ট", "Banners & content")}
                </Link>
              ) : null}
            </div>
          </div>
          <div className="flex flex-col items-start gap-2 lg:items-end">
            <span className="text-xs font-medium text-white/60">{pick("রিপোর্টের সময়কাল", "Report period")}</span>
            <Segmented<Period>
              tone="dark"
              label={pick("রিপোর্টের সময়কাল", "Report period")}
              value={days}
              onChange={setDays}
              options={[
                { value: "7", label: pick("৭ দিন", "7D") },
                { value: "14", label: pick("১৪ দিন", "14D") },
                { value: "30", label: pick("৩০ দিন", "30D") },
                { value: "90", label: pick("৯০ দিন", "90D") },
              ]}
            />
            {o ? <span className="text-[11px] text-white/45">{pick(`হালনাগাদ ${dateTime(o.generatedAt)}`, `Updated ${dateTime(o.generatedAt)}`)}</span> : null}
          </div>
        </div>
      </section>

      {/* KPIs */}
      {insights.error ? (
        <Card>
          <ErrorState error={insights.error} onRetry={insights.reload} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            icon={TrendingUp}
            label={pick(`নিট আয় · ${periodText}`, `Net revenue · ${periodText}`)}
            value={k ? taka(k.revenue.value) : "—"}
            change={k ? k.revenue.change : undefined}
            spark={pts.map((p) => p.revenue)}
            footnote={o ? pick(`আজ ${taka(o.revenue.today.net)} · সর্বমোট ${taka(o.revenue.allTime.net)}`, `Today ${taka(o.revenue.today.net)} · All time ${taka(o.revenue.allTime.net)}`) : undefined}
          />
          <KpiCard
            icon={ShoppingBag}
            accent="sky"
            label={pick(`পরিশোধিত অর্ডার · ${periodText}`, `Paid orders · ${periodText}`)}
            value={k ? count(k.orders.value) : "—"}
            change={k ? k.orders.change : undefined}
            spark={pts.map((p) => p.orders)}
            href={can(user, "orders:read") ? "/admin/orders" : undefined}
            footnote={o ? pick(`সব অর্ডার ${count(o.orders.total)} · আজ ${count(o.orders.today)}`, `All orders ${count(o.orders.total)} · Today ${count(o.orders.today)}`) : undefined}
          />
          <KpiCard
            icon={CreditCard}
            accent="promo"
            label={pick("গড় অর্ডার মূল্য", "Average order value")}
            value={k ? taka(k.averageOrderValue.value) : "—"}
            change={k ? k.averageOrderValue.change : undefined}
            footnote={k ? pick(`আগের সময়ে ${taka(k.averageOrderValue.previous)}`, `Previous period ${taka(k.averageOrderValue.previous)}`) : undefined}
          />
          <KpiCard
            icon={UserPlus}
            accent="violet"
            label={pick(`নতুন গ্রাহক · ${periodText}`, `New customers · ${periodText}`)}
            value={k ? count(k.newCustomers.value) : "—"}
            change={k ? k.newCustomers.change : undefined}
            href={can(user, "customers:read") ? "/admin/customers" : undefined}
            footnote={o ? pick(`মোট গ্রাহক ${count(o.customers.total)}`, `Total customers ${count(o.customers.total)}`) : undefined}
          />
        </div>
      )}

      {/* To do */}
      {todo.length > 0 ? (
        <section aria-labelledby="todo-title">
          <h2 id="todo-title" className="mb-2.5 text-sm font-semibold text-ink-700">
            {pick("আজকের কাজ", "Needs your attention")}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {todo.map((t) => (
              <ActionTile key={t.key} icon={t.icon} tone={t.tone} label={t.label} count={count(t.n)} href={t.href} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Trend + status mix */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title={pick("বিক্রয়ের ধারা", "Sales performance")}
          description={
            trend.data
              ? pick(
                  `${periodText}: ${count(trend.data.totals.orders)}টি অর্ডার · নিট আয় ${taka(trend.data.totals.revenue)}`,
                  `${periodText}: ${count(trend.data.totals.orders)} orders · ${taka(trend.data.totals.revenue)} net revenue`,
                )
              : undefined
          }
          actions={
            <Segmented<TrendMetric>
              label={pick("চার্টে কী দেখাবে", "Chart measure")}
              value={metric}
              onChange={setMetric}
              options={[
                { value: "revenue", label: pick("আয়", "Revenue") },
                { value: "orders", label: pick("অর্ডার", "Orders") },
              ]}
            />
          }
        >
          {trend.error ? (
            <ErrorState error={trend.error} onRetry={trend.reload} />
          ) : !trend.data ? (
            <LoadingState />
          ) : trend.data.totals.orders === 0 ? (
            <EmptyState title={pick("এই সময়ে কোনো অর্ডার নেই", "No orders in this period")} />
          ) : (
            <TrendChart points={trend.data.points} metric={metric} />
          )}
        </Card>

        <Card title={pick("অর্ডারের অবস্থা", "Orders by status")} description={periodText}>
          {insights.error ? null : !insights.data ? (
            <LoadingState />
          ) : (
            <BarList
              emptyText={pick("এই সময়ে কোনো অর্ডার নেই", "No orders in this period")}
              rows={insights.data.statusMix.map((m) => {
                const s = statusOf(ORDER_STATUS, m.status);
                return { key: m.status, label: <StatusBadge label={tx(s.label)} tone={s.tone} />, value: m.orders, display: count(m.orders) };
              })}
            />
          )}
        </Card>
      </div>

      {/* Category, payment, stock */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Card title={pick("ক্যাটাগরি অনুযায়ী বিক্রি", "Sales by category")} description={periodText}>
          {insights.error ? null : !insights.data ? (
            <LoadingState />
          ) : (
            <BarList
              emptyText={pick("এই সময়ে কোনো বিক্রি নেই", "No sales in this period")}
              rows={insights.data.categories.map((c) => ({
                key: c.id,
                label: pick(c.name, c.nameEn || c.name),
                value: c.revenue,
                display: taka(c.revenue),
                sub: pick(`${count(c.units)}টি`, `${count(c.units)} pcs`),
              }))}
            />
          )}
        </Card>

        <Card title={pick("পেমেন্ট পদ্ধতি", "Payment methods")} description={pick(`${periodText} · বাতিল বাদে`, `${periodText} · excluding cancelled`)}>
          {insights.error ? null : !insights.data ? (
            <LoadingState />
          ) : (
            <BarList
              emptyText={pick("এই সময়ে কোনো অর্ডার নেই", "No orders in this period")}
              rows={insights.data.paymentMethods.map((p) => ({
                key: p.provider,
                label: PROVIDER_LABEL[p.provider] ? pick(PROVIDER_LABEL[p.provider].bn, PROVIDER_LABEL[p.provider].en) : p.provider,
                value: p.orders,
                display: pick(`${count(p.orders)}টি`, `${count(p.orders)}`),
                sub: taka(p.revenue),
              }))}
            />
          )}
        </Card>

        <Card
          className="md:col-span-2 xl:col-span-1"
          title={pick("কম স্টক", "Low stock")}
          description={lowStock.data ? pick(`মোট ${count(lowStock.data.total)}টি পণ্য/ভ্যারিয়েন্ট`, `${count(lowStock.data.total)} products/variants`) : undefined}
          actions={
            can(user, "inventory:read") ? (
              <Link href="/admin/inventory" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
                {pick("ইনভেন্টরি", "Inventory")} <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            ) : null
          }
        >
          {lowStock.error ? (
            <ErrorState error={lowStock.error} onRetry={lowStock.reload} />
          ) : !lowStock.data ? (
            <LoadingState />
          ) : lowStock.data.items.length === 0 ? (
            <EmptyState title={pick("সব পণ্যের পর্যাপ্ত স্টক আছে", "All products are well stocked")} />
          ) : (
            <ul className="space-y-3">
              {lowStock.data.items.map((i) => {
                const pct = i.threshold > 0 ? Math.min(100, (i.stock / i.threshold) * 100) : 0;
                return (
                  <li key={`${i.productId}-${i.variantId ?? ""}`}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink-900">{i.name}</p>
                        <p className="truncate text-xs text-ink-500">{[i.variantLabel, i.sku].filter(Boolean).join(" · ") || "—"}</p>
                      </div>
                      <StatusBadge
                        tone={i.stock === 0 ? "danger" : "warning"}
                        label={i.stock === 0 ? pick("স্টক শেষ", "Out of stock") : pick(`${count(i.stock)} বাকি`, `${count(i.stock)} left`)}
                      />
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-100" aria-hidden>
                      <div className={cn("h-full rounded-full", i.stock === 0 ? "bg-rose-500" : "bg-amber-500")} style={{ width: `${Math.max(3, pct)}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Recent orders + top sellers */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title={pick("সাম্প্রতিক অর্ডার", "Recent orders")}
          actions={
            can(user, "orders:read") ? (
              <Link href="/admin/orders" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
                {pick("সব অর্ডার", "All orders")} <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            ) : null
          }
        >
          {overview.error ? (
            <ErrorState error={overview.error} onRetry={overview.reload} />
          ) : !o ? (
            <LoadingState />
          ) : o.recentOrders.length === 0 ? (
            <EmptyState title={pick("এখনো কোনো অর্ডার আসেনি", "No orders yet")} />
          ) : (
            <Table label={pick("সাম্প্রতিক অর্ডার", "Recent orders")}>
              <thead>
                <tr>
                  <Th>{pick("অর্ডার", "Order")}</Th>
                  <Th>{pick("গ্রাহক", "Customer")}</Th>
                  <Th>{pick("অবস্থা", "Status")}</Th>
                  <Th>{pick("পেমেন্ট", "Payment")}</Th>
                  <Th className="text-right">{pick("মোট", "Total")}</Th>
                </tr>
              </thead>
              <tbody>
                {o.recentOrders.map((r) => {
                  const s = statusOf(ORDER_STATUS, r.status);
                  const p = statusOf(PAYMENT_STATUS, r.paymentStatus);
                  return (
                    <tr key={r.orderNumber}>
                      <Td>
                        {can(user, "orders:read") ? (
                          <Link href={`/admin/orders/${encodeURIComponent(r.orderNumber)}`} className="font-semibold text-ink-900 hover:text-brand-700 hover:underline">
                            {r.orderNumber}
                          </Link>
                        ) : (
                          <span className="font-semibold">{r.orderNumber}</span>
                        )}
                        <p className="text-xs text-ink-500">{dateTime(r.placedAt)}</p>
                      </Td>
                      <Td>
                        <div className="flex items-center gap-2.5">
                          <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-ink-100 text-xs font-bold text-ink-600">
                            {(r.customerName.trim()[0] ?? "?").toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-medium">{r.customerName}</p>
                            <p className="text-xs text-ink-500">{pick(`${count(r.itemCount)}টি পণ্য`, `${count(r.itemCount)} items`)}</p>
                          </div>
                        </div>
                      </Td>
                      <Td>
                        <StatusBadge label={tx(s.label)} tone={s.tone} />
                      </Td>
                      <Td>
                        <StatusBadge label={tx(p.label)} tone={p.tone} />
                      </Td>
                      <Td className="text-right font-semibold tabular-nums">{taka(r.total)}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>

        <Card title={pick("সেরা বিক্রিত পণ্য", "Top sellers")} description={periodText}>
          {top.error ? (
            <ErrorState error={top.error} onRetry={top.reload} />
          ) : !top.data ? (
            <LoadingState />
          ) : top.data.items.length === 0 ? (
            <EmptyState title={pick("এই সময়ে কোনো বিক্রি নেই", "No sales in this period")} />
          ) : (
            <ol className="space-y-3">
              {top.data.items.map((i, idx) => (
                <li key={i.productId ?? i.slug} className="flex items-center gap-3 text-sm">
                  <span className="relative size-11 shrink-0 overflow-hidden rounded-xl bg-ink-100 ring-1 ring-ink-200/60">
                    {i.imageUrl ? <Image src={i.imageUrl} alt="" fill unoptimized sizes="44px" className="object-cover" /> : <Package className="m-3 size-5 text-ink-400" aria-hidden />}
                    <span className="absolute -top-0.5 -left-0.5 grid size-5 place-items-center rounded-br-lg bg-ink-900 text-[10px] font-bold text-white">{count(idx + 1)}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    {i.productId && can(user, "products:read") ? (
                      <Link href={`/admin/products/${i.productId}`} className="block truncate font-medium text-ink-900 hover:text-brand-700 hover:underline">
                        {i.name}
                      </Link>
                    ) : (
                      <p className="truncate font-medium text-ink-900">{i.name}</p>
                    )}
                    <p className="text-xs text-ink-500">{pick(`${count(i.unitsSold)}টি বিক্রি · ${count(i.orders)}টি অর্ডার`, `${count(i.unitsSold)} sold · ${count(i.orders)} orders`)}</p>
                  </div>
                  <span className="shrink-0 font-semibold text-ink-900 tabular-nums">{taka(i.revenue)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <p className="flex items-start gap-2 text-xs text-ink-500">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        {pick(
          "আয়ের হিসাব: বাতিল/ফেরত নয় এমন অর্ডার যেগুলোর পেমেন্ট পরিশোধিত (বা আংশিক ফেরত), এবং ডেলিভারি সম্পন্ন ক্যাশ অন ডেলিভারি অর্ডার; সফল রিফান্ড বাদ দিয়ে। পরিবর্তনের হার আগের সমান সময়ের সাথে তুলনা। সময়: বাংলাদেশ।",
          "Revenue: orders that are not cancelled or returned and are paid (or partly refunded), plus delivered cash-on-delivery orders, minus successful refunds. Change compares with the same-length period before. Time zone: Bangladesh.",
        )}
      </p>
    </div>
  );
}
