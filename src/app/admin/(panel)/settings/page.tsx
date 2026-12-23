import type { Metadata } from "next";
import { SettingsScreen } from "@/components/admin/screens/settings-screen";

export const metadata: Metadata = { title: "সেটিংস" };

export default function Page() {
  return <SettingsScreen />;
}
