import { ENV } from "@/config/env";

/**
 * Single place where runtime errors leave the app.
 *
 * Nothing is sent unless the owner configures NEXT_PUBLIC_ERROR_REPORT_URL (any HTTPS endpoint that accepts a
 * JSON POST: a log collector, a serverless function, a vendor's ingest URL). Without it errors only go to the
 * console. Swapping in a vendor SDK later means changing this file only.
 */
const REPORT_URL = ENV.errorReportUrl ?? "";

export function reportError(error: unknown, context: Record<string, string | undefined> = {}): void {
  const err = error instanceof Error ? error : new Error(String(error));
  console.error(err);
  if (!REPORT_URL || typeof navigator === "undefined" || typeof navigator.sendBeacon !== "function") return;
  try {
    const payload = JSON.stringify({
      message: err.message.slice(0, 500),
      stack: err.stack?.slice(0, 4000),
      digest: (err as Error & { digest?: string }).digest,
      url: typeof location !== "undefined" ? location.pathname : undefined, // path only: no query strings (may hold personal data)
      time: new Date().toISOString(),
      ...context,
    });
    navigator.sendBeacon(REPORT_URL, new Blob([payload], { type: "application/json" }));
  } catch {
    // Reporting must never throw.
  }
}
