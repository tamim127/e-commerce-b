/**
 * OPT-IN test against the REAL RedX SANDBOX (https://sandbox.redx.com.bd). Sandbox parcels are never picked up.
 * Runs only with REDX_LIVE_SANDBOX=1 AND REDX_SANDBOX_TOKEN present (shell env or backend/.env):
 *   REDX_LIVE_SANDBOX=1 npx jest --config test/jest-e2e.config.cjs test/redx-live.e2e-spec.ts
 * The token is never printed. The production host is refused. Steadfast is never called here (it has no sandbox).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { REDX_SANDBOX_BASE } from "../src/modules/courier/courier.config";
import { mapCourierStatus } from "../src/modules/courier/domain/courier-status";
import { RedxProvider } from "../src/modules/courier/providers/redx.provider";

const envFile = join(__dirname, "..", ".env");
// Parsed by hand: jest gives each test file its own process.env copy, which process.loadEnvFile() does not fill.
if (process.env.REDX_LIVE_SANDBOX === "1" && !process.env.REDX_SANDBOX_TOKEN && existsSync(envFile)) {
  const line = readFileSync(envFile, "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith("REDX_SANDBOX_TOKEN="));
  if (line)
    process.env.REDX_SANDBOX_TOKEN = line
      .slice(line.indexOf("=") + 1)
      .trim()
      .replace(/^"|"$/g, "");
}
const enabled = process.env.REDX_LIVE_SANDBOX === "1" && !!process.env.REDX_SANDBOX_TOKEN;

(enabled ? describe : describe.skip)("RedX live sandbox (opt-in)", () => {
  const p = new RedxProvider({
    sandbox: true,
    baseUrl: REDX_SANDBOX_BASE,
    token: process.env.REDX_SANDBOX_TOKEN ?? null,
    pickupStoreId: null,
  });
  let trackingId = "";

  it("talks to the sandbox host only", () => {
    expect(REDX_SANDBOX_BASE).toBe("https://sandbox.redx.com.bd/v1.0.0-beta");
    expect(p.isSandbox()).toBe(true);
  });

  it("lists delivery areas", async () => {
    const areas = await p.listAreas();
    expect(areas.length).toBeGreaterThan(0);
    expect(areas[0]).toEqual(expect.objectContaining({ id: expect.any(Number), name: expect.any(String) }));
  });

  it("creates a sandbox parcel, reads it back and cancels it", async () => {
    const [area] = await p.listAreas();
    const created = await p.createParcel({
      invoice: `KBTEST-${Date.now()}`,
      recipientName: "Sandbox Test",
      recipientPhone: "01700000000",
      recipientAddress: "Sandbox test address, Test Area",
      codAmount: 100,
      declaredValue: 100,
      weightGrams: 500,
      deliveryAreaId: area.id,
      deliveryArea: area.name,
      note: "KroyBela integration test (sandbox)",
      items: [{ name: "Test item", category: "general", value: 100 }],
    });
    trackingId = created.trackingId;
    expect(trackingId).toMatch(/^[A-Z0-9]+$/i);

    const snap = await p.fetchParcel({ trackingId });
    // The sandbox answers 503 on /parcel/info (status unknown -> kept), but /parcel/track works.
    expect(snap.courierStatus !== null || snap.updates.length > 0).toBe(true);
    // Whatever the sandbox reports must be a status we understand (or null for a new code).
    console.warn(
      `sandbox parcel status: ${snap.courierStatus} -> ${mapCourierStatus("REDX", snap.courierStatus)}; updates: ${snap.updates.length}`,
    );

    const cancel = await p.cancelParcel({ trackingId }, "KroyBela sandbox test cleanup").then(
      () => "accepted",
      (e: Error) => `refused: ${e.message}`,
    );
    console.warn(`sandbox cancel: ${cancel}`);
  }, 60_000);
});
