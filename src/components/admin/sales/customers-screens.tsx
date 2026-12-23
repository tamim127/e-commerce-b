"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { count, dateOnly, dateTime, ORDER_STATUS, PAYMENT_STATUS, statusOf, taka, USER_STATUS } from "@/lib/admin/format";
import type { CustomerDetail, CustomerListItem } from "@/lib/admin/sales-types";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import { useDebounced } from "@/lib/admin/use-debounced";
import { toast } from "@/lib/toast";
import { useCan } from "../admin-context";
import { ConfirmDialog } from "../confirm-dialog";
import { RequirePermission } from "../require-permission";
import {
  Card,
  DefinitionList,
  EmptyState,
  ErrorState,
  FilterSelect,
  LoadingState,
  PageHeader,
  Pagination,
  QueryBoundary,
  SearchBox,
  StatusBadge,
  Table,
  Td,
  TextAreaField,
  Th,
  Toolbar,
} from "../ui";

// ---------------- List ----------------

export function CustomersListScreen() {
  return (
    <RequirePermission anyOf={["customers:read"]}>
      <CustomersList />
    </RequirePermission>
  );
}

function CustomersList() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("-createdAt");
  const [page, setPage] = useState(1);
  const debouncedQ = useDebounced(q);
  const { data, error, loading, reload } = useApiQuery<Page<CustomerListItem>>("/admin/customers", { q: debouncedQ.trim(), status, sort, page, pageSize: 20 });
  const filtered = Boolean(q || status);

  return (
    <>
      <PageHeader title="গ্রাহক" description={data ? `মোট ${count(data.total)} জন` : undefined} />
      <Card>
        <Toolbar>
          <SearchBox
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder="নাম, ইমেইল বা ফোন"
            label="গ্রাহক খুঁজুন"
          />
          <FilterSelect
            label="অবস্থা"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={[
              { value: "", label: "সব" },
              { value: "ACTIVE", label: "সক্রিয়" },
              { value: "SUSPENDED", label: "স্থগিত" },
            ]}
          />
          <FilterSelect
            label="সাজান"
            value={sort}
            onChange={setSort}
            options={[
              { value: "-createdAt", label: "নতুন আগে" },
              { value: "createdAt", label: "পুরনো আগে" },
              { value: "fullName", label: "নাম (ক-হ)" },
              { value: "email", label: "ইমেইল" },
            ]}
          />
        </Toolbar>
        <QueryBoundary
          loading={loading}
          error={error}
          empty={data ? data.items.length === 0 : undefined}
          onRetry={reload}
          emptyTitle={filtered ? "এই ফিল্টারে কোনো গ্রাহক নেই" : "এখনো কোনো গ্রাহক নিবন্ধন করেননি"}
        >
          {data ? (
            <>
              <Table label="গ্রাহকের তালিকা">
                <thead>
                  <tr>
                    <Th>নাম</Th>
                    <Th>যোগাযোগ</Th>
                    <Th>অবস্থা</Th>
                    <Th className="text-right">অর্ডার</Th>
                    <Th>নিবন্ধন</Th>
                    <Th>সর্বশেষ লগইন</Th>
                  </tr>
                </thead>
                <tbody aria-busy={loading || undefined}>
                  {data.items.map((c) => (
                    <tr key={c.id} className="hover:bg-ink-50">
                      <Td>
                        <Link href={`/admin/customers/${c.id}`} className="font-medium text-brand-700 hover:underline">
                          {c.fullName}
                        </Link>
                      </Td>
                      <Td>
                        <p>{c.email}</p>
                        <p className="text-xs text-ink-500">
                          {c.phone ?? "—"}
                          {c.emailVerified ? "" : " · ইমেইল যাচাই হয়নি"}
                        </p>
                      </Td>
                      <Td>
                        <StatusBadge {...statusOf(USER_STATUS, c.status)} />
                      </Td>
                      <Td className="text-right tabular-nums">{count(c.orderCount)}</Td>
                      <Td className="whitespace-nowrap">{dateOnly(c.createdAt)}</Td>
                      <Td className="whitespace-nowrap">{dateTime(c.lastLoginAt)}</Td>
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

// ---------------- Detail ----------------

export function CustomerDetailScreen() {
  return (
    <RequirePermission anyOf={["customers:read"]}>
      <CustomerDetailView />
    </RequirePermission>
  );
}

function CustomerDetailView() {
  const { id } = useParams<{ id: string }>();
  const { data: c, error, reload } = useApiQuery<CustomerDetail>(id ? `/admin/customers/${encodeURIComponent(id)}` : null);
  const canWrite = useCan("customers:write");
  const canOrders = useCan("orders:read");
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState("");

  const back = (
    <Link href="/admin/customers" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900">
      <ArrowLeft className="size-4" aria-hidden /> সব গ্রাহক
    </Link>
  );
  if (error) {
    return (
      <>
        {back}
        <Card>
          <ErrorState error={error} onRetry={reload} />
        </Card>
      </>
    );
  }
  if (!c || c.id !== id) return <LoadingState />;

  const suspending = c.status === "ACTIVE";
  const nextStatus = suspending ? "SUSPENDED" : "ACTIVE";

  return (
    <>
      {back}
      <PageHeader
        title={c.fullName}
        description={<StatusBadge {...statusOf(USER_STATUS, c.status)} />}
        actions={
          canWrite && (c.status === "ACTIVE" || c.status === "SUSPENDED") ? (
            <Button variant={suspending ? "destructive" : "default"} onClick={() => setConfirm(true)}>
              {suspending ? "অ্যাকাউন্ট স্থগিত করুন" : "অ্যাকাউন্ট সক্রিয় করুন"}
            </Button>
          ) : null
        }
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5">
          <Card title="তথ্য">
            <DefinitionList
              items={[
                { label: "ইমেইল", value: `${c.email}${c.emailVerified ? " (যাচাইকৃত)" : " (যাচাই হয়নি)"}` },
                { label: "ফোন", value: c.phone ?? "—" },
                { label: "রোল", value: c.roles.join(", ") || "—" },
                { label: "মোট অর্ডার", value: count(c.orderCount) },
                { label: "নিবন্ধন", value: dateTime(c.createdAt) },
                { label: "সর্বশেষ লগইন", value: dateTime(c.lastLoginAt) },
              ]}
            />
          </Card>
          <Card title="ঠিকানা">
            {c.addresses.length === 0 ? (
              <p className="text-sm text-ink-500">কোনো ঠিকানা সংরক্ষিত নেই।</p>
            ) : (
              <ul className="flex flex-col gap-3 text-sm">
                {c.addresses.map((a) => (
                  <li key={a.id} className="rounded-lg border border-border p-3">
                    <p className="font-medium">
                      {a.label}
                      {a.isDefault ? <span className="ml-2 text-xs text-brand-700">ডিফল্ট</span> : null}
                    </p>
                    <p className="text-ink-700">
                      {a.fullName}, {a.phone}
                    </p>
                    <p className="text-ink-600">{[a.addressLine, a.upazila, a.district, a.division].filter(Boolean).join(", ")}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card title="অর্ডারের ইতিহাস" className="lg:col-span-2">
          {c.recentOrders.length === 0 ? (
            <EmptyState title="এই গ্রাহকের কোনো অর্ডার নেই" />
          ) : (
            <Table label="গ্রাহকের অর্ডার">
              <thead>
                <tr>
                  <Th>অর্ডার</Th>
                  <Th>তারিখ</Th>
                  <Th>অবস্থা</Th>
                  <Th>পেমেন্ট</Th>
                  <Th className="text-right">মোট</Th>
                </tr>
              </thead>
              <tbody>
                {c.recentOrders.map((o) => (
                  <tr key={o.orderNumber}>
                    <Td>
                      {canOrders ? (
                        <Link href={`/admin/orders/${encodeURIComponent(o.orderNumber)}`} className="font-medium text-brand-700 hover:underline">
                          {o.orderNumber}
                        </Link>
                      ) : (
                        o.orderNumber
                      )}
                    </Td>
                    <Td className="whitespace-nowrap">{dateTime(o.createdAt)}</Td>
                    <Td>
                      <StatusBadge {...statusOf(ORDER_STATUS, o.status)} />
                    </Td>
                    <Td>
                      <StatusBadge {...statusOf(PAYMENT_STATUS, o.paymentStatus)} />
                    </Td>
                    <Td className="text-right tabular-nums">{taka(o.grandTotal)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {c.orderCount > c.recentOrders.length && canOrders ? (
            <p className="mt-3 text-sm">
              <Link href={`/admin/orders?q=${encodeURIComponent(c.email)}`} className="text-brand-700 hover:underline">
                সব {count(c.orderCount)}টি অর্ডার দেখুন
              </Link>
            </p>
          ) : null}
        </Card>
      </div>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        destructive={suspending}
        title={suspending ? "অ্যাকাউন্ট স্থগিত করবেন?" : "অ্যাকাউন্ট সক্রিয় করবেন?"}
        description={
          suspending
            ? `${c.fullName} আর লগইন করতে পারবেন না এবং তাঁর সব সক্রিয় সেশন বন্ধ হয়ে যাবে। পরে আবার সক্রিয় করা যাবে।`
            : `${c.fullName} আবার লগইন ও অর্ডার করতে পারবেন।`
        }
        confirmLabel={suspending ? "স্থগিত করুন" : "সক্রিয় করুন"}
        onConfirm={async () => {
          await apiFetch(`/admin/customers/${encodeURIComponent(c.id)}/status`, { method: "PATCH", json: { status: nextStatus, reason: reason.trim() || undefined } });
          toast.success(suspending ? "অ্যাকাউন্ট স্থগিত হয়েছে।" : "অ্যাকাউন্ট সক্রিয় হয়েছে।");
          setReason("");
          reload();
        }}
      >
        <TextAreaField label="কারণ (অডিট লগে সংরক্ষিত হবে)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={2} />
      </ConfirmDialog>
    </>
  );
}
