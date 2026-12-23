"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { count, dateTime, PRODUCT_STATUS, statusOf, taka } from "@/lib/admin/format";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import { useCan } from "../admin-context";
import { RequirePermission } from "../require-permission";
import { Card, FilterSelect, PageHeader, Pagination, QueryBoundary, SearchBox, StatusBadge, Table, Td, Th, Toolbar } from "../ui";
import { categoryOptions, type AdminCategory, type AdminProduct } from "./types";
import { useDebounced } from "@/lib/admin/use-debounced";

const PAGE_SIZE = 20;

function ProductsList() {
  const canWrite = useCan("products:write");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [view, setView] = useState<"live" | "deleted">("live");
  const [sort, setSort] = useState("-updatedAt");
  const [page, setPage] = useState(1);
  const debouncedQ = useDebounced(q);

  const categories = useApiQuery<{ items: AdminCategory[] }>("/admin/categories");
  const list = useApiQuery<Page<AdminProduct>>("/admin/products", {
    q: debouncedQ.trim() || undefined,
    status: status || undefined,
    categoryId: categoryId || undefined,
    deleted: view === "deleted" ? true : undefined,
    sort,
    page,
    pageSize: PAGE_SIZE,
  });

  const resetPage = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  const data = list.data;
  return (
    <>
      <PageHeader
        title="পণ্য"
        description={data ? `মোট ${count(data.total)}টি পণ্য` : undefined}
        actions={
          canWrite ? (
            <Button render={<Link href="/admin/products/new" />}>
              <Plus aria-hidden /> নতুন পণ্য
            </Button>
          ) : null
        }
      />
      <Card>
        <Toolbar>
          <SearchBox value={q} onChange={resetPage(setQ)} placeholder="নাম, স্লাগ বা SKU দিয়ে খুঁজুন" label="পণ্য খুঁজুন" />
          <FilterSelect
            label="অবস্থা"
            value={status}
            onChange={resetPage(setStatus)}
            options={[{ value: "", label: "সব" }, ...Object.entries(PRODUCT_STATUS).map(([value, s]) => ({ value, label: s.label }))]}
          />
          <FilterSelect
            label="ক্যাটাগরি"
            value={categoryId}
            onChange={resetPage(setCategoryId)}
            options={[{ value: "", label: "সব" }, ...categoryOptions(categories.data?.items ?? [])]}
          />
          <FilterSelect
            label="সাজান"
            value={sort}
            onChange={resetPage(setSort)}
            options={[
              { value: "-updatedAt", label: "সর্বশেষ হালনাগাদ" },
              { value: "-createdAt", label: "নতুন আগে" },
              { value: "name", label: "নাম (অ-ঔ)" },
              { value: "price", label: "দাম (কম থেকে বেশি)" },
              { value: "-price", label: "দাম (বেশি থেকে কম)" },
              { value: "stock", label: "স্টক (কম আগে)" },
              { value: "-soldCount", label: "বেশি বিক্রিত" },
            ]}
          />
          <FilterSelect
            label="দেখান"
            value={view}
            onChange={(v) => resetPage(setView)(v as "live" | "deleted")}
            options={[
              { value: "live", label: "চালু পণ্য" },
              { value: "deleted", label: "মুছে ফেলা পণ্য" },
            ]}
          />
        </Toolbar>
        <QueryBoundary
          loading={list.loading}
          error={list.error}
          empty={data ? data.items.length === 0 : undefined}
          onRetry={list.reload}
          emptyTitle={debouncedQ || status || categoryId ? "এই ফিল্টারে কোনো পণ্য নেই" : view === "deleted" ? "মুছে ফেলা কোনো পণ্য নেই" : "এখনো কোনো পণ্য যোগ করা হয়নি"}
          emptyAction={
            canWrite && view === "live" && !debouncedQ ? (
              <Button render={<Link href="/admin/products/new" />} variant="outline">
                <Plus aria-hidden /> প্রথম পণ্য যোগ করুন
              </Button>
            ) : undefined
          }
        >
          {data ? (
            <>
              <Table label="পণ্যের তালিকা">
                <thead>
                  <tr>
                    <Th className="w-14">
                      <span className="sr-only">ছবি</span>
                    </Th>
                    <Th>পণ্য</Th>
                    <Th>ক্যাটাগরি</Th>
                    <Th className="text-right">দাম</Th>
                    <Th className="text-right">স্টক</Th>
                    <Th>অবস্থা</Th>
                    <Th>হালনাগাদ</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((p) => {
                    const s = statusOf(PRODUCT_STATUS, p.status);
                    const img = p.images[0]?.url;
                    return (
                      <tr key={p.id} className="hover:bg-ink-50">
                        <Td>
                          <div className="relative size-10 overflow-hidden rounded-md bg-ink-100">
                            {img ? <Image src={img} alt="" fill unoptimized sizes="40px" className="object-cover" /> : null}
                          </div>
                        </Td>
                        <Td>
                          <Link href={`/admin/products/${p.id}`} className="font-medium text-brand-700 hover:underline">
                            {p.name}
                          </Link>
                          <p className="text-xs text-ink-500">
                            {p.sku ?? p.slug}
                            {p.variants.length > 0 ? ` · ${count(p.variants.filter((v) => v.isActive).length)}টি ভ্যারিয়েন্ট` : ""}
                          </p>
                        </Td>
                        <Td>{p.category?.name ?? "—"}</Td>
                        <Td className="text-right tabular-nums">{p.price === null ? "—" : taka(p.price)}</Td>
                        <Td className="text-right tabular-nums">
                          {p.isLowStock ? <StatusBadge tone={p.stock === 0 ? "danger" : "warning"} label={count(p.stock)} /> : count(p.stock)}
                        </Td>
                        <Td>
                          <StatusBadge {...s} />
                          {p.isFeatured ? <span className="ml-1 text-xs text-ink-500">· বিশেষ</span> : null}
                        </Td>
                        <Td className="whitespace-nowrap text-ink-600">{dateTime(p.updatedAt)}</Td>
                      </tr>
                    );
                  })}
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

export function ProductsListScreen() {
  return (
    <RequirePermission anyOf={["products:read"]}>
      <ProductsList />
    </RequirePermission>
  );
}
