"use client";

import { useState } from "react";
import Link from "next/link";
import { count, dateTime } from "@/lib/admin/format";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import type { StockAlertRow } from "@/lib/admin/v2";
import { FilterSelect, Pagination, QueryBoundary, StatusBadge, Table, Td, Th, Toolbar } from "../ui";

const STATUS_LABEL: Record<StockAlertRow["status"], { label: string; tone: "warning" | "success" }> = {
  PENDING: { label: "অপেক্ষমাণ", tone: "warning" },
  NOTIFIED: { label: "জানানো হয়েছে", tone: "success" },
};

/** Back-in-stock subscriptions (feature v2 #16). Read-only: alerts are sent automatically when stock returns. */
export function StockAlertsTab() {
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
          label="অবস্থা"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={[
            { value: "", label: "সব" },
            { value: "PENDING", label: "অপেক্ষমাণ" },
            { value: "NOTIFIED", label: "জানানো হয়েছে" },
          ]}
        />
        <p className="text-sm text-ink-600 sm:ml-auto">স্টকে ফিরলে স্বয়ংক্রিয়ভাবে ইমেইল যায়। এখান থেকে কিছু পাঠাতে হয় না।</p>
      </Toolbar>
      <QueryBoundary
        loading={loading}
        error={error}
        empty={data ? data.items.length === 0 : undefined}
        onRetry={reload}
        emptyTitle={status ? "এই অবস্থায় কোনো অ্যালার্ট নেই" : "এখনো কোনো স্টক অ্যালার্ট নেই"}
      >
        {data ? (
          <>
            <Table label="স্টক অ্যালার্টের তালিকা">
              <thead>
                <tr>
                  <Th>পণ্য</Th>
                  <Th>ভ্যারিয়েন্ট</Th>
                  <Th>ইমেইল</Th>
                  <Th>অবস্থা</Th>
                  <Th className="text-right">বর্তমান স্টক</Th>
                  <Th>নিবন্ধন</Th>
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
                      <StatusBadge {...STATUS_LABEL[a.status]} />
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
