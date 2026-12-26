import { isTerminalShipmentStatus, mapCourierStatus, orderStepsForShipment } from "./domain/courier-status";
import { currentShipment } from "./domain/shipment-view";
import { CourierError, courierMessage, type Fetch } from "./providers/courier-provider";
import { RedxProvider } from "./providers/redx.provider";
import { SteadfastProvider } from "./providers/steadfast.provider";

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };

function fakeFetch(responses: Array<{ status: number; body: unknown }>): { fetch: Fetch; calls: Call[] } {
  const calls: Call[] = [];
  const queue = [...responses];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({
      url,
      method: init.method ?? "GET",
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    const r = queue.shift() ?? { status: 500, body: {} };
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { "Content-Type": "application/json" } });
  }) as unknown as Fetch;
  return { fetch: fn, calls };
}

const parcel = {
  invoice: "KB-261225-ABCDEF",
  recipientName: "Test Customer",
  recipientPhone: "01712345678",
  recipientAddress: "House 1, Road 2, Mirpur, Dhaka",
  codAmount: 1225,
  declaredValue: 1225,
  weightGrams: 500,
  items: [{ name: "Wallet", category: "general", value: 455 }],
};

describe("courier status mapping", () => {
  it("maps RedX webhook statuses", () => {
    expect(mapCourierStatus("REDX", "ready-for-delivery")).toBe("IN_TRANSIT");
    expect(mapCourierStatus("REDX", "delivery-in-progress")).toBe("OUT_FOR_DELIVERY");
    expect(mapCourierStatus("REDX", "Delivered")).toBe("DELIVERED");
    expect(mapCourierStatus("REDX", "agent-returning")).toBe("RETURNING");
    expect(mapCourierStatus("REDX", "pickup-pending")).toBe("PICKUP_PENDING");
  });

  it("maps Steadfast delivery statuses", () => {
    expect(mapCourierStatus("STEADFAST", "in_review")).toBe("CREATED");
    expect(mapCourierStatus("STEADFAST", "delivered_approval_pending")).toBe("DELIVERED");
    expect(mapCourierStatus("STEADFAST", "partial_delivered")).toBe("PARTIALLY_DELIVERED");
    expect(mapCourierStatus("STEADFAST", "cancelled")).toBe("RETURNED");
  });

  it("returns null for unknown codes so the last known status is kept", () => {
    expect(mapCourierStatus("REDX", "something-new")).toBeNull();
    expect(mapCourierStatus("REDX", "__proto__")).toBeNull();
    expect(mapCourierStatus("STEADFAST", null)).toBeNull();
  });

  it("moves the order forward only, never to cancelled or returned", () => {
    expect(orderStepsForShipment("CONFIRMED", "PICKUP_PENDING")).toEqual(["PROCESSING"]);
    expect(orderStepsForShipment("CONFIRMED", "DELIVERED")).toEqual(["PROCESSING", "SHIPPED", "DELIVERED"]);
    expect(orderStepsForShipment("PROCESSING", "IN_TRANSIT")).toEqual(["SHIPPED"]);
    expect(orderStepsForShipment("SHIPPED", "OUT_FOR_DELIVERY")).toEqual([]);
    expect(orderStepsForShipment("SHIPPED", "RETURNED")).toEqual([]);
    expect(orderStepsForShipment("SHIPPED", "PARTIALLY_DELIVERED")).toEqual([]);
    expect(orderStepsForShipment("CANCELLED", "DELIVERED")).toEqual([]);
    expect(orderStepsForShipment("DELIVERED", "DELIVERED")).toEqual([]);
  });

  it("knows terminal parcel states", () => {
    expect(isTerminalShipmentStatus("DELIVERED")).toBe(true);
    expect(isTerminalShipmentStatus("RETURNING")).toBe(false);
  });

  it("picks the active shipment, else the latest", () => {
    const a = { isActive: false, createdAt: new Date("2026-12-01") };
    const b = { isActive: false, createdAt: new Date("2026-12-03") };
    const c = { isActive: true, createdAt: new Date("2026-12-02") };
    expect(currentShipment([a, c, b])).toBe(c);
    expect(currentShipment([a, b])).toBe(b);
    expect(currentShipment([])).toBeNull();
  });
});

describe("RedxProvider", () => {
  const cfg = { sandbox: true, baseUrl: "https://sandbox.redx.test/v1.0.0-beta", token: "jwt-token", pickupStoreId: 7 };

  it("creates a parcel with the documented fields and Bearer header", async () => {
    const f = fakeFetch([{ status: 200, body: { tracking_id: "20A312THJDJ8" } }]);
    const p = new RedxProvider(cfg, f.fetch);
    const r = await p.createParcel({ ...parcel, deliveryAreaId: 1, deliveryArea: "Test Area", note: "call first" });
    expect(r).toEqual({ trackingId: "20A312THJDJ8", consignmentId: null, courierStatus: "pickup-pending" });
    expect(f.calls[0].url).toBe(`${cfg.baseUrl}/parcel`);
    expect(f.calls[0].method).toBe("POST");
    expect(f.calls[0].headers["API-ACCESS-TOKEN"]).toBe("Bearer jwt-token");
    expect(f.calls[0].body).toMatchObject({
      customer_name: "Test Customer",
      customer_phone: "01712345678",
      merchant_invoice_id: "KB-261225-ABCDEF",
      cash_collection_amount: "1225",
      parcel_weight: "500",
      value: "1225",
      delivery_area_id: 1,
      delivery_area: "Test Area",
      instruction: "call first",
      pickup_store_id: 7,
      parcel_details_json: [{ name: "Wallet", category: "general", value: 455 }],
    });
  });

  it("does not double the Bearer prefix", async () => {
    const f = fakeFetch([{ status: 200, body: { tracking_id: "X1" } }]);
    await new RedxProvider({ ...cfg, token: "Bearer abc" }, f.fetch).createParcel(parcel);
    expect(f.calls[0].headers["API-ACCESS-TOKEN"]).toBe("Bearer abc");
  });

  it("reports a RedX validation error as REJECTED with the courier's message", async () => {
    const f = fakeFetch([{ status: 400, body: { validation_errors: { customer_phone: ["Invalid phone number"] } } }]);
    await expect(new RedxProvider(cfg, f.fetch).createParcel(parcel)).rejects.toMatchObject({
      code: "REJECTED",
      message: "RedX: Invalid phone number",
    });
  });

  it("treats 401 as a token problem and never echoes the token", async () => {
    const f = fakeFetch([{ status: 401, body: { message: "unauthorized jwt-token" } }]);
    const err = (await new RedxProvider(cfg, f.fetch).createParcel(parcel).catch((e: unknown) => e)) as CourierError;
    expect(err.code).toBe("NOT_CONFIGURED");
    expect(err.message).not.toContain("jwt-token");
  });

  it("reads status, charge and tracking messages (sorted, invalid times dropped)", async () => {
    const f = fakeFetch([
      { status: 200, body: { parcel: { status: "delivery-in-progress", charge: 60 } } },
      {
        status: 200,
        body: {
          tracking: [
            { message_en: "Package is picked up", message_bn: "পিকআপ", time: "2026-12-25T11:41:03.000Z" },
            { message_en: "Package is created successfully", message_bn: "তৈরি", time: "2026-12-25T09:19:41.000Z" },
            { message_en: "bad", time: "not a date" },
          ],
        },
      },
    ]);
    const snap = await new RedxProvider(cfg, f.fetch).fetchParcel({ trackingId: "21A427TU4BN3R" });
    expect(f.calls.map((c) => c.url)).toEqual([`${cfg.baseUrl}/parcel/info/21A427TU4BN3R`, `${cfg.baseUrl}/parcel/track/21A427TU4BN3R`]);
    expect(snap.courierStatus).toBe("delivery-in-progress");
    expect(snap.deliveryCharge).toBe(60);
    expect(snap.updates.map((u) => u.messageEn)).toEqual(["Package is created successfully", "Package is picked up"]);
  });

  it("cancels through PATCH /parcels", async () => {
    const f = fakeFetch([{ status: 200, body: { success: true, message: "Request Accepted" } }]);
    await new RedxProvider(cfg, f.fetch).cancelParcel({ trackingId: "T1" }, "customer changed mind");
    expect(f.calls[0]).toMatchObject({
      url: `${cfg.baseUrl}/parcels`,
      method: "PATCH",
      body: { entity_type: "parcel-tracking-id", entity_id: "T1", update_details: { property_name: "status", new_value: "cancelled" } },
    });
  });

  it("maps a network failure to UNAVAILABLE", async () => {
    const failing = (async () => {
      throw new Error("ECONNRESET");
    }) as unknown as Fetch;
    await expect(new RedxProvider(cfg, failing).fetchParcel({ trackingId: "T1" })).rejects.toMatchObject({ code: "UNAVAILABLE" });
  });

  it("is not configured without a token", async () => {
    const p = new RedxProvider({ ...cfg, token: null }, fakeFetch([]).fetch);
    expect(p.isConfigured()).toBe(false);
    await expect(p.createParcel(parcel)).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
  });
});

describe("SteadfastProvider", () => {
  const cfg = { baseUrl: "https://steadfast.test/api/v1", apiKey: "k", secretKey: "s", createEnabled: false };

  it("REFUSES to create a consignment unless the owner switch is on, without any network call", async () => {
    const f = fakeFetch([{ status: 200, body: { status: 200, consignment: { tracking_code: "X" } } }]);
    const p = new SteadfastProvider(cfg, f.fetch);
    expect(p.isConfigured()).toBe(true);
    expect(p.canCreate()).toBe(false);
    await expect(p.createParcel(parcel)).rejects.toMatchObject({ code: "DISABLED" });
    expect(f.calls).toHaveLength(0);
  });

  it("creates with Api-Key/Secret-Key headers when enabled (fake transport only)", async () => {
    const f = fakeFetch([
      { status: 200, body: { status: 200, consignment: { consignment_id: 1424107, tracking_code: "15BAEB8A", status: "in_review" } } },
    ]);
    const r = await new SteadfastProvider({ ...cfg, createEnabled: true }, f.fetch).createParcel(parcel);
    expect(r).toEqual({ trackingId: "15BAEB8A", consignmentId: "1424107", courierStatus: "in_review" });
    expect(f.calls[0].url).toBe(`${cfg.baseUrl}/create_order`);
    expect(f.calls[0].headers).toMatchObject({ "Api-Key": "k", "Secret-Key": "s" });
    expect(f.calls[0].body).toMatchObject({ invoice: "KB-261225-ABCDEF", recipient_phone: "01712345678", cod_amount: 1225 });
  });

  it("reads status by consignment id", async () => {
    const f = fakeFetch([{ status: 200, body: { status: 200, delivery_status: "hold" } }]);
    const snap = await new SteadfastProvider(cfg, f.fetch).fetchParcel({ trackingId: "15BAEB8A", consignmentId: "1424107" });
    expect(f.calls[0].url).toBe(`${cfg.baseUrl}/status_by_cid/1424107`);
    expect(snap.courierStatus).toBe("hold");
  });

  it("has no cancel and no sandbox", () => {
    const p = new SteadfastProvider(cfg, fakeFetch([]).fetch);
    expect(p.isSandbox()).toBe(false);
    expect((p as { cancelParcel?: unknown }).cancelParcel).toBeUndefined();
  });
});

describe("courierMessage", () => {
  it("finds nested messages", () => {
    expect(courierMessage({ errors: [{ field: ["Area is required"] }] })).toBe("Area is required");
    expect(courierMessage({})).toBeNull();
  });
});

describe("RedxProvider partial outages", () => {
  const cfg = { sandbox: true, baseUrl: "https://sandbox.redx.test/v1.0.0-beta", token: "jwt", pickupStoreId: null };

  it("keeps tracking messages when /parcel/info is unavailable (status unknown = keep last)", async () => {
    const f = fakeFetch([
      { status: 503, body: { message: "Service is currently unreachable" } },
      { status: 200, body: { tracking: [{ message_en: "created", message_bn: "তৈরি", time: "2026-12-25T05:44:24.000Z" }] } },
    ]);
    const snap = await new RedxProvider(cfg, f.fetch).fetchParcel({ trackingId: "T1" });
    expect(snap.courierStatus).toBeNull();
    expect(snap.updates).toHaveLength(1);
  });

  it("fails when both reads fail", async () => {
    const f = fakeFetch([
      { status: 503, body: {} },
      { status: 502, body: {} },
    ]);
    await expect(new RedxProvider(cfg, f.fetch).fetchParcel({ trackingId: "T1" })).rejects.toMatchObject({ code: "UNAVAILABLE" });
  });

  it("still throws on a token problem", async () => {
    const f = fakeFetch([{ status: 401, body: {} }]);
    await expect(new RedxProvider(cfg, f.fetch).fetchParcel({ trackingId: "T1" })).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
  });
});
