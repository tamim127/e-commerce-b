import {
  CourierError,
  courierJson,
  courierMessage,
  type CourierProvider,
  type CreatedParcel,
  type Fetch,
  type ParcelInput,
  type ParcelSnapshot,
} from "./courier-provider";

export interface SteadfastConfig {
  baseUrl: string;
  apiKey: string | null;
  secretKey: string | null;
  /** Owner switch AND NODE_ENV=production (see courier.config.ts). */
  createEnabled: boolean;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);

/**
 * Steadfast Courier API v1 (https://portal.packzy.com/api/v1), headers `Api-Key` + `Secret-Key`:
 * - POST /create_order                       -> { status: 200, consignment: { consignment_id, tracking_code, status } }
 * - GET  /status_by_cid/:id | /status_by_trackingcode/:code -> { status: 200, delivery_status }
 *
 * Steadfast has NO sandbox: a created consignment is a real parcel billed to the owner's account. createParcel refuses
 * unless `createEnabled` (never in development, tests or staging). Status reads are side-effect free.
 */
export class SteadfastProvider implements CourierProvider {
  readonly code = "STEADFAST" as const;

  constructor(
    private readonly cfg: SteadfastConfig,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  isConfigured(): boolean {
    return !!(this.cfg.apiKey && this.cfg.secretKey);
  }

  canCreate(): boolean {
    return this.isConfigured() && this.cfg.createEnabled;
  }

  isSandbox(): boolean {
    return false;
  }

  private headers(): Record<string, string> {
    if (!this.cfg.apiKey || !this.cfg.secretKey) throw new CourierError("NOT_CONFIGURED", "Steadfast এর API কী সেট করা নেই।");
    return { "Api-Key": this.cfg.apiKey, "Secret-Key": this.cfg.secretKey };
  }

  private fail(status: number, body: Record<string, unknown>, what: string): never {
    const msg = courierMessage(body);
    if (status === 401 || status === 403) throw new CourierError("NOT_CONFIGURED", "Steadfast API কী গ্রহণ করেনি।", status);
    if (status === 404) throw new CourierError("NOT_FOUND", msg ?? `Steadfast: ${what} পাওয়া যায়নি।`, status);
    if (status >= 500) throw new CourierError("UNAVAILABLE", "Steadfast এর সার্ভারে সমস্যা হচ্ছে। একটু পরে আবার চেষ্টা করুন।", status);
    throw new CourierError("REJECTED", msg ? `Steadfast: ${msg}` : `Steadfast ${what} গ্রহণ করেনি।`, status);
  }

  async createParcel(input: ParcelInput): Promise<CreatedParcel> {
    if (!this.canCreate()) {
      throw new CourierError(
        "DISABLED",
        "Steadfast দিয়ে পার্সেল বুকিং বন্ধ রাখা আছে (এটি আসল অ্যাকাউন্ট, স্যান্ডবক্স নেই)। মালিক STEADFAST_CREATE_ENABLED চালু করলে তবেই হবে।",
      );
    }
    const body = {
      invoice: input.invoice,
      recipient_name: input.recipientName.slice(0, 100),
      recipient_phone: input.recipientPhone,
      recipient_address: input.recipientAddress.slice(0, 250),
      cod_amount: Math.max(0, Math.round(input.codAmount)),
      ...(input.note ? { note: input.note.slice(0, 250) } : {}),
      item_description: input.items
        .map((i) => i.name)
        .join(", ")
        .slice(0, 250),
    };
    const r = await courierJson(
      this.fetchImpl,
      `${this.cfg.baseUrl}/create_order`,
      { method: "POST", headers: this.headers(), body },
      "Steadfast",
    );
    const c = (r.body.consignment ?? {}) as Record<string, unknown>;
    if (r.status < 200 || r.status >= 300 || Number(r.body.status) !== 200 || !str(c.tracking_code)) {
      this.fail(r.status >= 300 ? r.status : 422, r.body, "অর্ডার");
    }
    return { trackingId: str(c.tracking_code) as string, consignmentId: str(c.consignment_id), courierStatus: str(c.status) };
  }

  async fetchParcel(ref: { trackingId: string; consignmentId: string | null }): Promise<ParcelSnapshot> {
    const path = ref.consignmentId
      ? `/status_by_cid/${encodeURIComponent(ref.consignmentId)}`
      : `/status_by_trackingcode/${encodeURIComponent(ref.trackingId)}`;
    const r = await courierJson(this.fetchImpl, `${this.cfg.baseUrl}${path}`, { headers: this.headers() }, "Steadfast");
    if (r.status < 200 || r.status >= 300 || Number(r.body.status) !== 200) this.fail(r.status >= 300 ? r.status : 404, r.body, "পার্সেল");
    return { courierStatus: str(r.body.delivery_status), deliveryCharge: null, updates: [] };
  }
}
