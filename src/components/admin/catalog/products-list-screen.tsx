"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PRODUCT_STATUS } from "@/lib/admin/format";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import { useAdminI18n } from "../admin-i18n";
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
  const { pick, tx, count, taka, dateTime, status: badge } = useAdminI18n();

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
        title={pick("পণ্য", "Products")}
        description={data ? pick(`মোট ${count(data.total)}টি পণ্য`, `${count(data.total)} products`) : undefined}
        actions={
          canWrite ? (
            <Button render={<Link href="/admin/products/new" />}>
              <Plus aria-hidden /> {pick("নতুন পণ্য", "New product")}
            </Button>
          ) : null
        }
      />
      <Card>
        <Toolbar>
          <SearchBox
            value={q}
            onChange={resetPage(setQ)}
            placeholder={pick("নাম, স্লাগ বা SKU দিয়ে খুঁজুন", "Search by name, slug or SKU")}
            label={pick("পণ্য খুঁজুন", "Search products")}
          />
          <FilterSelect
            label={pick("অবস্থা", "Status")}
            value={status}
            onChange={resetPage(setStatus)}
            options={[{ value: "", label: pick("সব", "All") }, ...Object.entries(PRODUCT_STATUS).map(([value, s]) => ({ value, label: tx(s.label) }))]}
          />
          <FilterSelect
            label={pick("ক্যাটাগরি", "Category")}
            value={categoryId}
            onChange={resetPage(setCategoryId)}
            options={[
              { value: "", label: pick("সব", "All") },
              ...categoryOptions(categories.data?.items ?? [], undefined, pick(" (নিষ্ক্রিয়)", " (inactive)")),
            ]}
          />
          <FilterSelect
            label={pick("সাজান", "Sort")}
            value={sort}
            onChange={resetPage(setSort)}
            options={[
              { value: "-updatedAt", label: pick("সর্বশেষ হালনাগাদ", "Recently updated") },
              { value: "-createdAt", label: pick("নতুন আগে", "Newest first") },
              { value: "name", label: pick("নাম (অ-ঔ)", "Name (A–Z)") },
              { value: "price", label: pick("দাম (কম থেকে বেশি)", "Price (low to high)") },
              { value: "-price", label: pick("দাম (বেশি থেকে কম)", "Price (high to low)") },
              { value: "stock", label: pick("স্টক (কম আগে)", "Stock (lowest first)") },
              { value: "-soldCount", label: pick("বেশি বিক্রিত", "Best selling") },
            ]}
          />
          <FilterSelect
            label={pick("দেখান", "Show")}
            value={view}
            onChange={(v) => resetPage(setView)(v as "live" | "deleted")}
            options={[
              { value: "live", label: pick("চালু পণ্য", "Active products") },
              { value: "deleted", label: pick("মুছে ফেলা পণ্য", "Deleted products") },
            ]}
          />
        </Toolbar>
        <QueryBoundary
          loading={list.loading}
          error={list.error}
          empty={data ? data.items.length === 0 : undefined}
          onRetry={list.reload}
          emptyTitle={
            debouncedQ || status || categoryId
              ? pick("এই ফিল্টারে কোনো পণ্য নেই", "No products match this filter")
              : view === "deleted"
                ? pick("মুছে ফেলা কোনো পণ্য নেই", "No deleted products")
                : pick("এখনো কোনো পণ্য যোগ করা হয়নি", "No products added yet")
          }
          emptyAction={
            canWrite && view === "live" && !debouncedQ ? (
              <Button render={<Link href="/admin/products/new" />} variant="outline">
                <Plus aria-hidden /> {pick("প্রথম পণ্য যোগ করুন", "Add your first product")}
              </Button>
            ) : undefined
          }
        >
          {data ? (
            <>
              <Table label={pick("পণ্যের তালিকা", "Products list")}>
                <thead>
                  <tr>
                    <Th className="w-14">
                      <span className="sr-only">{pick("ছবি", "Image")}</span>
                    </Th>
                    <Th>{pick("পণ্য", "Product")}</Th>
                    <Th>{pick("ক্যাটাগরি", "Category")}</Th>
                    <Th className="text-right">{pick("দাম", "Price")}</Th>
                    <Th className="text-right">{pick("স্টক", "Stock")}</Th>
                    <Th>{pick("অবস্থা", "Status")}</Th>
                    <Th>{pick("হালনাগাদ", "Updated")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((p) => {
                    const s = badge(PRODUCT_STATUS, p.status);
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
                            {p.variants.length > 0
                              ? pick(` · ${count(p.variants.filter((v) => v.isActive).length)}টি ভ্যারিয়েন্ট`, ` · ${count(p.variants.filter((v) => v.isActive).length)} variants`)
                              : ""}
                          </p>
                        </Td>
                        <Td>{p.category?.name ?? "—"}</Td>
                        <Td className="text-right tabular-nums">{p.price === null ? "—" : taka(p.price)}</Td>
                        <Td className="text-right tabular-nums">
                          {p.isLowStock ? <StatusBadge tone={p.stock === 0 ? "danger" : "warning"} label={count(p.stock)} /> : count(p.stock)}
                        </Td>
                        <Td>
                          <StatusBadge {...s} />
                          {p.isFeatured ? <span className="ml-1 text-xs text-ink-500">{pick("· বিশেষ", "· Featured")}</span> : null}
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
