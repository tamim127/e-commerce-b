/**
 * Environment access for services and infrastructure code.
 * (Site identity, business details and campaign dates live in site.ts / promotions.ts; the mode switch in app-mode.ts.)
 *
 * `process.env.NEXT_PUBLIC_*` reads must stay literal so Next.js can inline them into the client bundle.
 * Every variable is documented in `.env.example`.
 */
const trimSlash = (value: string | undefined) => value?.trim().replace(/\/+$/, "") || undefined;

export const ENV = {
  /** Server only. Base URL of the real backend API (production mode catalogue source). */
  apiBaseUrl: trimSlash(process.env.API_BASE_URL),
  /** Server only, tests only. Points the demo feed at a local fixture server. */
  demoFeedUrl: trimSlash(process.env.DEMO_FEED_URL),
  /** Optional endpoint that receives runtime error reports from the browser. */
  errorReportUrl: process.env.NEXT_PUBLIC_ERROR_REPORT_URL?.trim() || undefined,
} as const;
