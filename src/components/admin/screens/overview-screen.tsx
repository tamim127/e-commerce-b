"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Inbox, Package, ShoppingBag, Star, Users, Wallet } from "lucide-react";
import { can, homeFor } from "@/lib/admin/permissions";
import { ORDER_STATUS, PAYMENT_STATUS, statusOf } from "@/lib/admin/format";
import { useApiQuery } from "@/lib/admin/use-api";
import { useAdminI18n } from "../admin-i18n";
import { useAdminUser } from "../admin-context";
import { SalesChart, type TrendPoint } from "../sales-chart";
import { Card, EmptyState, ErrorState, FilterSelect, LoadingState, PageHeader, StatusBadge, Table, Td, Th } from "../ui";

interface Revenue {
  gross: number;
  refunded: number;
  net: number;
  orders: number;
}

interface Overview {
  generatedAt: string;
  revenueDefinition: string;
  orders: { total: number; today: number; open: number; pendingPayment: number };
  revenue: { allTime: Revenue; today: Revenue; last30Days: Revenue };
  customers: { total: number; newLast30Days: number };
  products: { total: number; active: number; lowStock: number };
  inbox: { newContactMessages: number; pendingReviews: number };
  recentOrders: { orderNumber: string; customerName: string; total: number; status: string; paymentStatus: string; itemCount: number; placedAt: string }[];
}

interface TopProducts {
  days: number;
  items: { productId: string | null; name: string; slug: string; imageUrl: string | null; unitsSold: number; revenue: number; orders: number }[];
}

interface LowStock {
  total: number;
  items: { productId: string; variantId: string | null; name: string; variantLabel: string | null; sku: string | null; stock: number; threshold: number }[];
}

function Kpi({ icon: Icon, label, value, sub, href }: { icon: typeof Wallet; label: string; value: string; sub?: string; href?: string }) {
  const body = (
    <div className="flex items-start gap-3">
      <span className="rounded-lg bg-brand-50 p-2 text-brand-700">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-ink-500">{label}</p>
        <p className="mt-0.5 text-xl font-semibold text-ink-900 tabular-nums">{value}</p>
        {sub ? <p className="mt-0.5 text-xs text-ink-500">{sub}</p> : null}
      </div>
    </div>
  );
  const cls = "block rounded-xl border border-border bg-white p-4 shadow-card";
  return href ? (
    <Link href={href} className={`${cls} outline-none hover:shadow-card-hover focus-visible:ring-3 focus-visible:ring-ring/50`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function OverviewScreen() {
  const user = useAdminUser();
  const router = useRouter();
  const { pick, tx, count, taka, dateTime } = useAdminI18n();
  const allowed = can(user, "dashboard:read");
  const [days, setDays] = useState("30");

  useEffect(() => {
    if (!allowed) router.replace(homeFor(user));
  }, [allowed, router, user]);

  const overview = useApiQuery<Overview>(allowed ? "/admin/dashboard/overview" : null);
  const trend = useApiQuery<{ points: TrendPoint[]; totals: { orders: number; revenue: number } }>(allowed ? "/admin/dashboard/sales-trend" : null, { days });
  const lowStock = useApiQuery<LowStock>(allowed ? "/admin/dashboard/low-stock" : null, { limit: 8 });
  const top = useApiQuery<TopProducts>(allowed ? "/admin/dashboard/top-products" : null, { days: 30, limit: 5 });

  if (!allowed) return <LoadingState />;

  const o = overview.data;
  return (
    <>
      <PageHeader
        title={pick("ড্যাশবোর্ড", "Dashboard")}
        description={o ? pick(`সর্বশেষ হালনাগাদ: ${dateTime(o.generatedAt)}`, `Last updated: ${dateTime(o.generatedAt)}`) : undefined}
      />

      {overview.error ? (
        <Card>
          <ErrorState error={overview.error} onRetry={overview.reload} />
        </Card>
      ) : !o ? (
        <LoadingState />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi
              icon={Wallet}
              label={pick("নিট আয় (গত ৩০ দিন)", "Net revenue (last 30 days)")}
              value={taka(o.revenue.last30Days.net)}
              sub={pick(`আজ ${taka(o.revenue.today.net)} · মোট ${taka(o.revenue.allTime.net)}`, `Today ${taka(o.revenue.today.net)} · All time ${taka(o.revenue.allTime.net)}`)}
            />
            <Kpi
              icon={ShoppingBag}
              label={pick("অর্ডার", "Orders")}
              value={count(o.orders.total)}
              sub={pick(`আজ ${count(o.orders.today)} · চলমান ${count(o.orders.open)}`, `Today ${count(o.orders.today)} · Open ${count(o.orders.open)}`)}
              href={can(user, "orders:read") ? "/admin/orders" : undefined}
            />
            <Kpi
              icon={Users}
              label={pick("গ্রাহক", "Customers")}
              value={count(o.customers.total)}
              sub={pick(`গত ৩০ দিনে নতুন ${count(o.customers.newLast30Days)}`, `New in last 30 days ${count(o.customers.newLast30Days)}`)}
              href={can(user, "customers:read") ? "/admin/customers" : undefined}
            />
            <Kpi
              icon={Package}
              label={pick("পণ্য", "Products")}
              value={count(o.products.total)}
              sub={pick(`প্রকাশিত ${count(o.products.active)} · কম স্টক ${count(o.products.lowStock)}`, `Published ${count(o.products.active)} · Low stock ${count(o.products.lowStock)}`)}
              href={can(user, "products:read") ? "/admin/products" : undefined}
            />
          </div>
          <p className="mt-2 text-xs text-ink-500">
            {pick(
              "আয়ের হিসাব: বাতিল/ফেরত নয় এমন অর্ডার যেগুলোর পেমেন্ট পরিশোধিত (বা আংশিক ফেরত), এবং ডেলিভারি সম্পন্ন ক্যাশ অন ডেলিভারি অর্ডার; সফল রিফান্ড বাদ দিয়ে। সময়: বাংলাদেশ।",
              "Revenue: orders that are not cancelled or returned and are paid (or partly refunded), plus delivered cash-on-delivery orders, minus successful refunds. Time zone: Bangladesh.",
            )}
          </p>
          {o.inbox.newContactMessages > 0 || o.inbox.pendingReviews > 0 || o.orders.pendingPayment > 0 ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {o.orders.pendingPayment > 0 ? (
                <Link href="/admin/orders?status=PENDING_PAYMENT" className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-sm text-amber-900">
                  <AlertTriangle className="size-4" aria-hidden />{" "}
                  {pick(`পেমেন্টের অপেক্ষায় ${count(o.orders.pendingPayment)}টি অর্ডার`, `${count(o.orders.pendingPayment)} orders awaiting payment`)}
                </Link>
              ) : null}
              {o.inbox.newContactMessages > 0 ? (
                <Link href="/admin/communication" className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-sm text-sky-900">
                  <Inbox className="size-4" aria-hidden /> {pick(`নতুন বার্তা ${count(o.inbox.newContactMessages)}টি`, `${count(o.inbox.newContactMessages)} new messages`)}
                </Link>
              ) : null}
              {o.inbox.pendingReviews > 0 ? (
                <Link href="/admin/communication?tab=reviews" className="inline-flex items-center gap-1.5 rounded-full bg-ink-100 px-3 py-1 text-sm text-ink-800">
                  <Star className="size-4" aria-hidden />{" "}
                  {pick(`অনুমোদনের অপেক্ষায় রিভিউ ${count(o.inbox.pendingReviews)}টি`, `${count(o.inbox.pendingReviews)} reviews awaiting approval`)}
                </Link>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title={pick("বিক্রয়ের ধারা", "Sales trend")}
          actions={
            <FilterSelect
              label={pick("সময়কাল", "Period")}
              value={days}
              onChange={setDays}
              options={[
                { value: "7", label: pick("৭ দিন", "7 days") },
                { value: "14", label: pick("১৪ দিন", "14 days") },
                { value: "30", label: pick("৩০ দিন", "30 days") },
                { value: "90", label: pick("৯০ দিন", "90 days") },
              ]}
            />
          }
        >
          {trend.error ? (
            <ErrorState error={trend.error} onRetry={trend.reload} />
          ) : !trend.data ? (
            <LoadingState />
          ) : (
            <>
              <p className="mb-2 text-sm text-ink-600">
                {pick(
                  `মোট ${count(trend.data.totals.orders)}টি অর্ডার · নিট আয় ${taka(trend.data.totals.revenue)}`,
                  `${count(trend.data.totals.orders)} orders · Net revenue ${taka(trend.data.totals.revenue)}`,
                )}
              </p>
              {trend.data.totals.orders === 0 ? (
                <EmptyState title={pick("এই সময়ে কোনো অর্ডার নেই", "No orders in this period")} />
              ) : (
                <SalesChart points={trend.data.points} />
              )}
            </>
          )}
        </Card>

        <Card
          title={pick("কম স্টক", "Low stock")}
          actions={
            can(user, "inventory:read") ? (
              <Link href="/admin/inventory" className="text-sm text-brand-700 hover:underline">
                {pick("সব দেখুন", "View all")}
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
            <ul className="divide-y divide-border">
              {lowStock.data.items.map((i) => (
                <li key={`${i.productId}-${i.variantId ?? ""}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink-900">{i.name}</p>
                    <p className="truncate text-xs text-ink-500">{[i.variantLabel, i.sku].filter(Boolean).join(" · ") || "—"}</p>
                  </div>
                  <StatusBadge
                    tone={i.stock === 0 ? "danger" : "warning"}
                    label={i.stock === 0 ? pick("স্টক শেষ", "Out of stock") : pick(`${count(i.stock)} বাকি`, `${count(i.stock)} left`)}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2" title={pick("সাম্প্রতিক অর্ডার", "Recent orders")}>
          {!o ? (
            overview.error ? null : <LoadingState />
          ) : o.recentOrders.length === 0 ? (
            <EmptyState title={pick("এখনো কোনো অর্ডার আসেনি", "No orders yet")} />
          ) : (
            <Table label={pick("সাম্প্রতিক অর্ডার", "Recent orders")}>
              <thead>
                <tr>
                  <Th>{pick("অর্ডার", "Order")}</Th>
                  <Th>{pick("গ্রাহক", "Customer")}</Th>
                  <Th>{pick("তারিখ", "Date")}</Th>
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
                          <Link href={`/admin/orders/${encodeURIComponent(r.orderNumber)}`} className="font-medium text-brand-700 hover:underline">
                            {r.orderNumber}
                          </Link>
                        ) : (
                          r.orderNumber
                        )}
                      </Td>
                      <Td>{r.customerName}</Td>
                      <Td className="whitespace-nowrap">{dateTime(r.placedAt)}</Td>
                      <Td>
                        <StatusBadge label={tx(s.label)} tone={s.tone} />
                      </Td>
                      <Td>
                        <StatusBadge label={tx(p.label)} tone={p.tone} />
                      </Td>
                      <Td className="text-right tabular-nums">{taka(r.total)}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>

        <Card title={pick("সেরা বিক্রিত পণ্য (গত ৩০ দিন)", "Top sellers (last 30 days)")}>
          {top.error ? (
            <ErrorState error={top.error} onRetry={top.reload} />
          ) : !top.data ? (
            <LoadingState />
          ) : top.data.items.length === 0 ? (
            <EmptyState title={pick("গত ৩০ দিনে কোনো বিক্রি নেই", "No sales in the last 30 days")} />
          ) : (
            <ol className="divide-y divide-border">
              {top.data.items.map((i, idx) => (
                <li key={i.productId ?? i.slug} className="flex items-center gap-3 py-2 text-sm">
                  <span className="w-5 shrink-0 text-center font-semibold text-ink-500 tabular-nums">{count(idx + 1)}</span>
                  <div className="min-w-0 flex-1">
                    {i.productId && can(user, "products:read") ? (
                      <Link href={`/admin/products/${i.productId}`} className="block truncate font-medium text-ink-900 hover:text-brand-700 hover:underline">
                        {i.name}
                      </Link>
                    ) : (
                      <p className="truncate font-medium text-ink-900">{i.name}</p>
                    )}
                    <p className="text-xs text-ink-500">
                      {pick(`${count(i.unitsSold)}টি বিক্রি · ${count(i.orders)}টি অর্ডার`, `${count(i.unitsSold)} sold · ${count(i.orders)} orders`)}
                    </p>
                  </div>
                  <span className="shrink-0 tabular-nums text-ink-800">{taka(i.revenue)}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-2 text-xs text-ink-500">
            {pick(
              "চলমান ও সম্পন্ন অর্ডার ধরে (বাতিল, ফেরত ও অপরিশোধিত অনলাইন অর্ডার বাদ)।",
              "Counts open and completed orders (excludes cancelled, returned and unpaid online orders).",
            )}
          </p>
        </Card>
      </div>
    </>
  );
}
