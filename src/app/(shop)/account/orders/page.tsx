import type { Metadata } from "next";
import { OrdersList } from "@/components/account/account-pages";

export const metadata: Metadata = { title: "আমার অর্ডার", description: "আপনার আগের সব অর্ডার ও তাদের বর্তমান অবস্থা এক জায়গায় দেখুন।" };

export default function OrdersPage() {
  return <OrdersList />;
}

// Account data lives in the browser (persisted stores), so the first paint is a client-side render.
export const instant = false;
