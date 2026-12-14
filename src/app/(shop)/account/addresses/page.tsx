import type { Metadata } from "next";
import { AddressesManager } from "@/components/account/addresses-manager";

export const metadata: Metadata = { title: "ঠিকানা" };

export default function AddressesPage() {
  return <AddressesManager />;
}
