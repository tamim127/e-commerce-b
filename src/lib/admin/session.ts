// Server-only module (reads request cookies); imported only from Server Components.
import { cookies, headers } from "next/headers";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/types/api";
import type { AdminUser } from "./permissions";

export type AdminSessionResult =
  | { kind: "ok"; user: AdminUser }
  | { kind: "unauthenticated" }
  | { kind: "unavailable"; message: string };

interface MeResponse {
  id: string;
  fullName: string;
  email: string;
  roles?: string[];
  permissions?: string[];
}

/**
 * Resolves the signed-in user for the admin layout by calling `GET /auth/me` with the incoming cookie.
 * Request-time only (reads cookies): render it behind a <Suspense> boundary (Cache Components).
 * This is a UX gate; the API still checks every permission on every request.
 */
export async function getAdminSession(): Promise<AdminSessionResult> {
  const jar = await cookies();
  if (!jar.get("kb_session")) return { kind: "unauthenticated" };
  const cookie = jar
    .getAll()
    .map((c) => `${c.name}=${encodeURIComponent(c.value)}`)
    .join("; ");
  try {
    const forwardedFor = (await headers()).get("x-forwarded-for") ?? undefined; // FS-101/D14: real client IP, unchanged
    const me = await apiFetch<MeResponse>("/auth/me", { cookie, forwardedFor, cache: "no-store", timeoutMs: 8000 });
    return {
      kind: "ok",
      user: { id: me.id, fullName: me.fullName, email: me.email, roles: me.roles ?? [], permissions: me.permissions ?? [] },
    };
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return { kind: "unauthenticated" };
    if (err instanceof ApiError && err.code === "BACKEND_NOT_CONFIGURED") {
      return { kind: "unavailable", message: "API সার্ভার কনফিগার করা হয়নি (API_INTERNAL_URL)। অ্যাডমিন প্যানেল চালাতে ব্যাকএন্ড চালু করুন।" };
    }
    return { kind: "unavailable", message: "সার্ভারের সাথে যোগাযোগ করা যাচ্ছে না। কিছুক্ষণ পরে আবার চেষ্টা করুন।" };
  }
}
