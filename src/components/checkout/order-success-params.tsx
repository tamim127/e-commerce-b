"use client";

import { useSearchParams } from "next/navigation";
import { OrderSuccess } from "./order-success";

export function OrderSuccessFromParams() {
  const params = useSearchParams();
  return <OrderSuccess orderNumber={params.get("order")} />;
}
