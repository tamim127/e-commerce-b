import { z } from "@/lib/zod";
import type { Locale } from "@/stores/locale-store";

/**
 * Same rule as registration (and the API's password policy): 8+ characters, a digit and a non-digit, no edge spaces.
 * Built per language so the error messages follow the chosen language.
 */
export function newPasswordSchema(locale: Locale) {
  const p = (bn: string, en: string) => (locale === "en" ? en : bn);
  return z
    .string()
    .min(8, p("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে", "Password must be at least 8 characters"))
    .max(128, p("পাসওয়ার্ডটি অনেক লম্বা", "Password is too long"))
    .refine((v) => /\d/.test(v) && /\D/.test(v) && v.trim().length === v.length, p("পাসওয়ার্ডে অক্ষর ও সংখ্যা থাকতে হবে এবং শুরুতে বা শেষে ফাঁকা থাকা যাবে না", "Password needs letters and numbers, and must not start or end with a space"));
}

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
