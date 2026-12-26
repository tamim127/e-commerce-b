import type { Metadata } from "next";
import { CouponWallet } from "@/components/account/coupon-wallet";

export const metadata: Metadata = {
  title: "আমার কুপন",
  description: "আপনার কুপন ও প্রযোজ্য ছাড়।",
  robots: { index: false, follow: false },
};

export default function CouponsPage() {
  return <CouponWallet />;
}
