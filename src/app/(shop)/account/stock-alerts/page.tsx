import type { Metadata } from "next";
import { StockAlertsView } from "@/components/account/stock-alerts-view";

export const metadata: Metadata = {
  title: "স্টক অ্যালার্ট",
  description: "স্টক ফিরে এলে জানানোর পণ্যের তালিকা।",
  robots: { index: false, follow: false },
};

export default function StockAlertsPage() {
  return <StockAlertsView />;
}
