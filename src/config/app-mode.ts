/**
 * Application mode.
 *  - "demo" (default): bundled sample data and clearly labelled simulations are allowed. For development and client previews only.
 *  - "production": no simulation, no sample business data. Anything that needs the backend fails honestly until it is integrated.
 * Set NEXT_PUBLIC_APP_MODE=production for real deployments (see .env.example).
 */
export const APP_MODE = process.env.NEXT_PUBLIC_APP_MODE === "production" ? "production" : "demo";
export const IS_DEMO = APP_MODE === "demo";
