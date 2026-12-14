"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Heart, Package, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionHeading } from "@/components/shared/section-heading";
import { OrderStatusBadge, OrderTimeline } from "./order-status";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { formatDateBn } from "@/lib/date";
import { formatCount, formatPrice } from "@/lib/format";
import { ordersForCustomer, orderItemCount, ORDER_STATUS_LABELS } from "@/lib/orders";
import { PAYMENT_OPTIONS, DELIVERY_OPTIONS } from "@/lib/checkout";
import { useAuthStore } from "@/stores/auth-store";
import { useOrdersStore } from "@/stores/orders-store";
import { useWishlistStore } from "@/stores/wishlist-store";
import type { Order } from "@/types";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";

function useCustomerOrders(): Order[] | null {
  const hydrated = useIsHydrated();
  const user = useAuthStore((s) => s.user);
  const orders = useOrdersStore((s) => s.orders);
  if (!hydrated) return null;
  return ordersForCustomer(orders, user);
}

export function AccountDashboard() {
  const hydrated = useIsHydrated();
  const user = useAuthStore((s) => s.user);
  const orders = useCustomerOrders();
  const wishlistCount = useWishlistStore((s) => s.productIds.length);
  if (!hydrated || !orders) return <LoadingSkeleton className="h-96" />;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">স্বাগতম, {user?.fullName}</h1>
        <p className="mt-1 text-sm text-ink-600">আপনার অর্ডার, উইশলিস্ট ও ঠিকানা এখান থেকে পরিচালনা করুন।</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat icon={Package} label="মোট অর্ডার" value={formatCount(orders.length)} />
        <Stat icon={Heart} label="উইশলিস্টে পণ্য" value={formatCount(wishlistCount)} />
        <Stat icon={Truck} label="চলমান অর্ডার" value={formatCount(orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled").length)} />
      </div>
      <section aria-labelledby="recent-title">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="recent-title" className="text-lg font-bold text-ink-900">সাম্প্রতিক অর্ডার</h2>
          <Link href="/account/orders" className="text-sm font-semibold text-brand-700 hover:underline">সব অর্ডার</Link>
        </div>
        {orders.length === 0 ? (
          <EmptyState title="এখনো কোনো অর্ডার নেই" description="পছন্দের পণ্য কিনে এখানে অর্ডার দেখুন।" action={<Button render={<Link href="/categories" />} className="bg-brand-600 text-white hover:bg-brand-700">কেনাকাটা শুরু করুন</Button>} />
        ) : (
          <OrderCards orders={orders.slice(0, 2)} />
        )}
      </section>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-white p-5 shadow-card">
      <span className="flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Icon className="size-5" aria-hidden /></span>
      <div>
        <p className="text-xs text-ink-500">{label}</p>
        <p className="text-xl font-bold text-ink-900">{value}</p>
      </div>
    </div>
  );
}

export function OrdersList() {
  const orders = useCustomerOrders();
  if (!orders) return <LoadingSkeleton className="h-96" />;
  return (
    <div className="space-y-5">
      <SectionHeading title="আমার অর্ডার" subtitle={`${formatCount(orders.length)}টি অর্ডার`} />
      {orders.length === 0 ? (
        <EmptyState title="কোনো অর্ডার পাওয়া যায়নি" description="অর্ডার দিলে এখানে তার অবস্থা দেখতে পাবেন।" />
      ) : (
        <OrderCards orders={orders} />
      )}
    </div>
  );
}

function OrderCards({ orders }: { orders: Order[] }) {
  return (
    <ul className="space-y-4">
      {orders.map((order) => (
        <li key={order.id} className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-mono text-sm font-semibold text-ink-900">{order.orderNumber}</p>
              <p className="text-xs text-ink-500">{formatDateBn(order.createdAt)} · {formatCount(orderItemCount(order))}টি পণ্য</p>
            </div>
            <OrderStatusBadge status={order.status} />
          </div>
          <div className="mt-4 flex -space-x-3 overflow-hidden">
            {order.items.slice(0, 4).map((item) => (
              <span key={item.productId + (item.variantId ?? "")} className="relative size-14 overflow-hidden rounded-xl border-2 border-white bg-ink-50">
                <Image src={item.image} alt={item.name} fill sizes="56px" className="object-cover" />
              </span>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-4">
            <p className="text-sm text-ink-600">মোট: <span className="font-bold text-ink-900">{formatPrice(order.total)}</span></p>
            <Link href={`/account/orders/${order.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
              বিস্তারিত দেখুন <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function OrderDetail({ id }: { id: string }) {
  const hydrated = useIsHydrated();
  const orders = useCustomerOrders();
  if (!hydrated || !orders) return <LoadingSkeleton className="h-96" />;
  const order = orders.find((o) => o.id === id);
  if (!order) {
    return <EmptyState title="অর্ডারটি পাওয়া যায়নি" description="এই অর্ডারটি আপনার অ্যাকাউন্টে নেই।" action={<Button render={<Link href="/account/orders" />} variant="outline">সব অর্ডার</Button>} />;
  }
  const payment = PAYMENT_OPTIONS.find((p) => p.value === order.paymentMethod)?.label;
  const delivery = DELIVERY_OPTIONS.find((d) => d.value === order.deliveryMethod)?.label;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-ink-500">অর্ডার নম্বর</p>
          <h1 className="font-mono text-2xl font-bold text-ink-900">{order.orderNumber}</h1>
          <p className="mt-1 text-sm text-ink-500">{formatDateBn(order.createdAt)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card">
            <h2 className="mb-4 font-bold text-ink-900">পণ্যসমূহ</h2>
            <ul className="divide-y divide-ink-100">
              {order.items.map((item) => (
                <li key={item.productId + (item.variantId ?? "")} className="flex items-center gap-4 py-4">
                  <span className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-ink-50">
                    <Image src={item.image} alt="" fill sizes="64px" className="object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-medium text-ink-900">{item.name}</p>
                    {item.variantLabel ? <p className="text-xs text-ink-500">{item.variantLabel}</p> : null}
                    <p className="text-xs text-ink-500">{formatCount(item.quantity)} × {formatPrice(item.unitPrice)}</p>
                  </div>
                  <p className="font-semibold text-ink-900">{formatPrice(item.unitPrice * item.quantity)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2 border-t border-ink-100 pt-4 text-sm">
              <Row label="সাবটোটাল" value={formatPrice(order.subtotal)} />
              <Row label={`ছাড়${order.couponCode ? ` (${order.couponCode})` : ""}`} value={order.discount ? `− ${formatPrice(order.discount)}` : formatPrice(0)} />
              <Row label="ডেলিভারি" value={order.deliveryCharge === 0 ? "ফ্রি" : formatPrice(order.deliveryCharge)} />
              <div className="flex justify-between pt-2 text-base font-bold"><dt>মোট</dt><dd>{formatPrice(order.total)}</dd></div>
            </dl>
          </section>
          <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card">
            <h2 className="mb-4 font-bold text-ink-900">অবস্থা</h2>
            <OrderTimeline order={order} />
          </section>
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card text-sm">
            <h2 className="mb-3 font-bold text-ink-900">ডেলিভারি ঠিকানা</h2>
            <p className="font-medium text-ink-900">{order.shippingAddress.fullName}</p>
            <p className="text-ink-600">{order.shippingAddress.phone}</p>
            <p className="mt-1 text-ink-600">{order.shippingAddress.addressLine}, {order.shippingAddress.upazila}, {order.shippingAddress.district}, {order.shippingAddress.division}</p>
          </section>
          <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card text-sm">
            <h2 className="mb-3 font-bold text-ink-900">পেমেন্ট ও ডেলিভারি</h2>
            <p className="text-ink-700">পেমেন্ট: {payment}</p>
            <p className="text-ink-700">ডেলিভারি: {delivery}</p>
            <p className="mt-2 text-xs text-ink-500">স্ট্যাটাস: {ORDER_STATUS_LABELS[order.status]}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-ink-600">{label}</dt>
      <dd className="font-medium text-ink-900">{value}</dd>
    </div>
  );
}
