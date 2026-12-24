"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { count, dateTime, ORDER_STATUS, PAYMENT_PROVIDER, PAYMENT_STATUS, statusOf, taka } from "@/lib/admin/format";
import { dhakaDayEndIso, dhakaDayStartIso, ORDER_STATUSES, PAYMENT_STATUSES, type AdminOrderListItem } from "@/lib/admin/sales-types";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import { useDebounced } from "@/lib/admin/use-debounced";
import { riskFlagsOf } from "@/lib/admin/v2";
import { RequirePermission } from "../require-permission";
import { Card, FilterSelect, PageHeader, Pagination, QueryBoundary, SearchBox, StatusBadge, Table, Td, Th, Toolbar } from "../ui";

const PAGE_SIZE = 20;

function initial(value: string | null, allowed: readonly string[]): string {
  return value && allowed.includes(value) ? value : "";
}

export function OrdersListScreen() {
  return (
    <RequirePermission anyOf={["orders:read"]}>
      <OrdersList />
    </RequirePermission>
  );
}

function OrdersList() {
  const params = useSearchParams();
  const [status, setStatus] = useState(() => initial(params.get("status"), ORDER_STATUSES));
  const [paymentStatus, setPaymentStatus] = useState(() => initial(params.get("paymentStatus"), PAYMENT_STATUSES));
  const [q, setQ] = useState(() => params.get("q") ?? "");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const debouncedQ = useDebounced(q);
  const rangeInvalid = Boolean(from && to && from > to);
  const { data, error, loading, reload } = useApiQuery<Page<AdminOrderListItem>>("/admin/orders", {
    status,
    paymentStatus,
    q: debouncedQ.trim(),
    from: from ? dhakaDayStartIso(from) : undefined,
    to: to && !rangeInvalid ? dhakaDayEndIso(to) : undefined,
    page,
    pageSize: PAGE_SIZE,
  });

  const reset = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };
  const filtered = Boolean(status || paymentStatus || q || from || to);

  return (
    <>
      <PageHeader title="অর্ডার" description={data ? `মোট ${count(data.total)}টি অর্ডার` : undefined} />
      <Card>
        <Toolbar>
          <SearchBox value={q} onChange={reset(setQ)} placeholder="অর্ডার নম্বর, নাম, ইমেইল বা ফোন" label="অর্ডার খুঁজুন" />
          <FilterSelect
            label="অবস্থা"
            value={status}
            onChange={reset(setStatus)}
            options={[{ value: "", label: "সব" }, ...ORDER_STATUSES.map((s) => ({ value: s, label: statusOf(ORDER_STATUS, s).label }))]}
          />
          <FilterSelect
            label="পেমেন্ট"
            value={paymentStatus}
            onChange={reset(setPaymentStatus)}
            options={[{ value: "", label: "সব" }, ...PAYMENT_STATUSES.map((s) => ({ value: s, label: statusOf(PAYMENT_STATUS, s).label }))]}
          />
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-600">
            <label htmlFor="orders-from">থেকে</label>
            <input id="orders-from" type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} className="rounded-lg border border-input bg-white px-2 py-1.5 text-sm" />
            <label htmlFor="orders-to">পর্যন্ত</label>
            <input
              id="orders-to"
              type="date"
              value={to}
              onChange={(e) => reset(setTo)(e.target.value)}
              aria-invalid={rangeInvalid || undefined}
              aria-describedby={rangeInvalid ? "orders-range-error" : undefined}
              className="rounded-lg border border-input bg-white px-2 py-1.5 text-sm aria-invalid:border-destructive"
            />
          </div>
          {filtered ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setStatus("");
                setPaymentStatus("");
                setQ("");
                setFrom("");
                setTo("");
                setPage(1);
              }}
            >
              ফিল্টার মুছুন
            </Button>
          ) : null}
        </Toolbar>
        {rangeInvalid ? (
          <p id="orders-range-error" role="alert" className="mb-3 text-xs text-rose-700">
            শেষের তারিখ শুরুর তারিখের পরে হতে হবে।
          </p>
        ) : null}

        <QueryBoundary
          loading={loading}
          error={error}
          empty={data ? data.items.length === 0 : undefined}
          onRetry={reload}
          emptyTitle={filtered ? "এই ফিল্টারে কোনো অর্ডার নেই" : "এখনো কোনো অর্ডার আসেনি"}
        >
          {data ? (
            <>
              <Table label="অর্ডারের তালিকা">
                <thead>
                  <tr>
                    <Th>অর্ডার</Th>
                    <Th>গ্রাহক</Th>
                    <Th>তারিখ</Th>
                    <Th>অবস্থা</Th>
                    <Th>পেমেন্ট</Th>
                    <Th className="text-right">পণ্য</Th>
                    <Th className="text-right">মোট</Th>
                  </tr>
                </thead>
                <tbody aria-busy={loading || undefined}>
                  {data.items.map((o) => (
                    <tr key={o.id} className="hover:bg-ink-50">
                      <Td>
                        <Link href={`/admin/orders/${encodeURIComponent(o.orderNumber)}`} className="font-medium text-brand-700 hover:underline">
                          {o.orderNumber}
                        </Link>
                      </Td>
                      <Td>
                        <p className="font-medium">{o.customerName}</p>
                        <p className="text-xs text-ink-500">
                          {o.customerPhone}
                          {o.isGuest ? " · অতিথি" : ""}
                        </p>
                        {riskFlagsOf(o).length > 0 ? (
                          <p className="mt-1">
                            <StatusBadge tone="warning" label={`সতর্কতা: ${count(riskFlagsOf(o).length)}`} />
                          </p>
                        ) : null}
                      </Td>
                      <Td className="whitespace-nowrap">{dateTime(o.placedAt)}</Td>
                      <Td>
                        <StatusBadge {...statusOf(ORDER_STATUS, o.status)} />
                      </Td>
                      <Td>
                        <StatusBadge {...statusOf(PAYMENT_STATUS, o.paymentStatus)} />
                        <p className="mt-0.5 text-xs text-ink-500">{PAYMENT_PROVIDER[o.paymentProvider] ?? o.paymentProvider}</p>
                      </Td>
                      <Td className="text-right tabular-nums">{count(o.itemCount)}</Td>
                      <Td className="text-right tabular-nums">{taka(o.total)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
            </>
          ) : null}
        </QueryBoundary>
      </Card>
    </>
  );
}
