import { z } from "@/lib/zod";

/** Same rule as registration (and the API's password policy): 8+ characters, a digit and a non-digit, no edge spaces. */
export const newPasswordSchema = z
  .string()
  .min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে")
  .max(128, "পাসওয়ার্ডটি অনেক লম্বা")
  .refine((v) => /\d/.test(v) && /\D/.test(v) && v.trim().length === v.length, "পাসওয়ার্ডে অক্ষর ও সংখ্যা থাকতে হবে এবং শুরুতে বা শেষে ফাঁকা থাকা যাবে না");

/** Read a one-time token from the URL once, then drop it from the address bar/history so it is not shared or re-used by Back. */
export function takeTokenFromUrl(params: URLSearchParams): string {
  const token = params.get("token")?.trim() ?? "";
  if (token && typeof window !== "undefined") {
    const url = new URL(window.location.href);
    url.searchParams.delete("token");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }
  return token;
}
