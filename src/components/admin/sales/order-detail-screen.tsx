"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { riskFlagsOf } from "@/lib/admin/v2";
import { apiFetch } from "@/lib/api/client";
import { count, dateTime, ORDER_STATUS, PAYMENT_PROVIDER, PAYMENT_STATUS, statusOf, taka } from "@/lib/admin/format";
import { RECONCILE_PERMISSIONS, refundableAmount, type AdminOrderDetail, type OrderAddress } from "@/lib/admin/sales-types";
import { useApiQuery } from "@/lib/admin/use-api";
import { toast } from "@/lib/toast";
import { useCan } from "../admin-context";
import { ConfirmDialog } from "../confirm-dialog";
import { PaymentActions } from "./payment-actions";
import { ShipmentPanel } from "./shipment-panel";
import { RequirePermission } from "../require-permission";
import { Card, CheckboxField, DefinitionList, ErrorState, LoadingState, PageHeader, SelectField, StatusBadge, Table, Td, TextAreaField, TextField, Th } from "../ui";

const PROVIDER_FROM_METHOD: Record<string, string> = { cod: "COD", sandbox: "SANDBOX", card: "STRIPE", sslcommerz: "SSLCOMMERZ", bkash: "BKASH", nagad: "NAGAD" };
const REFUND_STATUS: Record<string, { label: string; tone: "neutral" | "success" | "warning" | "danger" }> = {
  PENDING: { label: "প্রক্রিয়াধীন", tone: "warning" },
  SUCCEEDED: { label: "সম্পন্ন", tone: "success" },
  FAILED: { label: "ব্যর্থ", tone: "danger" },
};

export function OrderDetailScreen() {
  return (
    <RequirePermission anyOf={["orders:read"]}>
      <OrderDetail />
    </RequirePermission>
  );
}

function OrderDetail() {
  const params = useParams<{ orderNumber: string }>();
  const orderNumber = decodeURIComponent(params.orderNumber ?? "");
  const path = `/admin/orders/${encodeURIComponent(orderNumber)}`;
  const { data: order, error, loading, reload } = useApiQuery<AdminOrderDetail>(orderNumber ? path : null);
  const canWrite = useCan("orders:write");
  const canRefund = useCan("orders:refund");
  const canReconcile = useCan(...RECONCILE_PERMISSIONS);

  const back = (
    <Link href="/admin/orders" className="inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900">
      <ArrowLeft className="size-4" aria-hidden /> সব অর্ডার
    </Link>
  );

  if (error) {
    return (
      <>
        <div className="mb-3">{back}</div>
        <Card>
          <ErrorState error={error} onRetry={reload} />
        </Card>
      </>
    );
  }
  if (!order || (loading && order.orderNumber !== orderNumber)) return <LoadingState />;

  return (
    <>
      <div className="mb-3">{back}</div>
      <PageHeader
        title={`অর্ডার ${order.orderNumber}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>{dateTime(order.placedAt)}</span>
            <StatusBadge {...statusOf(ORDER_STATUS, order.status)} />
            <StatusBadge {...statusOf(PAYMENT_STATUS, order.paymentStatus)} />
          </span>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/admin/print/invoice/${encodeURIComponent(order.orderNumber)}`}
              target="_blank"
              rel="noopener"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Printer aria-hidden /> ইনভয়েস প্রিন্ট
            </Link>
            <Link
              href={`/admin/print/label/${encodeURIComponent(order.orderNumber)}`}
              target="_blank"
              rel="noopener"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Printer aria-hidden /> ডেলিভারি লেবেল
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5 lg:col-span-2">
          {riskFlagsOf(order).length > 0 ? (
            <Card title="ঝুঁকির সংকেত">
              <p className="mb-3 text-sm text-ink-600">এগুলো শুধু সতর্কতা। সন্দেহ হলে গ্রাহকের সঙ্গে ফোনে যাচাই করুন।</p>
              <ul className="flex flex-col gap-2">
                {riskFlagsOf(order).map((f) => (
                  <li key={f.code} className="flex items-start gap-2 text-sm">
                    <StatusBadge tone="warning" label="সতর্কতা" />
                    <span>{f.label}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          <Card title="পণ্য">
            <Table label="অর্ডারের পণ্য">
              <thead>
                <tr>
                  <Th>পণ্য</Th>
                  <Th>SKU</Th>
                  <Th className="text-right">দাম</Th>
                  <Th className="text-right">পরিমাণ</Th>
                  <Th className="text-right">মোট</Th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((i) => (
                  <tr key={i.id}>
                    <Td>
                      <p className="font-medium">{i.name}</p>
                      {i.variantLabel ? <p className="text-xs text-ink-500">{i.variantLabel}</p> : null}
                    </Td>
                    <Td className="text-xs">{i.sku ?? "—"}</Td>
                    <Td className="text-right tabular-nums">{taka(i.unitPrice)}</Td>
                    <Td className="text-right tabular-nums">{count(i.quantity)}</Td>
                    <Td className="text-right tabular-nums">{taka(i.lineTotal)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <dl className="mt-4 ml-auto flex max-w-xs flex-col gap-1 text-sm">
              <Row label="সাবটোটাল" value={taka(order.subtotal)} />
              {order.discount > 0 ? <Row label={`ছাড়${order.couponCode ? ` (${order.couponCode})` : ""}`} value={`− ${taka(order.discount)}`} /> : null}
              <Row label={`ডেলিভারি (${order.shippingMethod.name})`} value={taka(order.shipping)} />
              {order.tax > 0 ? <Row label="ভ্যাট/কর" value={taka(order.tax)} /> : null}
              <Row label="সর্বমোট" value={taka(order.total)} strong />
            </dl>
          </Card>

          <Card title="পেমেন্ট">
            {order.payments.length === 0 ? (
              <p className="text-sm text-ink-500">কোনো পেমেন্ট রেকর্ড নেই।</p>
            ) : (
              <Table label="পেমেন্টের তালিকা">
                <thead>
                  <tr>
                    <Th>পদ্ধতি</Th>
                    <Th>অবস্থা</Th>
                    <Th>সময়</Th>
                    <Th className="text-right">পরিমাণ</Th>
                    <Th className="text-right">ফেরত</Th>
                    {canReconcile ? <Th className="text-right">গেটওয়ে</Th> : null}
                  </tr>
                </thead>
                <tbody>
                  {order.payments.map((p) => (
                    <tr key={p.id}>
                      <Td>
                        {PAYMENT_PROVIDER[p.provider] ?? p.provider}
                        {p.attempt > 1 ? <span className="text-xs text-ink-500"> · চেষ্টা {count(p.attempt)}</span> : null}
                      </Td>
                      <Td>
                        <StatusBadge {...statusOf(PAYMENT_STATUS, p.status)} />
                        {p.failureMessage ? <p className="mt-0.5 text-xs text-rose-700">{p.failureMessage}</p> : null}
                      </Td>
                      <Td className="whitespace-nowrap">{dateTime(p.paidAt ?? p.createdAt)}</Td>
                      <Td className="text-right tabular-nums">{taka(p.amount)}</Td>
                      <Td className="text-right tabular-nums">{taka(p.refundedAmount)}</Td>
                      {canReconcile ? (
                        <Td className="text-right">
                          <PaymentActions payment={p} onDone={reload} />
                        </Td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            {order.refunds.length > 0 ? (
              <div className="mt-4">
                <h3 className="mb-2 text-sm font-semibold text-ink-800">রিফান্ড</h3>
                <ul className="divide-y divide-border text-sm">
                  {order.refunds.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div>
                        <p className="font-medium tabular-nums">{taka(r.amount)}</p>
                        <p className="text-xs text-ink-500">
                          {r.reason} · {dateTime(r.createdAt)}
                        </p>
                      </div>
                      <StatusBadge {...(REFUND_STATUS[r.status] ?? { label: r.status, tone: "neutral" as const })} />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>

          <Card title="অবস্থার ইতিহাস">
            {order.timeline.length === 0 ? (
              <p className="text-sm text-ink-500">কোনো ইতিহাস নেই।</p>
            ) : (
              <ol className="relative flex flex-col gap-3 border-l border-border pl-4">
                {order.timeline.map((t, idx) => (
                  <li key={`${t.at}-${idx}`} className="text-sm">
                    <span className="absolute -left-1 mt-1.5 size-2 rounded-full bg-brand-500" aria-hidden />
                    <p className="font-medium text-ink-900">
                      {t.from ? `${statusOf(ORDER_STATUS, t.from).label} → ` : ""}
                      {statusOf(ORDER_STATUS, t.status).label}
                    </p>
                    <p className="text-xs text-ink-500">
                      {dateTime(t.at)}
                      {t.actorId ? " · স্টাফ" : " · সিস্টেম/গ্রাহক"}
                    </p>
                    {t.note ? <p className="mt-0.5 text-ink-700">{t.note}</p> : null}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          {canWrite ? <StatusPanel order={order} path={path} onDone={reload} /> : null}
          <ShipmentPanel
            orderNumber={order.orderNumber}
            orderStatus={order.status}
            paymentMethod={order.paymentMethod}
            paymentStatus={order.paymentStatus}
            total={order.total}
            canWrite={canWrite}
            onOrderChanged={reload}
          />
          {canRefund ? <RefundPanel order={order} path={path} onDone={reload} /> : null}

          <Card title="গ্রাহক">
            <DefinitionList
              items={[
                {
                  label: "নাম",
                  value: order.userId ? (
                    <Link href={`/admin/customers/${order.userId}`} className="text-brand-700 hover:underline">
                      {order.customer.fullName}
                    </Link>
                  ) : (
                    `${order.customer.fullName} (অতিথি)`
                  ),
                },
                { label: "ফোন", value: <a href={`tel:${order.customer.phone}`} className="hover:underline">{order.customer.phone}</a> },
                { label: "ইমেইল", value: order.customer.email },
                { label: "পেমেন্ট পদ্ধতি", value: PAYMENT_PROVIDER[PROVIDER_FROM_METHOD[order.paymentMethod] ?? ""] ?? order.paymentMethod },
              ]}
            />
            {order.note ? (
              <div className="mt-3 rounded-lg bg-ink-50 p-3 text-sm">
                <p className="text-xs text-ink-500">গ্রাহকের নোট</p>
                <p className="text-ink-800">{order.note}</p>
              </div>
            ) : null}
            {order.cancelReason ? (
              <div className="mt-3 rounded-lg bg-rose-50 p-3 text-sm">
                <p className="text-xs text-rose-700">বাতিলের কারণ</p>
                <p className="text-rose-900">{order.cancelReason}</p>
              </div>
            ) : null}
          </Card>
          <Card title="ডেলিভারি ঠিকানা">
            <AddressBlock address={order.shippingAddress} />
          </Card>
          {order.billingAddress ? (
            <Card title="বিলিং ঠিকানা">
              <AddressBlock address={order.billingAddress} />
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "border-t border-border pt-1 font-semibold text-ink-900" : "text-ink-700"}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function AddressBlock({ address }: { address: OrderAddress | null }) {
  if (!address) return <p className="text-sm text-ink-500">ঠিকানা নেই (স্টোর পিকআপ)।</p>;
  return (
    <address className="text-sm leading-6 text-ink-800 not-italic">
      {address.fullName}
      <br />
      {address.addressLine}
      <br />
      {[address.upazila, address.district, address.division].filter(Boolean).join(", ")}
      {address.postalCode ? ` - ${address.postalCode}` : ""}
      <br />
      {address.phone}
      {address.email ? (
        <>
          <br />
          {address.email}
        </>
      ) : null}
    </address>
  );
}

/** Status change through the backend state machine (`allowedTransitions` comes from the API). */
function StatusPanel({ order, path, onDone }: { order: AdminOrderDetail; path: string; onDone: () => void }) {
  // PENDING_PAYMENT -> CONFIRMED is refused by the API: only a verified payment confirms a prepaid order.
  const options = order.allowedTransitions.filter((s) => s !== "CANCELLED" && !(order.status === "PENDING_PAYMENT" && s === "CONFIRMED"));
  const canCancel = order.allowedTransitions.includes("CANCELLED");
  const [next, setNext] = useState("");
  const [note, setNote] = useState("");
  const [restock, setRestock] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const selected = options.includes(next) ? next : "";

  if (options.length === 0 && !canCancel) {
    return (
      <Card title="অবস্থা পরিবর্তন">
        <p className="text-sm text-ink-500">এই অর্ডারের অবস্থা আর পরিবর্তন করা যাবে না।</p>
      </Card>
    );
  }

  return (
    <Card title="অবস্থা পরিবর্তন">
      {options.length > 0 ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (selected) setConfirmStatus(true);
          }}
        >
          <SelectField
            label="নতুন অবস্থা"
            value={selected}
            onChange={(e) => setNext(e.target.value)}
            options={[{ value: "", label: "বেছে নিন" }, ...options.map((s) => ({ value: s, label: statusOf(ORDER_STATUS, s).label }))]}
          />
          {selected === "RETURNED" ? <CheckboxField label="পণ্যগুলো স্টকে ফেরত যোগ করুন" checked={restock} onChange={(e) => setRestock(e.target.checked)} /> : null}
          {selected === "DELIVERED" && order.paymentMethod === "cod" ? (
            <p className="text-xs text-ink-500">ক্যাশ অন ডেলিভারি: ডেলিভারি সম্পন্ন করলে পেমেন্ট &ldquo;পরিশোধিত&rdquo; হিসেবে রেকর্ড হবে।</p>
          ) : null}
          <TextAreaField label="নোট (ঐচ্ছিক)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} />
          <Button type="submit" disabled={!selected}>
            অবস্থা হালনাগাদ করুন
          </Button>
        </form>
      ) : order.status === "PENDING_PAYMENT" ? (
        <p className="text-sm text-ink-500">পেমেন্ট যাচাই হলে অর্ডারটি স্বয়ংক্রিয়ভাবে নিশ্চিত হবে।</p>
      ) : null}
      {canCancel ? (
        <Button variant="destructive" className="mt-3 w-full" onClick={() => setConfirmCancel(true)}>
          অর্ডার বাতিল করুন
        </Button>
      ) : null}

      <ConfirmDialog
        open={confirmStatus}
        onOpenChange={setConfirmStatus}
        destructive={false}
        title="অবস্থা পরিবর্তন নিশ্চিত করুন"
        description={`অর্ডার ${order.orderNumber}: ${statusOf(ORDER_STATUS, order.status).label} → ${statusOf(ORDER_STATUS, selected).label}`}
        confirmLabel="হালনাগাদ করুন"
        onConfirm={async () => {
          await apiFetch(`${path}/status`, { method: "POST", json: { status: selected, note: note.trim() || undefined, ...(selected === "RETURNED" ? { restock } : {}) } });
          toast.success("অর্ডারের অবস্থা হালনাগাদ হয়েছে।");
          setNext("");
          setNote("");
          setRestock(false);
          onDone();
        }}
      />
      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="অর্ডার বাতিল করবেন?"
        description="বাতিল করলে স্টক ফেরত যাবে এবং পরিশোধিত অর্থ থাকলে রিফান্ড শুরু হবে। এটি ফিরিয়ে আনা যাবে না।"
        confirmLabel="বাতিল নিশ্চিত করুন"
        onConfirm={async () => {
          await apiFetch(`${path}/cancel`, { method: "POST", json: { reason: cancelReason.trim() || undefined } });
          toast.success("অর্ডার বাতিল হয়েছে।");
          setCancelReason("");
          onDone();
        }}
      >
        <TextAreaField label="বাতিলের কারণ" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} maxLength={500} rows={2} />
      </ConfirmDialog>
    </Card>
  );
}

function RefundPanel({ order, path, onDone }: { order: AdminOrderDetail; path: string; onDone: () => void }) {
  const max = refundableAmount(order.payments);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);

  if (max <= 0) {
    return (
      <Card title="রিফান্ড">
        <p className="text-sm text-ink-500">এই অর্ডারে ফেরতযোগ্য কোনো পরিশোধিত অর্থ নেই।</p>
      </Card>
    );
  }

  function validate(): boolean {
    const e: Record<string, string> = {};
    const n = Number(amount);
    if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || n <= 0) e.amount = "সঠিক টাকার পরিমাণ লিখুন (সর্বোচ্চ দুই দশমিক ঘর)।";
    else if (n > max) e.amount = `সর্বোচ্চ ${taka(max)} ফেরত দেওয়া যাবে।`;
    if (reason.trim().length < 3) e.reason = "কারণ লিখুন।";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  return (
    <Card title="রিফান্ড">
      <form
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (validate()) setConfirm(true);
        }}
      >
        <p className="text-xs text-ink-500">ফেরতযোগ্য: {taka(max)}</p>
        <TextField label="পরিমাণ (৳)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={errors.amount} required />
        <TextAreaField label="কারণ" value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} maxLength={500} rows={2} required />
        <Button type="submit" variant="outline">
          রিফান্ড করুন
        </Button>
      </form>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="রিফান্ড নিশ্চিত করুন"
        description={`অর্ডার ${order.orderNumber}-এ ${taka(Number(amount) || 0)} ফেরত দেওয়া হবে। পেমেন্ট প্রোভাইডারে পাঠানো রিফান্ড ফিরিয়ে আনা যায় না।`}
        confirmLabel="রিফান্ড করুন"
        onConfirm={async () => {
          await apiFetch(`${path}/refunds`, { method: "POST", json: { amount: Number(amount), reason: reason.trim() } });
          toast.success("রিফান্ড রেকর্ড হয়েছে।");
          setAmount("");
          setReason("");
          onDone();
        }}
      />
    </Card>
  );
}
