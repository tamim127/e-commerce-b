import type { CourierCode } from "../../../generated/prisma/client";

export interface ParcelInput {
  /** Our order number: RedX merchant_invoice_id / Steadfast invoice. */
  invoice: string;
  recipientName: string;
  /** 11-digit local mobile number, e.g. 01712345678. */
  recipientPhone: string;
  recipientAddress: string;
  /** Cash to collect on delivery, whole Taka (0 for prepaid orders). */
  codAmount: number;
  /** Declared value of the goods, whole Taka. */
  declaredValue: number;
  weightGrams: number;
  note?: string;
  deliveryAreaId?: number;
  deliveryArea?: string;
  items: Array<{ name: string; category: string; value: number }>;
}

export interface CreatedParcel {
  trackingId: string;
  consignmentId: string | null;
  courierStatus: string | null;
}

export interface ParcelUpdate {
  messageEn: string | null;
  messageBn: string | null;
  courierStatus: string | null;
  at: Date;
}

export interface ParcelSnapshot {
  courierStatus: string | null;
  deliveryCharge: number | null;
  /** Courier tracking messages, oldest first (empty when the courier gives none). */
  updates: ParcelUpdate[];
}

export interface CourierArea {
  id: number;
  name: string;
  postCode: number | null;
  district: string | null;
  division: string | null;
}

/** A courier refused or failed a call. `message` is safe to show staff (never contains credentials). */
export class CourierError extends Error {
  constructor(
    readonly code: "NOT_CONFIGURED" | "DISABLED" | "REJECTED" | "UNAVAILABLE" | "NOT_FOUND",
    message: string,
    readonly httpStatus?: number,
  ) {
    super(message);
    this.name = "CourierError";
  }
}

export interface CourierProvider {
  readonly code: CourierCode;
  /** Configured (credentials present). */
  isConfigured(): boolean;
  /** May create parcels (Steadfast: owner switch; RedX: configured). */
  canCreate(): boolean;
  /** True when parcels go to a test environment (never picked up). */
  isSandbox(): boolean;
  createParcel(input: ParcelInput): Promise<CreatedParcel>;
  fetchParcel(ref: { trackingId: string; consignmentId: string | null }): Promise<ParcelSnapshot>;
  /** Cancels a parcel at the courier, when the courier supports it. */
  cancelParcel?(ref: { trackingId: string }, reason: string): Promise<void>;
  listAreas?(): Promise<CourierArea[]>;
}

export type Fetch = typeof fetch;

export const COURIER_TIMEOUT_MS = 15_000;

/** JSON request with a timeout. Errors never echo request headers (credentials). */
export async function courierJson(
  fetchImpl: Fetch,
  url: string,
  init: { method?: string; headers: Record<string, string>; body?: unknown },
  label: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: init.method ?? "GET",
      headers: { Accept: "application/json", ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}), ...init.headers },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(COURIER_TIMEOUT_MS),
    });
  } catch {
    throw new CourierError("UNAVAILABLE", `${label}: কুরিয়ারের সার্ভারে পৌঁছানো যায়নি। একটু পরে আবার চেষ্টা করুন।`);
  }
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = text ? JSON.parse(text) : {};
    body = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : { data: parsed };
  } catch {
    body = {};
  }
  return { status: res.status, body };
}

/** First human-readable error message in a courier error body (validation errors are often nested). */
export function courierMessage(body: Record<string, unknown>): string | null {
  const pick = (v: unknown): string | null => {
    if (typeof v === "string" && v.trim()) return v.trim().slice(0, 300);
    if (Array.isArray(v)) {
      for (const x of v) {
        const m = pick(x);
        if (m) return m;
      }
    }
    if (v && typeof v === "object") {
      for (const x of Object.values(v as Record<string, unknown>)) {
        const m = pick(x);
        if (m) return m;
      }
    }
    return null;
  };
  return pick(body.message) ?? pick(body.errors) ?? pick(body.error) ?? pick(body.validation_errors);
}
