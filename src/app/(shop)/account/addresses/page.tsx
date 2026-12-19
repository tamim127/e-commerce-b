import type { Metadata } from "next";
import { AddressesManager } from "@/components/account/addresses-manager";

export const metadata: Metadata = { title: "ঠিকানা" };

export default function AddressesPage() {
  return <AddressesManager />;
}

// Account data lives in the browser (persisted stores), so the first paint is a client-side render.
export const instant = false;
