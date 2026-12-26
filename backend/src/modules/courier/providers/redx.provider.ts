import {
  CourierError,
  courierJson,
  courierMessage,
  type CourierArea,
  type CourierProvider,
  type CreatedParcel,
  type Fetch,
  type ParcelInput,
  type ParcelSnapshot,
} from "./courier-provider";

export interface RedxConfig {
  sandbox: boolean;
  baseUrl: string;
  token: string | null;
  pickupStoreId: number | null;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

/**
 * RedX OpenAPI v1.0.0-beta (merchant panel, Developer APIs page):
 * - POST  /parcel                     -> { tracking_id }
 * - GET   /parcel/info/:tracking_id   -> { parcel: { status, charge, ... } }
 * - GET   /parcel/track/:tracking_id  -> { tracking: [{ message_en, message_bn, time }] }
 * - PATCH /parcels                    (status -> cancelled)
 * - GET   /areas                      -> { areas: [{ id, name, post_code, district_name?, division_name }] }
 * Header: `API-ACCESS-TOKEN: Bearer <jwt>`.
 */
export class RedxProvider implements CourierProvider {
  readonly code = "REDX" as const;

  constructor(
    private readonly cfg: RedxConfig,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  isConfigured(): boolean {
    return !!this.cfg.token;
  }

  canCreate(): boolean {
    return this.isConfigured();
  }

  isSandbox(): boolean {
    return this.cfg.sandbox;
  }

  private headers(): Record<string, string> {
    const t = this.cfg.token;
    if (!t) throw new CourierError("NOT_CONFIGURED", "RedX এর API টোকেন সেট করা নেই।");
    return { "API-ACCESS-TOKEN": /^bearer\s/i.test(t) ? t : `Bearer ${t}` };
  }

  private fail(status: number, body: Record<string, unknown>, what: string): never {
    const msg = courierMessage(body);
    if (status === 401 || status === 403)
      throw new CourierError("NOT_CONFIGURED", "RedX টোকেনটি গ্রহণ করেনি (মেয়াদ শেষ বা ভুল টোকেন)।", status);
    if (status === 404) throw new CourierError("NOT_FOUND", msg ?? `RedX: ${what} পাওয়া যায়নি।`, status);
    if (status >= 500) throw new CourierError("UNAVAILABLE", "RedX এর সার্ভারে সমস্যা হচ্ছে। একটু পরে আবার চেষ্টা করুন।", status);
    throw new CourierError("REJECTED", msg ? `RedX: ${msg}` : `RedX ${what} গ্রহণ করেনি।`, status);
  }

  async createParcel(input: ParcelInput): Promise<CreatedParcel> {
    const body: Record<string, unknown> = {
      customer_name: input.recipientName.slice(0, 100),
      customer_phone: input.recipientPhone,
      customer_address: input.recipientAddress.slice(0, 250),
      merchant_invoice_id: input.invoice,
      cash_collection_amount: String(Math.max(0, Math.round(input.codAmount))),
      parcel_weight: String(input.weightGrams),
      value: String(Math.max(0, Math.round(input.declaredValue))),
      ...(input.deliveryAreaId ? { delivery_area_id: input.deliveryAreaId } : {}),
      ...(input.deliveryArea ? { delivery_area: input.deliveryArea } : {}),
      ...(input.note ? { instruction: input.note.slice(0, 250) } : {}),
      ...(this.cfg.pickupStoreId ? { pickup_store_id: this.cfg.pickupStoreId } : {}),
      parcel_details_json: input.items.slice(0, 20).map((i) => ({
        name: i.name.slice(0, 100),
        category: i.category.slice(0, 60),
        value: Math.max(0, Math.round(i.value)),
      })),
    };
    const r = await courierJson(this.fetchImpl, `${this.cfg.baseUrl}/parcel`, { method: "POST", headers: this.headers(), body }, "RedX");
    if (r.status < 200 || r.status >= 300) this.fail(r.status, r.body, "পার্সেল");
    const trackingId = str(r.body.tracking_id);
    if (!trackingId) throw new CourierError("UNAVAILABLE", "RedX পার্সেল তৈরি করেছে কিনা নিশ্চিত হওয়া যায়নি (tracking_id নেই)।");
    return { trackingId, consignmentId: null, courierStatus: "pickup-pending" };
  }

  async fetchParcel(ref: { trackingId: string }): Promise<ParcelSnapshot> {
    const id = encodeURIComponent(ref.trackingId);
    const headers = this.headers();
    // Two reads: status (info) and messages (track). One of them failing for a moment (the sandbox answers 503 on
    // /parcel/info) must not lose the other; only when both fail is the sync an error. Auth and 404 always throw.
    let parcel: Record<string, unknown> = {};
    let infoError: CourierError | null = null;
    try {
      const info = await courierJson(this.fetchImpl, `${this.cfg.baseUrl}/parcel/info/${id}`, { headers }, "RedX");
      if (info.status < 200 || info.status >= 300) this.fail(info.status, info.body, "পার্সেল");
      parcel = (info.body.parcel ?? {}) as Record<string, unknown>;
    } catch (e) {
      if (!(e instanceof CourierError) || e.code !== "UNAVAILABLE") throw e;
      infoError = e;
    }
    let list: unknown[] = [];
    try {
      const track = await courierJson(this.fetchImpl, `${this.cfg.baseUrl}/parcel/track/${id}`, { headers }, "RedX");
      if (track.status >= 200 && track.status < 300 && Array.isArray(track.body.tracking)) list = track.body.tracking as unknown[];
      else if (infoError) throw infoError;
    } catch (e) {
      throw infoError ?? e;
    }
    const updates = list
      .map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}))
      .map((x) => ({ messageEn: str(x.message_en), messageBn: str(x.message_bn), courierStatus: null, at: new Date(String(x.time ?? "")) }))
      .filter((u) => !Number.isNaN(u.at.getTime()) && (u.messageEn || u.messageBn))
      .sort((a, b) => a.at.getTime() - b.at.getTime());
    return { courierStatus: str(parcel.status), deliveryCharge: num(parcel.charge), updates };
  }

  async cancelParcel(ref: { trackingId: string }, reason: string): Promise<void> {
    const body = {
      entity_type: "parcel-tracking-id",
      entity_id: ref.trackingId,
      update_details: { property_name: "status", new_value: "cancelled", reason: reason.slice(0, 200) },
    };
    const r = await courierJson(this.fetchImpl, `${this.cfg.baseUrl}/parcels`, { method: "PATCH", headers: this.headers(), body }, "RedX");
    if (r.status < 200 || r.status >= 300 || r.body.success === false) this.fail(r.status >= 300 ? r.status : 422, r.body, "বাতিলের অনুরোধ");
  }

  async listAreas(): Promise<CourierArea[]> {
    const r = await courierJson(this.fetchImpl, `${this.cfg.baseUrl}/areas`, { headers: this.headers() }, "RedX");
    if (r.status < 200 || r.status >= 300) this.fail(r.status, r.body, "এলাকার তালিকা");
    const areas = Array.isArray(r.body.areas) ? (r.body.areas as Array<Record<string, unknown>>) : [];
    return areas
      .map((a) => ({
        id: num(a.id) ?? 0,
        name: str(a.name) ?? "",
        postCode: num(a.post_code),
        district: str(a.district_name),
        division: str(a.division_name),
      }))
      .filter((a) => a.id > 0 && a.name);
  }
}
