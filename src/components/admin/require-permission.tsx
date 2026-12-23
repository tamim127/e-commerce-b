"use client";

import type { ReactNode } from "react";
import { ShieldAlert } from "lucide-react";
import { canAny } from "@/lib/admin/permissions";
import { useAdminUser } from "./admin-context";

/** Renders children only when the user holds ANY of the permissions; otherwise an explanation (API enforces too). */
export function RequirePermission({ anyOf, children }: { anyOf: string[]; children: ReactNode }) {
  const user = useAdminUser();
  if (canAny(user, anyOf)) return <>{children}</>;
  return (
    <div role="alert" className="mx-auto mt-10 flex max-w-md flex-col items-center gap-2 rounded-xl border border-border bg-white p-6 text-center shadow-card">
      <ShieldAlert className="size-8 text-amber-600" aria-hidden />
      <h1 className="text-lg font-semibold text-ink-900">অনুমতি নেই</h1>
      <p className="text-sm text-ink-600">এই অংশটি দেখার অনুমতি আপনার অ্যাকাউন্টে নেই। প্রয়োজন হলে অ্যাডমিনের সাথে যোগাযোগ করুন।</p>
    </div>
  );
}
