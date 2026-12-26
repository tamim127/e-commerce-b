import type { Metadata } from "next";
import { TrackOrderView } from "@/components/account/track-order-view";

export const metadata: Metadata = {
  title: "অর্ডার ট্র্যাক করুন",
  description: "অর্ডার নম্বর ও মোবাইল নম্বর দিয়ে আপনার অর্ডারের অবস্থা দেখুন।",
  robots: { index: false, follow: false },
};

export default function TrackOrderPage() {
  return <TrackOrderView />;
}
