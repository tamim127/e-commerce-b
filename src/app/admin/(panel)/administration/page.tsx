import type { Metadata } from "next";
import { AdministrationScreen } from "@/components/admin/screens/administration-screen";

export const metadata: Metadata = { title: "প্রশাসন" };

export default function Page() {
  return <AdministrationScreen />;
}
