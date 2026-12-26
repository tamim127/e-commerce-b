"use client";

import { createContext, useContext, type ReactNode } from "react";
import { can, type AdminUser } from "@/lib/admin/permissions";

const AdminUserContext = createContext<AdminUser | null>(null);

export function AdminUserProvider({ user, children }: { user: AdminUser; children: ReactNode }) {
  return <AdminUserContext value={user}>{children}</AdminUserContext>;
}

export function useAdminUser(): AdminUser {
  const user = useContext(AdminUserContext);
  if (!user) throw new Error("useAdminUser must be used inside the admin layout");
  return user;
}

/** `const allowed = useCan("orders:write")` — hides controls only; the API enforces permissions. */
export function useCan(...required: string[]): boolean {
  return can(useContext(AdminUserContext), ...required);
}
