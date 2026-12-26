/**
 * Application mode.
 *  - "demo": bundled sample data and clearly labelled simulations are allowed. For development and client previews only.
 *  - "production": no simulation, no sample business data. Anything that needs the backend fails honestly until it is integrated.
 * Set NEXT_PUBLIC_APP_MODE=production for real deployments (see .env.example).
 *
 * Strict by design: the value must be EXACTLY "demo" or "production". Any other value (a typo such as "prod",
 * "Production" or " production") throws, so a mistake can never silently become demo mode with fake client-side auth.
 * Unset: "demo" while developing/testing (NODE_ENV development/test), "production" in a production build (NODE_ENV=production).
 */
export type AppMode = "demo" | "production";

export function resolveAppMode(value: string | undefined, nodeEnv: string | undefined): AppMode {
  if (value === undefined || value === "") return nodeEnv === "production" ? "production" : "demo";
  if (value === "demo" || value === "production") return value;
  throw new Error(`NEXT_PUBLIC_APP_MODE must be exactly "demo" or "production" (got ${JSON.stringify(value)}).`);
}

// `process.env.NEXT_PUBLIC_*` must stay a literal read so Next.js can inline it into the client bundle.
export const APP_MODE: AppMode = resolveAppMode(process.env.NEXT_PUBLIC_APP_MODE, process.env.NODE_ENV);
export const IS_DEMO = APP_MODE === "demo";
