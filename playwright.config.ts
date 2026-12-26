/**
 * Full-stack E2E suite (Agent 09). Specs: e2e/** (customer journeys, a11y, responsive) and e2e/admin/** (Agent 06).
 *
 * Default: global setup builds and starts the API on 4109 (DB kb_a09: migrate deploy + seed + dev seed) and the
 * production-mode storefront (.next-a09) on 3209, and stops exactly those processes afterwards.
 * Reuse running servers: E2E_BASE_URL=http://host:port [E2E_API_URL=...]. Demo storefront only: E2E_MODE=demo.
 * Artifacts (traces, screenshots, videos, HTML/JSON reports) go to qa-reports/fullstack/artifacts/run-<timestamp>/.
 */
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { ARTIFACTS, BASE_URL, runId } from "./e2e/support/env";

const RUN_DIR = path.join(ARTIFACTS, `run-${runId()}`);

export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts$/,
  outputDir: path.join(RUN_DIR, "test-output"),
  globalSetup: "./e2e/support/global-setup.ts",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : 3,
  reporter: [
    ["list"],
    ["html", { outputFolder: path.join(RUN_DIR, "html"), open: "never" }],
    ["json", { outputFile: path.join(RUN_DIR, "results.json") }],
  ],
  use: {
    baseURL: BASE_URL,
    locale: "bn-BD",
    timezoneId: "Asia/Dhaka",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    { name: "chromium-desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "chromium-mobile", use: { ...devices["Pixel 7"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
