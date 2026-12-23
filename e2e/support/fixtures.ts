import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Page } from "@playwright/test";
import { IS_BACKEND_MODE } from "./env";

/** Journeys that need the real API are skipped (and reported as skipped, with the reason) in E2E_MODE=demo. */
export function requireBackend() {
  base.skip(!IS_BACKEND_MODE, "needs the real backend (E2E_MODE=production)");
}

export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error" && !/Failed to load resource: the server responded with a status of 404/.test(m.text())) errors.push(m.text());
    });
    await provide(errors);
  },
});

export { expect };

/** Main content of the currently visible route (Next keeps previous routes mounted but hidden). */
export const main = (page: Page) => page.locator("main:visible").first();

/** WCAG 2.1 A/AA axe scan; returns violations (critical + serious are asserted by callers). */
export async function axeScan(page: Page, exclude: string[] = []) {
  let builder = new AxeBuilder({ page: page as never }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
  for (const sel of exclude) builder = builder.exclude(sel);
  const result = await builder.analyze();
  return result.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 5).map((n) => n.target.join(" ")) }));
}

/** Waits until client components are hydrated (React attaches handlers) by waiting for network idle + a frame. */
export async function settle(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
}
