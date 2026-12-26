"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { ORDER_STATUS, PAYMENT_STATUS, USER_STATUS } from "@/lib/admin/format";
import type { CustomerDetail, CustomerListItem } from "@/lib/admin/sales-types";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import { useDebounced } from "@/lib/admin/use-debounced";
import { toast } from "@/lib/toast";
import { useAdminI18n } from "../admin-i18n";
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
  const { pick, count, dateOnly, dateTime, status: badge } = useAdminI18n();

  return (
    <>
      <PageHeader
        title={pick("গ্রাহক", "Customers")}
        description={data ? pick(`মোট ${count(data.total)} জন`, `${count(data.total)} customers`) : undefined}
      />
      <Card>
        <Toolbar>
          <SearchBox
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder={pick("নাম, ইমেইল বা ফোন", "Name, email or phone")}
            label={pick("গ্রাহক খুঁজুন", "Search customers")}
          />
          <FilterSelect
            label={pick("অবস্থা", "Status")}
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={[
              { value: "", label: pick("সব", "All") },
              { value: "ACTIVE", label: pick("সক্রিয়", "Active") },
              { value: "SUSPENDED", label: pick("স্থগিত", "Suspended") },
            ]}
          />
          <FilterSelect
            label={pick("সাজান", "Sort")}
            value={sort}
            onChange={setSort}
            options={[
              { value: "-createdAt", label: pick("নতুন আগে", "Newest first") },
              { value: "createdAt", label: pick("পুরনো আগে", "Oldest first") },
              { value: "fullName", label: pick("নাম (ক-হ)", "Name (A–Z)") },
              { value: "email", label: pick("ইমেইল", "Email") },
            ]}
          />
        </Toolbar>
        <QueryBoundary
          loading={loading}
          error={error}
          empty={data ? data.items.length === 0 : undefined}
          onRetry={reload}
          emptyTitle={
            filtered
              ? pick("এই ফিল্টারে কোনো গ্রাহক নেই", "No customers match this filter")
              : pick("এখনো কোনো গ্রাহক নিবন্ধন করেননি", "No customers have registered yet")
          }
        >
          {data ? (
            <>
              <Table label={pick("গ্রাহকের তালিকা", "Customers list")}>
                <thead>
                  <tr>
                    <Th>{pick("নাম", "Name")}</Th>
                    <Th>{pick("যোগাযোগ", "Contact")}</Th>
                    <Th>{pick("অবস্থা", "Status")}</Th>
                    <Th className="text-right">{pick("অর্ডার", "Orders")}</Th>
                    <Th>{pick("নিবন্ধন", "Registered")}</Th>
                    <Th>{pick("সর্বশেষ লগইন", "Last login")}</Th>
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
                          {c.emailVerified ? "" : pick(" · ইমেইল যাচাই হয়নি", " · email not verified")}
                        </p>
                      </Td>
                      <Td>
                        <StatusBadge {...badge(USER_STATUS, c.status)} />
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
  const { pick, count, taka, dateTime, status: badge } = useAdminI18n();

  const back = (
    <Link href="/admin/customers" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900">
      <ArrowLeft className="size-4" aria-hidden /> {pick("সব গ্রাহক", "All customers")}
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
        description={<StatusBadge {...badge(USER_STATUS, c.status)} />}
        actions={
          canWrite && (c.status === "ACTIVE" || c.status === "SUSPENDED") ? (
            <Button variant={suspending ? "destructive" : "default"} onClick={() => setConfirm(true)}>
              {suspending ? pick("অ্যাকাউন্ট স্থগিত করুন", "Suspend account") : pick("অ্যাকাউন্ট সক্রিয় করুন", "Activate account")}
            </Button>
          ) : null
        }
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5">
          <Card title={pick("তথ্য", "Details")}>
            <DefinitionList
              items={[
                {
                  label: pick("ইমেইল", "Email"),
                  value: `${c.email}${c.emailVerified ? pick(" (যাচাইকৃত)", " (verified)") : pick(" (যাচাই হয়নি)", " (not verified)")}`,
                },
                { label: pick("ফোন", "Phone"), value: c.phone ?? "—" },
                { label: pick("রোল", "Role"), value: c.roles.join(", ") || "—" },
                { label: pick("মোট অর্ডার", "Total orders"), value: count(c.orderCount) },
                { label: pick("নিবন্ধন", "Registered"), value: dateTime(c.createdAt) },
                { label: pick("সর্বশেষ লগইন", "Last login"), value: dateTime(c.lastLoginAt) },
              ]}
            />
          </Card>
          <Card title={pick("ঠিকানা", "Addresses")}>
            {c.addresses.length === 0 ? (
              <p className="text-sm text-ink-500">{pick("কোনো ঠিকানা সংরক্ষিত নেই।", "No saved addresses.")}</p>
            ) : (
              <ul className="flex flex-col gap-3 text-sm">
                {c.addresses.map((a) => (
                  <li key={a.id} className="rounded-lg border border-border p-3">
                    <p className="font-medium">
                      {a.label}
                      {a.isDefault ? <span className="ml-2 text-xs text-brand-700">{pick("ডিফল্ট", "Default")}</span> : null}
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
        <Card title={pick("অর্ডারের ইতিহাস", "Order history")} className="lg:col-span-2">
          {c.recentOrders.length === 0 ? (
            <EmptyState title={pick("এই গ্রাহকের কোনো অর্ডার নেই", "This customer has no orders")} />
          ) : (
            <Table label={pick("গ্রাহকের অর্ডার", "Customer orders")}>
              <thead>
                <tr>
                  <Th>{pick("অর্ডার", "Order")}</Th>
                  <Th>{pick("তারিখ", "Date")}</Th>
                  <Th>{pick("অবস্থা", "Status")}</Th>
                  <Th>{pick("পেমেন্ট", "Payment")}</Th>
                  <Th className="text-right">{pick("মোট", "Total")}</Th>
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
                      <StatusBadge {...badge(ORDER_STATUS, o.status)} />
                    </Td>
                    <Td>
                      <StatusBadge {...badge(PAYMENT_STATUS, o.paymentStatus)} />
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
                {pick(`সব ${count(c.orderCount)}টি অর্ডার দেখুন`, `View all ${count(c.orderCount)} orders`)}
              </Link>
            </p>
          ) : null}
        </Card>
      </div>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        destructive={suspending}
        title={suspending ? pick("অ্যাকাউন্ট স্থগিত করবেন?", "Suspend this account?") : pick("অ্যাকাউন্ট সক্রিয় করবেন?", "Activate this account?")}
        description={
          suspending
            ? pick(
                `${c.fullName} আর লগইন করতে পারবেন না এবং তাঁর সব সক্রিয় সেশন বন্ধ হয়ে যাবে। পরে আবার সক্রিয় করা যাবে।`,
                `${c.fullName} will no longer be able to log in, and all their active sessions will end. You can reactivate the account later.`,
              )
            : pick(`${c.fullName} আবার লগইন ও অর্ডার করতে পারবেন।`, `${c.fullName} will be able to log in and order again.`)
        }
        confirmLabel={suspending ? pick("স্থগিত করুন", "Suspend") : pick("সক্রিয় করুন", "Activate")}
        onConfirm={async () => {
          await apiFetch(`/admin/customers/${encodeURIComponent(c.id)}/status`, {
            method: "PATCH",
            json: { status: nextStatus, reason: reason.trim() || undefined },
          });
          toast.success(suspending ? pick("অ্যাকাউন্ট স্থগিত হয়েছে।", "Account suspended.") : pick("অ্যাকাউন্ট সক্রিয় হয়েছে।", "Account activated."));
          setReason("");
          reload();
        }}
      >
        <TextAreaField
          label={pick("কারণ (অডিট লগে সংরক্ষিত হবে)", "Reason (saved in the audit log)")}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          rows={2}
        />
      </ConfirmDialog>
    </>
  );
}
