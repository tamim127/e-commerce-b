import type { Customer, Order, OrderStatus } from "@/types";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "অপেক্ষমাণ",
  confirmed: "নিশ্চিত হয়েছে",
  processing: "প্রস্তুত হচ্ছে",
  shipped: "পথে আছে",
  delivered: "পৌঁছে গেছে",
  cancelled: "বাতিল",
  returned: "ফেরত দেওয়া হয়েছে",
};

export const ORDER_STATUS_STEPS: OrderStatus[] = ["pending", "confirmed", "processing", "shipped", "delivered"];

/** Orders visible to a signed-in customer. Demo seed orders belong to the "demo" customer. */
export function ordersForCustomer(orders: Order[], customer: Customer | null): Order[] {
  if (!customer) return [];
  return orders.filter((o) => o.customerId === customer.id || o.customerId === "demo");
}

export function orderItemCount(order: Order): number {
  return order.items.reduce((sum, item) => sum + item.quantity, 0);
}
