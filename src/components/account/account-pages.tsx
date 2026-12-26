"use client";

import { ProductImage } from "@/components/shared/product-image";
import Link from "next/link";
import { ArrowRight, Heart, Package, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionHeading } from "@/components/shared/section-heading";
import { OrderStatusBadge, OrderTimeline } from "./order-status";
import { CancelOrderDialog } from "./cancel-order-dialog";
import { ShipmentTracker } from "./shipment-tracker";
import { PaymentProofCard } from "@/components/checkout/wallet-payment";
import { mapTrackedOrder } from "@/lib/api/mappers";
import { useLiveOrder } from "@/lib/realtime";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { useCustomerOrder, useCustomerOrders } from "@/hooks/use-orders";
import { FormError } from "@/components/forms/form-error";
import { formatCount } from "@/lib/format";
import { orderItemCount } from "@/lib/orders";
import { PAYMENT_OPTIONS, DELIVERY_OPTIONS } from "@/lib/checkout";
import { useAuthStore } from "@/stores/auth-store";
import { useWishlistStore } from "@/stores/wishlist-store";
import type { Order } from "@/types";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useLocale } from "@/lib/i18n/use-locale";
import { countText, dateText, methodText, orderStatusText, paymentStatusText, priceText } from "./locale-format";

/** Load failure with a retry button (production: the orders API could not be reached). */
function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { pick } = useLocale();
  return (
    <div className="space-y-3">
      <FormError message={message} />
      <Button variant="outline" onClick={onRetry}>{pick("আবার চেষ্টা করুন", "Try again")}</Button>
    </div>
  );
}

export function AccountDashboard() {
  const { locale, pick } = useLocale();
  const hydrated = useIsHydrated();
  const user = useAuthStore((s) => s.user);
  const { orders, error, reload } = useCustomerOrders();
  const wishlistCount = useWishlistStore((s) => s.productIds.length);
  if (!orders && error) return <LoadError message={error} onRetry={reload} />;
  if (!hydrated || !orders) return <LoadingSkeleton className="h-96" />;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">{pick("স্বাগতম, ", "Welcome, ")}{user?.fullName}</h1>
        <p className="mt-1 text-sm text-ink-600">{pick("আপনার অর্ডার, উইশলিস্ট ও ঠিকানা এখান থেকে পরিচালনা করুন।", "Manage your orders, wishlist and addresses here.")}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat icon={Package} label={pick("মোট অর্ডার", "Total orders")} value={countText(orders.length, locale)} />
        <Stat icon={Heart} label={pick("উইশলিস্টে পণ্য", "Products in wishlist")} value={countText(wishlistCount, locale)} />
        <Stat icon={Truck} label={pick("চলমান অর্ডার", "Orders in progress")} value={countText(orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled").length, locale)} />
      </div>
      <section aria-labelledby="recent-title">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="recent-title" className="text-lg font-bold text-ink-900">{pick("সাম্প্রতিক অর্ডার", "Recent orders")}</h2>
          <Link href="/account/orders" className="text-sm font-semibold text-brand-700 hover:underline">{pick("সব অর্ডার", "All orders")}</Link>
        </div>
        {orders.length === 0 ? (
          <EmptyState title={pick("এখনো কোনো অর্ডার নেই", "No orders yet")} description={pick("পছন্দের পণ্য কিনে এখানে অর্ডার দেখুন।", "Shop for your favourite products and your orders will show up here.")} action={<Button render={<Link href="/categories" />} className="bg-brand-600 text-white hover:bg-brand-700">{pick("কেনাকাটা শুরু করুন", "Start shopping")}</Button>} />
        ) : (
          <OrderCards orders={orders.slice(0, 2)} />
        )}
      </section>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl glass p-5 ">
      <span className="flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Icon className="size-5" aria-hidden /></span>
      <div>
        <p className="text-xs text-ink-500">{label}</p>
        <p className="text-xl font-bold text-ink-900">{value}</p>
      </div>
    </div>
  );
}

export function OrdersList() {
  const { pick } = useLocale();
  const { orders, error, reload } = useCustomerOrders();
  if (!orders && error) return <LoadError message={error} onRetry={reload} />;
  if (!orders) return <LoadingSkeleton className="h-96" />;
  return (
    <div className="space-y-5">
      <SectionHeading title={pick("আমার অর্ডার", "My orders")} subtitle={pick(`${formatCount(orders.length)}টি অর্ডার`, `${countText(orders.length, "en")} orders`)} />
      {orders.length === 0 ? (
        <EmptyState title={pick("কোনো অর্ডার পাওয়া যায়নি", "No orders found")} description={pick("অর্ডার দিলে এখানে তার অবস্থা দেখতে পাবেন।", "Once you place an order, you can track its status here.")} />
      ) : (
        <OrderCards orders={orders} />
      )}
    </div>
  );
}

function OrderCards({ orders }: { orders: Order[] }) {
  const { locale, pick } = useLocale();
  return (
    <ul className="space-y-4">
      {orders.map((order) => (
        <li key={order.id} className="rounded-2xl glass p-5 ">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-mono text-sm font-semibold text-ink-900">{order.orderNumber}</p>
              <p className="text-xs text-ink-500">{dateText(order.createdAt, locale)} · {pick(`${formatCount(orderItemCount(order))}টি পণ্য`, `${countText(orderItemCount(order), "en")} items`)}</p>
            </div>
            <OrderStatusBadge status={order.status} />
          </div>
          <div className="mt-4 flex -space-x-3 overflow-hidden">
            {order.items.slice(0, 4).map((item) => (
              <span key={item.productId + (item.variantId ?? "")} className="relative size-14 overflow-hidden rounded-xl border-2 border-white bg-white/50">
                <ProductImage src={item.image} alt={item.name} fill sizes="56px" className="object-cover" />
              </span>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-4">
            <p className="text-sm text-ink-600">{pick("মোট:", "Total:")} <span className="font-bold text-ink-900">{priceText(order.total, locale)}</span></p>
            <Link href={`/account/orders/${encodeURIComponent(order.orderNumber)}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
              {pick("বিস্তারিত দেখুন", "View details")} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function OrderDetail({ id }: { id: string }) {
  const { locale, pick } = useLocale();
  const hydrated = useIsHydrated();
  const { order, error, reload, replace } = useCustomerOrder(decodeURIComponent(id));
  // Signed-in owner follows the order live (no phone needed); only status, timeline and parcel change.
  const live = useLiveOrder(order ? order.orderNumber : null, undefined, (view) => {
    if (!order) return;
    const fresh = mapTrackedOrder(view);
    replace({ ...order, status: fresh.status, timeline: fresh.timeline, ...(fresh.shipment !== undefined ? { shipment: fresh.shipment } : {}) });
  });
  if (order === undefined && error) return <LoadError message={error} onRetry={reload} />;
  if (!hydrated || order === undefined) return <LoadingSkeleton className="h-96" />;
  if (!order) {
    return <EmptyState title={pick("অর্ডারটি পাওয়া যায়নি", "Order not found")} description={pick("এই অর্ডারটি আপনার অ্যাকাউন্টে নেই।", "This order is not on your account.")} action={<Button render={<Link href="/account/orders" />} variant="outline">{pick("সব অর্ডার", "All orders")}</Button>} />;
  }
  const payment = methodText("payment", order.paymentMethod, locale, order.paymentMethodLabel ?? PAYMENT_OPTIONS.find((p) => p.value === order.paymentMethod)?.label ?? order.paymentMethod);
  const delivery = methodText("delivery", order.deliveryMethod, locale, order.deliveryMethodLabel ?? DELIVERY_OPTIONS.find((d) => d.value === order.deliveryMethod)?.label ?? order.deliveryMethod);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-ink-500">{pick("অর্ডার নম্বর", "Order number")}</p>
          <h1 className="font-mono text-2xl font-bold text-ink-900">{order.orderNumber}</h1>
          <p className="mt-1 text-sm text-ink-500">{dateText(order.createdAt, locale)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className="rounded-2xl glass p-5 ">
            <h2 className="mb-4 font-bold text-ink-900">{pick("পণ্যসমূহ", "Items")}</h2>
            <ul className="divide-y divide-ink-100">
              {order.items.map((item) => (
                <li key={item.productId + (item.variantId ?? "")} className="flex items-center gap-4 py-4">
                  <span className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-white/50">
                    <ProductImage src={item.image} alt="" fill sizes="64px" className="object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-medium text-ink-900">{item.name}</p>
                    {item.variantLabel ? <p className="text-xs text-ink-500">{item.variantLabel}</p> : null}
                    <p className="text-xs text-ink-500">{countText(item.quantity, locale)} × {priceText(item.unitPrice, locale)}</p>
                  </div>
                  <p className="font-semibold text-ink-900">{priceText(item.unitPrice * item.quantity, locale)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2 border-t border-ink-100 pt-4 text-sm">
              <Row label={pick("সাবটোটাল", "Subtotal")} value={priceText(order.subtotal, locale)} />
              <Row label={`${pick("ছাড়", "Discount")}${order.couponCode ? ` (${order.couponCode})` : ""}`} value={order.discount ? `− ${priceText(order.discount, locale)}` : priceText(0, locale)} />
              <Row label={pick("ডেলিভারি", "Delivery")} value={order.deliveryCharge === 0 ? pick("ফ্রি", "Free") : priceText(order.deliveryCharge, locale)} />
              {order.tax ? <Row label={pick("ভ্যাট/কর", "VAT/Tax")} value={priceText(order.tax, locale)} /> : null}
              <div className="flex justify-between pt-2 text-base font-bold"><dt>{pick("মোট", "Total")}</dt><dd>{priceText(order.total, locale)}</dd></div>
            </dl>
          </section>
          <section className="rounded-2xl glass p-5 ">
            <h2 className="mb-4 font-bold text-ink-900">{pick("অবস্থা", "Status")}</h2>
            <OrderTimeline order={order} />
          </section>
          {order.shipment ? (
            <section className="rounded-2xl glass p-5 ">
              <ShipmentTracker shipment={order.shipment} live={live} />
            </section>
          ) : null}
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl glass p-5 text-sm">
            <h2 className="mb-3 font-bold text-ink-900">{pick("ডেলিভারি ঠিকানা", "Delivery address")}</h2>
            <p className="font-medium text-ink-900">{order.shippingAddress.fullName}</p>
            <p className="text-ink-600">{order.shippingAddress.phone}</p>
            <p className="mt-1 text-ink-600">{order.shippingAddress.addressLine}, {order.shippingAddress.upazila}, {order.shippingAddress.district}, {order.shippingAddress.division}</p>
          </section>
          <section className="rounded-2xl glass p-5 text-sm">
            <h2 className="mb-3 font-bold text-ink-900">{pick("পেমেন্ট ও ডেলিভারি", "Payment & delivery")}</h2>
            <p className="text-ink-700">{pick("পেমেন্ট: ", "Payment: ")}{payment}</p>
            <p className="text-ink-700">{pick("ডেলিভারি: ", "Delivery: ")}{delivery}</p>
            {order.paymentStatus ? <p className="text-ink-700">{pick("পেমেন্টের অবস্থা: ", "Payment status: ")}{paymentStatusText(order.paymentStatus, locale, PAYMENT_STATUS_LABELS[order.paymentStatus])}</p> : null}
            <p className="mt-2 text-xs text-ink-500">{pick("স্ট্যাটাস: ", "Status: ")}{orderStatusText(order.status, locale)}</p>
          </section>
          {order.paymentProofs?.length ? <PaymentProofCard order={order} onUpdated={replace} money={(n) => priceText(n, locale)} /> : null}
          <Button render={<Link href={`/invoice?order=${encodeURIComponent(order.orderNumber)}`} />} variant="outline" className="w-full">
            {pick("ইনভয়েস দেখুন", "View invoice")}
          </Button>
          {order.canCancel ? <CancelOrderDialog orderNumber={order.orderNumber} onCancelled={replace} /> : null}
        </aside>
      </div>
    </div>
  );
}

const PAYMENT_STATUS_LABELS: Record<NonNullable<Order["paymentStatus"]>, string> = {
  pending: "অপেক্ষমাণ",
  authorized: "অনুমোদিত",
  paid: "পরিশোধিত",
  failed: "ব্যর্থ",
  refunded: "ফেরত দেওয়া হয়েছে",
  partially_refunded: "আংশিক ফেরত",
  cancelled: "বাতিল",
};

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-ink-600">{label}</dt>
      <dd className="font-medium text-ink-900">{value}</dd>
    </div>
  );
}
