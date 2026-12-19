import type { Metadata } from "next";
import { OrderDetail } from "@/components/account/account-pages";

export const metadata: Metadata = { title: "অর্ডারের বিবরণ" };

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderDetail id={id} />;
}

// Account data lives in the browser (persisted stores), so the first paint is a client-side render.
export const instant = false;
