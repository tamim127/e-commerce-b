"use client";

import { useState } from "react";
import Link from "next/link";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import type { StockAlertRow } from "@/lib/admin/v2";
import { useAdminI18n } from "../admin-i18n";
import { FilterSelect, Pagination, QueryBoundary, StatusBadge, Table, Td, Th, Toolbar } from "../ui";

const STATUS_TONE: Record<StockAlertRow["status"], "warning" | "success"> = {
  PENDING: "warning",
  NOTIFIED: "success",
};

/** Back-in-stock subscriptions (feature v2 #16). Read-only: alerts are sent automatically when stock returns. */
export function StockAlertsTab() {
  const { pick, count, dateTime } = useAdminI18n();
  const STATUS_LABEL: Record<StockAlertRow["status"], string> = {
    PENDING: pick("অপেক্ষমাণ", "Pending"),
    NOTIFIED: pick("জানানো হয়েছে", "Notified"),
  };
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApiQuery<Page<StockAlertRow>>("/admin/stock-alerts", {
    status: status || undefined,
    page,
    pageSize: 20,
  });

  return (
    <>
      <Toolbar>
        <FilterSelect
          label={pick("অবস্থা", "Status")}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={[
            { value: "", label: pick("সব", "All") },
            { value: "PENDING", label: STATUS_LABEL.PENDING },
            { value: "NOTIFIED", label: STATUS_LABEL.NOTIFIED },
          ]}
        />
        <p className="text-sm text-ink-600 sm:ml-auto">
          {pick("স্টকে ফিরলে স্বয়ংক্রিয়ভাবে ইমেইল যায়। এখান থেকে কিছু পাঠাতে হয় না।", "An email is sent automatically when stock returns. Nothing needs to be sent from here.")}
        </p>
      </Toolbar>
      <QueryBoundary
        loading={loading}
        error={error}
        empty={data ? data.items.length === 0 : undefined}
        onRetry={reload}
        emptyTitle={
          status
            ? pick("এই অবস্থায় কোনো অ্যালার্ট নেই", "No alerts with this status")
            : pick("এখনো কোনো স্টক অ্যালার্ট নেই", "No stock alerts yet")
        }
      >
        {data ? (
          <>
            <Table label={pick("স্টক অ্যালার্টের তালিকা", "Stock alerts list")}>
              <thead>
                <tr>
                  <Th>{pick("পণ্য", "Product")}</Th>
                  <Th>{pick("ভ্যারিয়েন্ট", "Variant")}</Th>
                  <Th>{pick("ইমেইল", "Email")}</Th>
                  <Th>{pick("অবস্থা", "Status")}</Th>
                  <Th className="text-right">{pick("বর্তমান স্টক", "Current stock")}</Th>
                  <Th>{pick("নিবন্ধন", "Subscribed")}</Th>
                </tr>
              </thead>
              <tbody aria-busy={loading || undefined}>
                {data.items.map((a) => (
                  <tr key={a.id}>
                    <Td>
                      <Link href={`/admin/products/${a.product.id}`} className="font-medium text-brand-700 hover:underline">
                        {a.product.name}
                      </Link>
                    </Td>
                    <Td className="text-xs">{a.variant ? (a.variant.label ?? a.variant.sku) : "—"}</Td>
                    <Td className="break-all text-xs">{a.email}</Td>
                    <Td>
                      <StatusBadge label={STATUS_LABEL[a.status]} tone={STATUS_TONE[a.status]} />
                      {a.notifiedAt ? <p className="mt-0.5 text-xs text-ink-500">{dateTime(a.notifiedAt)}</p> : null}
                    </Td>
                    <Td className="text-right tabular-nums">{count(a.currentStock)}</Td>
                    <Td className="whitespace-nowrap text-xs">{dateTime(a.createdAt)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : null}
      </QueryBoundary>
    </>
  );
}
