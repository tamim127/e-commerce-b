"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { riskFlagsOf } from "@/lib/admin/v2";
import { apiFetch } from "@/lib/api/client";
import { ORDER_STATUS, PAYMENT_PROVIDER, PAYMENT_STATUS } from "@/lib/admin/format";
import { RECONCILE_PERMISSIONS, refundableAmount, type AdminOrderDetail, type OrderAddress } from "@/lib/admin/sales-types";
import { useApiQuery } from "@/lib/admin/use-api";
import { toast } from "@/lib/toast";
import { useAdminI18n } from "../admin-i18n";
import { useCan } from "../admin-context";
import { ConfirmDialog } from "../confirm-dialog";
import { PaymentActions } from "./payment-actions";
import { PaymentProofsCard } from "./payment-proofs-card";
import { ShipmentPanel } from "./shipment-panel";
import { RequirePermission } from "../require-permission";
import { Card, CheckboxField, DefinitionList, ErrorState, LoadingState, PageHeader, SelectField, StatusBadge, Table, Td, TextAreaField, TextField, Th } from "../ui";

const PROVIDER_FROM_METHOD: Record<string, string> = { cod: "COD", sandbox: "SANDBOX", card: "STRIPE", sslcommerz: "SSLCOMMERZ", bkash: "BKASH", nagad: "NAGAD" };
const REFUND_STATUS: Record<string, { label: string; labelEn: string; tone: "neutral" | "success" | "warning" | "danger" }> = {
  PENDING: { label: "প্রক্রিয়াধীন", labelEn: "Processing", tone: "warning" },
  SUCCEEDED: { label: "সম্পন্ন", labelEn: "Completed", tone: "success" },
  FAILED: { label: "ব্যর্থ", labelEn: "Failed", tone: "danger" },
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
  const { pick, tx, count, taka, dateTime, status: badge } = useAdminI18n();

  const back = (
    <Link href="/admin/orders" className="inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900">
      <ArrowLeft className="size-4" aria-hidden /> {pick("সব অর্ডার", "All orders")}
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
        title={pick(`অর্ডার ${order.orderNumber}`, `Order ${order.orderNumber}`)}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>{dateTime(order.placedAt)}</span>
            <StatusBadge {...badge(ORDER_STATUS, order.status)} />
            <StatusBadge {...badge(PAYMENT_STATUS, order.paymentStatus)} />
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
              <Printer aria-hidden /> {pick("ইনভয়েস প্রিন্ট", "Print invoice")}
            </Link>
            <Link
              href={`/admin/print/label/${encodeURIComponent(order.orderNumber)}`}
              target="_blank"
              rel="noopener"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Printer aria-hidden /> {pick("ডেলিভারি লেবেল", "Delivery label")}
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5 lg:col-span-2">
          {riskFlagsOf(order).length > 0 ? (
            <Card title={pick("ঝুঁকির সংকেত", "Risk signals")}>
              <p className="mb-3 text-sm text-ink-600">
                {pick(
                  "এগুলো শুধু সতর্কতা। সন্দেহ হলে গ্রাহকের সঙ্গে ফোনে যাচাই করুন।",
                  "These are warnings only. If in doubt, verify with the customer by phone.",
                )}
              </p>
              <ul className="flex flex-col gap-2">
                {riskFlagsOf(order).map((f) => (
                  <li key={f.code} className="flex items-start gap-2 text-sm">
                    <StatusBadge tone="warning" label={pick("সতর্কতা", "Alert")} />
                    <span>{tx(f.label)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          <Card title={pick("পণ্য", "Items")}>
            <Table label={pick("অর্ডারের পণ্য", "Order items")}>
              <thead>
                <tr>
                  <Th>{pick("পণ্য", "Product")}</Th>
                  <Th>SKU</Th>
                  <Th className="text-right">{pick("দাম", "Price")}</Th>
                  <Th className="text-right">{pick("পরিমাণ", "Qty")}</Th>
                  <Th className="text-right">{pick("মোট", "Total")}</Th>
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
              <Row label={pick("সাবটোটাল", "Subtotal")} value={taka(order.subtotal)} />
              {order.discount > 0 ? (
                <Row
                  label={pick(`ছাড়${order.couponCode ? ` (${order.couponCode})` : ""}`, `Discount${order.couponCode ? ` (${order.couponCode})` : ""}`)}
                  value={`− ${taka(order.discount)}`}
                />
              ) : null}
              <Row label={pick(`ডেলিভারি (${order.shippingMethod.name})`, `Delivery (${tx(order.shippingMethod.name)})`)} value={taka(order.shipping)} />
              {order.tax > 0 ? <Row label={pick("ভ্যাট/কর", "VAT / tax")} value={taka(order.tax)} /> : null}
              <Row label={pick("সর্বমোট", "Grand total")} value={taka(order.total)} strong />
            </dl>
          </Card>

          {order.paymentProofs && order.paymentProofs.length > 0 ? <PaymentProofsCard proofs={order.paymentProofs} canReview={canReconcile} onDone={reload} /> : null}

          <Card title={pick("পেমেন্ট", "Payment")}>
            {order.payments.length === 0 ? (
              <p className="text-sm text-ink-500">{pick("কোনো পেমেন্ট রেকর্ড নেই।", "No payment records.")}</p>
            ) : (
              <Table label={pick("পেমেন্টের তালিকা", "Payments list")}>
                <thead>
                  <tr>
                    <Th>{pick("পদ্ধতি", "Method")}</Th>
                    <Th>{pick("অবস্থা", "Status")}</Th>
                    <Th>{pick("সময়", "Time")}</Th>
                    <Th className="text-right">{pick("পরিমাণ", "Amount")}</Th>
                    <Th className="text-right">{pick("ফেরত", "Refunded")}</Th>
                    {canReconcile ? <Th className="text-right">{pick("গেটওয়ে", "Gateway")}</Th> : null}
                  </tr>
                </thead>
                <tbody>
                  {order.payments.map((p) => (
                    <tr key={p.id}>
                      <Td>
                        {tx(PAYMENT_PROVIDER[p.provider] ?? p.provider)}
                        {p.attempt > 1 ? <span className="text-xs text-ink-500">{pick(` · চেষ্টা ${count(p.attempt)}`, ` · Attempt ${count(p.attempt)}`)}</span> : null}
                      </Td>
                      <Td>
                        <StatusBadge {...badge(PAYMENT_STATUS, p.status)} />
                        {p.failureMessage ? <p className="mt-0.5 text-xs text-rose-700">{tx(p.failureMessage)}</p> : null}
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
                <h3 className="mb-2 text-sm font-semibold text-ink-800">{pick("রিফান্ড", "Refunds")}</h3>
                <ul className="divide-y divide-border text-sm">
                  {order.refunds.map((r) => {
                    const known = REFUND_STATUS[r.status];
                    return (
                      <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <div>
                          <p className="font-medium tabular-nums">{taka(r.amount)}</p>
                          <p className="text-xs text-ink-500">
                            {tx(r.reason)} · {dateTime(r.createdAt)}
                          </p>
                        </div>
                        <StatusBadge
                          label={known ? pick(known.label, known.labelEn) : r.status}
                          tone={known ? known.tone : "neutral"}
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </Card>

          <Card title={pick("অবস্থার ইতিহাস", "Status history")}>
            {order.timeline.length === 0 ? (
              <p className="text-sm text-ink-500">{pick("কোনো ইতিহাস নেই।", "No history yet.")}</p>
            ) : (
              <ol className="relative flex flex-col gap-3 border-l border-border pl-4">
                {order.timeline.map((t, idx) => (
                  <li key={`${t.at}-${idx}`} className="text-sm">
                    <span className="absolute -left-1 mt-1.5 size-2 rounded-full bg-brand-500" aria-hidden />
                    <p className="font-medium text-ink-900">
                      {t.from ? `${tx(ORDER_STATUS[t.from]?.label ?? t.from)} → ` : ""}
                      {tx(ORDER_STATUS[t.status]?.label ?? t.status)}
                    </p>
                    <p className="text-xs text-ink-500">
                      {dateTime(t.at)}
                      {t.actorId ? pick(" · স্টাফ", " · Staff") : pick(" · সিস্টেম/গ্রাহক", " · System/customer")}
                    </p>
                    {t.note ? <p className="mt-0.5 text-ink-700">{tx(t.note)}</p> : null}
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

          <Card title={pick("গ্রাহক", "Customer")}>
            <DefinitionList
              items={[
                {
                  label: pick("নাম", "Name"),
                  value: order.userId ? (
                    <Link href={`/admin/customers/${order.userId}`} className="text-brand-700 hover:underline">
                      {order.customer.fullName}
                    </Link>
                  ) : (
                    pick(`${order.customer.fullName} (অতিথি)`, `${order.customer.fullName} (guest)`)
                  ),
                },
                {
                  label: pick("ফোন", "Phone"),
                  value: (
                    <a href={`tel:${order.customer.phone}`} className="hover:underline">
                      {order.customer.phone}
                    </a>
                  ),
                },
                { label: pick("ইমেইল", "Email"), value: order.customer.email },
                {
                  label: pick("পেমেন্ট পদ্ধতি", "Payment method"),
                  value: tx(PAYMENT_PROVIDER[PROVIDER_FROM_METHOD[order.paymentMethod] ?? ""] ?? order.paymentMethod),
                },
              ]}
            />
            {order.note ? (
              <div className="mt-3 rounded-lg bg-ink-50 p-3 text-sm">
                <p className="text-xs text-ink-500">{pick("গ্রাহকের নোট", "Customer note")}</p>
                <p className="text-ink-800">{order.note}</p>
              </div>
            ) : null}
            {order.cancelReason ? (
              <div className="mt-3 rounded-lg bg-rose-50 p-3 text-sm">
                <p className="text-xs text-rose-700">{pick("বাতিলের কারণ", "Cancellation reason")}</p>
                <p className="text-rose-900">{tx(order.cancelReason)}</p>
              </div>
            ) : null}
          </Card>
          <Card title={pick("ডেলিভারি ঠিকানা", "Delivery address")}>
            <AddressBlock address={order.shippingAddress} />
          </Card>
          {order.billingAddress ? (
            <Card title={pick("বিলিং ঠিকানা", "Billing address")}>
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
  const { pick } = useAdminI18n();
  if (!address) return <p className="text-sm text-ink-500">{pick("ঠিকানা নেই (স্টোর পিকআপ)।", "No address (store pickup).")}</p>;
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
  const { pick, tx } = useAdminI18n();
  const selected = options.includes(next) ? next : "";
  const statusText = (s: string) => tx(ORDER_STATUS[s]?.label ?? s);

  if (options.length === 0 && !canCancel) {
    return (
      <Card title={pick("অবস্থা পরিবর্তন", "Change status")}>
        <p className="text-sm text-ink-500">{pick("এই অর্ডারের অবস্থা আর পরিবর্তন করা যাবে না।", "The status of this order can no longer be changed.")}</p>
      </Card>
    );
  }

  return (
    <Card title={pick("অবস্থা পরিবর্তন", "Change status")}>
      {options.length > 0 ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (selected) setConfirmStatus(true);
          }}
        >
          <SelectField
            label={pick("নতুন অবস্থা", "New status")}
            value={selected}
            onChange={(e) => setNext(e.target.value)}
            options={[{ value: "", label: pick("বেছে নিন", "Choose") }, ...options.map((s) => ({ value: s, label: statusText(s) }))]}
          />
          {selected === "RETURNED" ? (
            <CheckboxField label={pick("পণ্যগুলো স্টকে ফেরত যোগ করুন", "Add the items back to stock")} checked={restock} onChange={(e) => setRestock(e.target.checked)} />
          ) : null}
          {selected === "DELIVERED" && order.paymentMethod === "cod" ? (
            <p className="text-xs text-ink-500">
              {pick(
                "ক্যাশ অন ডেলিভারি: ডেলিভারি সম্পন্ন করলে পেমেন্ট “পরিশোধিত” হিসেবে রেকর্ড হবে।",
                "Cash on delivery: marking the order delivered records the payment as “paid”.",
              )}
            </p>
          ) : null}
          <TextAreaField label={pick("নোট (ঐচ্ছিক)", "Note (optional)")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} />
          <Button type="submit" disabled={!selected}>
            {pick("অবস্থা হালনাগাদ করুন", "Update status")}
          </Button>
        </form>
      ) : order.status === "PENDING_PAYMENT" ? (
        <p className="text-sm text-ink-500">
          {pick("পেমেন্ট যাচাই হলে অর্ডারটি স্বয়ংক্রিয়ভাবে নিশ্চিত হবে।", "The order is confirmed automatically once the payment is verified.")}
        </p>
      ) : null}
      {canCancel ? (
        <Button variant="destructive" className="mt-3 w-full" onClick={() => setConfirmCancel(true)}>
          {pick("অর্ডার বাতিল করুন", "Cancel order")}
        </Button>
      ) : null}

      <ConfirmDialog
        open={confirmStatus}
        onOpenChange={setConfirmStatus}
        destructive={false}
        title={pick("অবস্থা পরিবর্তন নিশ্চিত করুন", "Confirm status change")}
        description={`${pick("অর্ডার", "Order")} ${order.orderNumber}: ${statusText(order.status)} → ${statusText(selected)}`}
        confirmLabel={pick("হালনাগাদ করুন", "Update")}
        onConfirm={async () => {
          await apiFetch(`${path}/status`, {
            method: "POST",
            json: { status: selected, note: note.trim() || undefined, ...(selected === "RETURNED" ? { restock } : {}) },
          });
          toast.success(pick("অর্ডারের অবস্থা হালনাগাদ হয়েছে।", "Order status updated."));
          setNext("");
          setNote("");
          setRestock(false);
          onDone();
        }}
      />
      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title={pick("অর্ডার বাতিল করবেন?", "Cancel this order?")}
        description={pick(
          "বাতিল করলে স্টক ফেরত যাবে এবং পরিশোধিত অর্থ থাকলে রিফান্ড শুরু হবে। এটি ফিরিয়ে আনা যাবে না।",
          "Cancelling restocks the items and starts a refund if any money was paid. This cannot be undone.",
        )}
        confirmLabel={pick("বাতিল নিশ্চিত করুন", "Confirm cancellation")}
        onConfirm={async () => {
          await apiFetch(`${path}/cancel`, { method: "POST", json: { reason: cancelReason.trim() || undefined } });
          toast.success(pick("অর্ডার বাতিল হয়েছে।", "Order cancelled."));
          setCancelReason("");
          onDone();
        }}
      >
        <TextAreaField label={pick("বাতিলের কারণ", "Cancellation reason")} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} maxLength={500} rows={2} />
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
  const { pick, taka } = useAdminI18n();

  if (max <= 0) {
    return (
      <Card title={pick("রিফান্ড", "Refund")}>
        <p className="text-sm text-ink-500">{pick("এই অর্ডারে ফেরতযোগ্য কোনো পরিশোধিত অর্থ নেই।", "There is no paid amount to refund on this order.")}</p>
      </Card>
    );
  }

  function validate(): boolean {
    const e: Record<string, string> = {};
    const n = Number(amount);
    if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || n <= 0) e.amount = pick("সঠিক টাকার পরিমাণ লিখুন (সর্বোচ্চ দুই দশমিক ঘর)।", "Enter a valid amount (up to 2 decimal places).");
    else if (n > max) e.amount = pick(`সর্বোচ্চ ${taka(max)} ফেরত দেওয়া যাবে।`, `You can refund up to ${taka(max)}.`);
    if (reason.trim().length < 3) e.reason = pick("কারণ লিখুন।", "Enter a reason.");
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  return (
    <Card title={pick("রিফান্ড", "Refund")}>
      <form
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (validate()) setConfirm(true);
        }}
      >
        <p className="text-xs text-ink-500">{pick(`ফেরতযোগ্য: ${taka(max)}`, `Refundable: ${taka(max)}`)}</p>
        <TextField label={pick("পরিমাণ (৳)", "Amount (৳)")} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={errors.amount} required />
        <TextAreaField label={pick("কারণ", "Reason")} value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} maxLength={500} rows={2} required />
        <Button type="submit" variant="outline">
          {pick("রিফান্ড করুন", "Refund")}
        </Button>
      </form>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={pick("রিফান্ড নিশ্চিত করুন", "Confirm refund")}
        description={pick(
          `অর্ডার ${order.orderNumber}-এ ${taka(Number(amount) || 0)} ফেরত দেওয়া হবে। পেমেন্ট প্রোভাইডারে পাঠানো রিফান্ড ফিরিয়ে আনা যায় না।`,
          `${taka(Number(amount) || 0)} will be refunded on order ${order.orderNumber}. A refund sent to the payment provider cannot be recalled.`,
        )}
        confirmLabel={pick("রিফান্ড করুন", "Refund")}
        onConfirm={async () => {
          await apiFetch(`${path}/refunds`, { method: "POST", json: { amount: Number(amount), reason: reason.trim() } });
          toast.success(pick("রিফান্ড রেকর্ড হয়েছে।", "Refund recorded."));
          setAmount("");
          setReason("");
          onDone();
        }}
      />
    </Card>
  );
}
