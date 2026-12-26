"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ORDER_STATUS, PAYMENT_PROVIDER, PAYMENT_STATUS } from "@/lib/admin/format";
import { dhakaDayEndIso, dhakaDayStartIso, ORDER_STATUSES, PAYMENT_STATUSES, type AdminOrderListItem } from "@/lib/admin/sales-types";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import { useDebounced } from "@/lib/admin/use-debounced";
import { riskFlagsOf } from "@/lib/admin/v2";
import { useAdminI18n } from "../admin-i18n";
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
  const [proofOnly, setProofOnly] = useState(() => params.get("proof") === "SUBMITTED");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const { pick, tx, count, taka, dateTime, status: badge } = useAdminI18n();

  const debouncedQ = useDebounced(q);
  const rangeInvalid = Boolean(from && to && from > to);
  const { data, error, loading, reload } = useApiQuery<Page<AdminOrderListItem>>("/admin/orders", {
    status,
    paymentStatus,
    proof: proofOnly ? "SUBMITTED" : undefined,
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
  const filtered = Boolean(status || paymentStatus || q || from || to || proofOnly);

  return (
    <>
      <PageHeader title={pick("অর্ডার", "Orders")} description={data ? pick(`মোট ${count(data.total)}টি অর্ডার`, `${count(data.total)} orders`) : undefined} />
      <Card>
        <Toolbar>
          <SearchBox
            value={q}
            onChange={reset(setQ)}
            placeholder={pick("অর্ডার নম্বর, নাম, ইমেইল বা ফোন", "Order number, name, email or phone")}
            label={pick("অর্ডার খুঁজুন", "Search orders")}
          />
          <FilterSelect
            label={pick("অবস্থা", "Status")}
            value={status}
            onChange={reset(setStatus)}
            options={[{ value: "", label: pick("সব", "All") }, ...ORDER_STATUSES.map((s) => ({ value: s, label: tx(ORDER_STATUS[s]?.label ?? s) }))]}
          />
          <FilterSelect
            label={pick("পেমেন্ট", "Payment")}
            value={paymentStatus}
            onChange={reset(setPaymentStatus)}
            options={[{ value: "", label: pick("সব", "All") }, ...PAYMENT_STATUSES.map((s) => ({ value: s, label: tx(PAYMENT_STATUS[s]?.label ?? s) }))]}
          />
          <button
            type="button"
            aria-pressed={proofOnly}
            onClick={() => {
              setProofOnly((v) => !v);
              setPage(1);
            }}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${proofOnly ? "border-amber-400 bg-amber-50 text-amber-900" : "border-ink-200 bg-white text-ink-700 hover:border-ink-300"}`}
          >
            {pick("TrxID যাচাইয়ের অপেক্ষায়", "Waiting for TrxID check")}
          </button>
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-600">
            <label htmlFor="orders-from">{pick("থেকে", "From")}</label>
            <input
              id="orders-from"
              type="date"
              value={from}
              onChange={(e) => reset(setFrom)(e.target.value)}
              className="rounded-lg border border-input bg-white px-2 py-1.5 text-sm"
            />
            <label htmlFor="orders-to">{pick("পর্যন্ত", "To")}</label>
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
                setProofOnly(false);
                setQ("");
                setFrom("");
                setTo("");
                setPage(1);
              }}
            >
              {pick("ফিল্টার মুছুন", "Clear filters")}
            </Button>
          ) : null}
        </Toolbar>
        {rangeInvalid ? (
          <p id="orders-range-error" role="alert" className="mb-3 text-xs text-rose-700">
            {pick("শেষের তারিখ শুরুর তারিখের পরে হতে হবে।", "The end date must be after the start date.")}
          </p>
        ) : null}

        <QueryBoundary
          loading={loading}
          error={error}
          empty={data ? data.items.length === 0 : undefined}
          onRetry={reload}
          emptyTitle={filtered ? pick("এই ফিল্টারে কোনো অর্ডার নেই", "No orders match this filter") : pick("এখনো কোনো অর্ডার আসেনি", "No orders yet")}
        >
          {data ? (
            <>
              <Table label={pick("অর্ডারের তালিকা", "Orders list")}>
                <thead>
                  <tr>
                    <Th>{pick("অর্ডার", "Order")}</Th>
                    <Th>{pick("গ্রাহক", "Customer")}</Th>
                    <Th>{pick("তারিখ", "Date")}</Th>
                    <Th>{pick("অবস্থা", "Status")}</Th>
                    <Th>{pick("পেমেন্ট", "Payment")}</Th>
                    <Th className="text-right">{pick("পণ্য", "Items")}</Th>
                    <Th className="text-right">{pick("মোট", "Total")}</Th>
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
                          {o.isGuest ? pick(" · অতিথি", " · Guest") : ""}
                        </p>
                        {riskFlagsOf(o).length > 0 ? (
                          <p className="mt-1">
                            <StatusBadge tone="warning" label={pick(`সতর্কতা: ${count(riskFlagsOf(o).length)}`, `Alerts: ${count(riskFlagsOf(o).length)}`)} />
                          </p>
                        ) : null}
                      </Td>
                      <Td className="whitespace-nowrap">{dateTime(o.placedAt)}</Td>
                      <Td>
                        <StatusBadge {...badge(ORDER_STATUS, o.status)} />
                      </Td>
                      <Td>
                        <StatusBadge {...badge(PAYMENT_STATUS, o.paymentStatus)} />
                        <p className="mt-0.5 text-xs text-ink-500">{tx(PAYMENT_PROVIDER[o.paymentProvider] ?? o.paymentProvider)}</p>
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
