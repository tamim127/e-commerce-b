import { HttpStatus, Inject, Injectable, Logger } from "@nestjs/common";
import type { Request } from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { AppError } from "../../common/contracts";
import { Prisma, type CourierCode, type ShipmentEventSource, type ShipmentStatus } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService, auditContext } from "../audit/audit.service";
import { BD_PHONE, normalizePhone } from "../auth/phone.util";
import { paisaToTaka, toPaisa } from "../checkout/domain/totals";
import { normalizeOrderNumber } from "../orders/domain/order-number";
import { LOOKUP_PATTERN, orderNotFound } from "../orders/order-access";
import { lockOrder, transitionOrder } from "../orders/order-transitions";
import { PaymentsService } from "../payments/payments.service";
import { CourierEvents } from "./courier-events";
import { courierConfig, type CourierConfig } from "./courier.config";
import {
  COURIER_NAMES_BN,
  isTerminalShipmentStatus,
  mapCourierStatus,
  orderStepsForShipment,
  SHIPMENT_STATUS_LABELS_BN,
} from "./domain/courier-status";
import { shipmentInclude, toAdminShipmentView, type AdminShipmentView } from "./domain/shipment-view";
import { CourierError, type CourierArea, type CourierProvider, type ParcelSnapshot, type ParcelUpdate } from "./providers/courier-provider";
import { RedxProvider } from "./providers/redx.provider";
import { SteadfastProvider } from "./providers/steadfast.provider";

export interface CreateShipmentInput {
  courier: CourierCode;
  deliveryAreaId?: number;
  deliveryArea?: string;
  weightGrams?: number;
  note?: string;
  /** Staff override of the cash to collect; default = order total for unpaid COD orders, else 0. */
  codAmount?: number;
}

type Tx = Prisma.TransactionClient;

const AREA_CACHE_MS = 6 * 3_600_000;
/** A webhook burst for one parcel re-reads the courier at most this often. */
const MIN_RESYNC_MS = 10_000;

const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

function tokenMatches(expected: string | null, given: string | undefined): boolean {
  if (!expected || !given) return false;
  const a = Buffer.from(sha(expected));
  const b = Buffer.from(sha(given));
  return timingSafeEqual(a, b);
}

function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e;
  if (e instanceof CourierError) {
    const status =
      e.code === "NOT_CONFIGURED" || e.code === "DISABLED"
        ? HttpStatus.SERVICE_UNAVAILABLE
        : e.code === "UNAVAILABLE"
          ? HttpStatus.BAD_GATEWAY
          : e.code === "NOT_FOUND"
            ? HttpStatus.NOT_FOUND
            : HttpStatus.UNPROCESSABLE_ENTITY;
    return new AppError(status, `COURIER_${e.code}`, e.message);
  }
  return new AppError(HttpStatus.BAD_GATEWAY, "COURIER_UNAVAILABLE", "কুরিয়ারের সাথে যোগাযোগে সমস্যা হয়েছে।");
}

/**
 * Courier parcels for orders (RedX, Steadfast).
 * - Staff book a parcel for a CONFIRMED/PROCESSING order (order -> PROCESSING).
 * - Status comes from the courier: webhooks are only a trigger, the status itself is always re-read from the courier
 *   API (a forged webhook cannot move an order). A background job re-reads active parcels (webhook safety net).
 * - Parcel progress moves the order forward only: PROCESSING -> SHIPPED -> DELIVERED (COD cash recorded on delivery).
 *   A returned/cancelled parcel never cancels or returns the order by itself: staff decide (restock).
 */
@Injectable()
export class CourierService {
  private readonly logger = new Logger(CourierService.name);
  private readonly providers: Record<CourierCode, CourierProvider>;
  private readonly booking = new Set<string>();
  private areaCache: { at: number; areas: CourierArea[] } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly audit: AuditService,
    private readonly events: CourierEvents,
    @Inject(courierConfig.KEY) private readonly cfg: CourierConfig,
  ) {
    this.providers = {
      REDX: new RedxProvider(cfg.redx),
      STEADFAST: new SteadfastProvider(cfg.steadfast),
    };
  }

  /** Tests swap a provider for a fake. */
  useProvider(p: CourierProvider): void {
    this.providers[p.code] = p;
  }

  overview() {
    return {
      couriers: (Object.values(this.providers) as CourierProvider[]).map((p) => ({
        code: p.code,
        configured: p.isConfigured(),
        canCreate: p.canCreate(),
        sandbox: p.isSandbox(),
        supportsCancel: typeof p.cancelParcel === "function",
        supportsAreas: typeof p.listAreas === "function",
      })),
      defaultWeightGrams: this.cfg.defaultWeightGrams,
      webhooks: { redx: !!this.cfg.redx.webhookToken, steadfast: !!this.cfg.steadfast.webhookToken },
    };
  }

  async areas(courier: CourierCode): Promise<CourierArea[]> {
    const p = this.providers[courier];
    if (courier !== "REDX" || !p.listAreas) return [];
    if (this.areaCache && Date.now() - this.areaCache.at < AREA_CACHE_MS) return this.areaCache.areas;
    try {
      const areas = await p.listAreas();
      this.areaCache = { at: Date.now(), areas };
      return areas;
    } catch (e) {
      throw toAppError(e);
    }
  }

  private async orderByNumber(orderNumber: string) {
    const n = normalizeOrderNumber(orderNumber);
    if (!LOOKUP_PATTERN.test(n)) throw orderNotFound();
    const order = await this.prisma.order.findUnique({
      where: { orderNumber: n },
      include: {
        items: true,
        addresses: { where: { type: "SHIPPING" } },
        shipments: { include: shipmentInclude, orderBy: { createdAt: "desc" } },
        shippingMethod: { select: { requiresAddress: true } },
      },
    });
    if (!order) throw orderNotFound();
    return order;
  }

  async listForOrder(orderNumber: string): Promise<AdminShipmentView[]> {
    const order = await this.orderByNumber(orderNumber);
    return order.shipments.map(toAdminShipmentView);
  }

  async create(orderNumber: string, input: CreateShipmentInput, actorId: string, req: Request): Promise<AdminShipmentView[]> {
    const order = await this.orderByNumber(orderNumber);
    const provider = this.providers[input.courier];
    if (!provider.isConfigured()) throw toAppError(new CourierError("NOT_CONFIGURED", `${input.courier} কুরিয়ারের API সেট করা নেই।`));
    if (!provider.canCreate()) {
      throw toAppError(new CourierError("DISABLED", "এই কুরিয়ারে পার্সেল বুকিং বন্ধ রাখা আছে (Steadfast আসল অ্যাকাউন্ট: মালিকের অনুমতি লাগবে)।"));
    }
    if (order.status !== "CONFIRMED" && order.status !== "PROCESSING") {
      throw new AppError(HttpStatus.CONFLICT, "SHIPMENT_NOT_ALLOWED", "শুধু নিশ্চিত বা প্রস্তুত হচ্ছে এমন অর্ডার কুরিয়ারে পাঠানো যায়।", {
        details: { status: order.status },
      });
    }
    if (order.shippingMethod && !order.shippingMethod.requiresAddress) {
      throw new AppError(HttpStatus.CONFLICT, "SHIPMENT_NOT_ALLOWED", "স্টোর থেকে সংগ্রহের অর্ডারে কুরিয়ার লাগে না।");
    }
    if (order.shipments.some((s) => s.isActive)) {
      throw new AppError(HttpStatus.CONFLICT, "SHIPMENT_EXISTS", "এই অর্ডারের একটি পার্সেল আগেই বুক করা আছে। আগেরটি বাতিল করে তবেই নতুন বুকিং।");
    }
    const address = order.addresses[0];
    if (!address) throw new AppError(HttpStatus.CONFLICT, "SHIPMENT_NOT_ALLOWED", "অর্ডারে ডেলিভারির ঠিকানা নেই।");
    const phone = normalizePhone(address.phone || order.customerPhone);
    if (!BD_PHONE.test(phone)) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_ERROR", "গ্রাহকের মোবাইল নম্বরটি ১১ সংখ্যার বাংলাদেশি নম্বর নয়।");
    }
    const totalPaisa = toPaisa(order.grandTotal);
    const unpaidCod = order.paymentProvider === "COD" && order.paymentStatus !== "PAID";
    const codPaisa = input.codAmount !== undefined ? Math.round(input.codAmount * 100) : unpaidCod ? totalPaisa : 0;
    if (codPaisa < 0 || codPaisa > totalPaisa * 2) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_ERROR", "সংগ্রহের টাকার পরিমাণ ঠিক নেই।", {
        fieldErrors: { codAmount: "out of range" },
      });
    }
    const weightGrams = input.weightGrams ?? this.cfg.defaultWeightGrams;

    // One booking per order at a time in this process; the partial unique index (one active parcel per order) guards the rest.
    if (this.booking.has(order.id))
      throw new AppError(HttpStatus.CONFLICT, "SHIPMENT_IN_PROGRESS", "এই অর্ডারের বুকিং চলছে, একটু অপেক্ষা করুন।");
    this.booking.add(order.id);
    try {
      let created;
      try {
        created = await provider.createParcel({
          invoice: order.orderNumber,
          recipientName: address.fullName,
          recipientPhone: phone,
          recipientAddress: [address.addressLine, address.upazila, address.district].filter(Boolean).join(", "),
          codAmount: paisaToTaka(codPaisa),
          declaredValue: paisaToTaka(totalPaisa),
          weightGrams,
          note: input.note,
          deliveryAreaId: input.deliveryAreaId,
          deliveryArea: input.deliveryArea ?? address.upazila,
          items: order.items.map((i) => ({ name: i.productName, category: "general", value: paisaToTaka(toPaisa(i.lineTotal)) })),
        });
      } catch (e) {
        throw toAppError(e);
      }
      const now = new Date();
      const status: ShipmentStatus = mapCourierStatus(input.courier, created.courierStatus) ?? "CREATED";
      try {
        await this.prisma.$transaction(
          async (tx) => {
            await lockOrder(tx, order.id);
            const shipment = await tx.shipment.create({
              data: {
                orderId: order.id,
                courier: input.courier,
                sandbox: provider.isSandbox(),
                trackingId: created.trackingId,
                consignmentId: created.consignmentId,
                status,
                courierStatus: created.courierStatus,
                codAmount: new Prisma.Decimal(paisaToTaka(codPaisa)),
                deliveryAreaId: input.deliveryAreaId ?? null,
                deliveryArea: input.deliveryArea ?? address.upazila,
                weightGrams,
                createdById: actorId,
                lastSyncedAt: now,
              },
            });
            await tx.shipmentEvent.create({
              data: {
                shipmentId: shipment.id,
                status,
                courierStatus: created.courierStatus,
                messageBn: SHIPMENT_STATUS_LABELS_BN[status],
                source: "CREATE",
                dedupeKey: sha(`create:${created.trackingId}`),
                occurredAt: now,
              },
            });
            await this.advanceOrder(tx, order.id, status, actorId, `${COURIER_NAMES_BN[input.courier]} পার্সেল ${created.trackingId}`);
            await this.audit.record(
              {
                actorId,
                action: "shipment.create",
                entityType: "Order",
                entityId: order.id,
                metadata: {
                  orderNumber: order.orderNumber,
                  courier: input.courier,
                  trackingId: created.trackingId,
                  sandbox: provider.isSandbox(),
                  codAmount: paisaToTaka(codPaisa),
                },
                ...auditContext(req),
              },
              tx,
            );
          },
          { timeout: 20_000, maxWait: 10_000 },
        );
      } catch (e) {
        // The courier has a parcel we could not record: say so loudly (staff must cancel it in the courier panel).
        this.logger.error(
          {
            orderNumber: order.orderNumber,
            courier: input.courier,
            trackingId: created.trackingId,
            err: e instanceof Error ? e.message : String(e),
          },
          "parcel booked at the courier but not saved",
        );
        throw new AppError(
          HttpStatus.CONFLICT,
          "SHIPMENT_NOT_SAVED",
          `কুরিয়ারে পার্সেল (${created.trackingId}) তৈরি হয়েছে কিন্তু আমাদের সিস্টেমে সংরক্ষণ হয়নি। কুরিয়ার প্যানেল থেকে এটি বাতিল করুন।`,
        );
      }
    } finally {
      this.booking.delete(order.id);
    }
    this.events.emitChanged({ orderId: order.id, orderNumber: order.orderNumber });
    return this.listForOrder(order.orderNumber);
  }

  /**
   * Moves the order forward for a parcel status (never backwards, never cancel/return). COD cash is recorded as
   * collected when the order becomes DELIVERED. Call inside a transaction holding the order lock.
   */
  private async advanceOrder(tx: Tx, orderId: string, shipmentStatus: ShipmentStatus, actorId: string | null, note: string): Promise<void> {
    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: {
        id: true,
        status: true,
        paymentProvider: true,
        payments: { orderBy: { createdAt: "desc" }, select: { id: true, status: true } },
      },
    });
    let current = order.status;
    for (const to of orderStepsForShipment(order.status, shipmentStatus)) {
      await transitionOrder(tx, { id: order.id, status: current }, to, {
        actorId,
        note: `${note}: ${SHIPMENT_STATUS_LABELS_BN[shipmentStatus]}`,
      });
      current = to;
      if (to === "DELIVERED" && order.paymentProvider === "COD") {
        const p = order.payments.find((x) => x.status === "PENDING");
        if (p) await this.payments.applyProviderStatus(tx, p.id, "PAID", "COD_COLLECTION", undefined, actorId);
      }
    }
  }

  /** Re-reads one parcel from its courier and applies what changed. Returns true when anything changed. */
  async sync(shipmentId: string, source: ShipmentEventSource): Promise<boolean> {
    const s = await this.prisma.shipment.findUnique({ where: { id: shipmentId }, include: { order: { select: { orderNumber: true } } } });
    if (!s || !s.isActive) return false;
    let snap: ParcelSnapshot;
    try {
      snap = await this.providers[s.courier].fetchParcel({ trackingId: s.trackingId, consignmentId: s.consignmentId });
    } catch (e) {
      await this.prisma.shipment.update({ where: { id: s.id }, data: { lastSyncedAt: new Date() } });
      throw toAppError(e);
    }
    const changed = await this.apply(s.id, snap, source);
    if (changed) this.events.emitChanged({ orderId: s.orderId, orderNumber: s.order.orderNumber });
    return changed;
  }

  private async apply(shipmentId: string, snap: ParcelSnapshot, source: ShipmentEventSource): Promise<boolean> {
    return this.prisma.$transaction(
      async (tx) => {
        const s0 = await tx.shipment.findUniqueOrThrow({ where: { id: shipmentId }, select: { orderId: true } });
        await lockOrder(tx, s0.orderId);
        const s = await tx.shipment.findUniqueOrThrow({ where: { id: shipmentId } });
        const now = new Date();
        let changed = false;

        const rows = snap.updates.map((u: ParcelUpdate) => ({
          shipmentId: s.id,
          status: mapCourierStatus(s.courier, u.courierStatus),
          courierStatus: u.courierStatus,
          messageEn: u.messageEn?.slice(0, 500) ?? null,
          messageBn: u.messageBn?.slice(0, 500) ?? null,
          source,
          dedupeKey: sha(`msg:${u.courierStatus ?? ""}|${u.messageEn ?? ""}|${u.messageBn ?? ""}|${u.at.toISOString()}`),
          occurredAt: u.at,
        }));
        if (rows.length) {
          const r = await tx.shipmentEvent.createMany({ data: rows, skipDuplicates: true });
          if (r.count > 0) changed = true;
        }

        const mapped = mapCourierStatus(s.courier, snap.courierStatus);
        const data: Prisma.ShipmentUpdateInput = { lastSyncedAt: now };
        if (
          snap.deliveryCharge !== null &&
          (s.deliveryCharge === null || toPaisa(s.deliveryCharge) !== Math.round(snap.deliveryCharge * 100))
        ) {
          data.deliveryCharge = new Prisma.Decimal(snap.deliveryCharge);
          changed = true;
        }
        if (snap.courierStatus && snap.courierStatus !== s.courierStatus) {
          data.courierStatus = snap.courierStatus.slice(0, 64);
          changed = true;
        }
        if (mapped && mapped !== s.status) {
          data.status = mapped;
          if (mapped === "DELIVERED" || mapped === "PARTIALLY_DELIVERED") data.deliveredAt = now;
          await tx.shipmentEvent.createMany({
            data: [
              {
                shipmentId: s.id,
                status: mapped,
                courierStatus: snap.courierStatus,
                messageBn: SHIPMENT_STATUS_LABELS_BN[mapped],
                source,
                dedupeKey: sha(`status:${snap.courierStatus}`),
                occurredAt: now,
              },
            ],
            skipDuplicates: true,
          });
          changed = true;
        }
        await tx.shipment.update({ where: { id: s.id }, data });
        if (mapped && mapped !== s.status) {
          await this.advanceOrder(tx, s.orderId, mapped, null, `${COURIER_NAMES_BN[s.courier]} পার্সেল ${s.trackingId}`);
        }
        return changed;
      },
      { timeout: 20_000, maxWait: 10_000 },
    );
  }

  /** Staff: re-read now. */
  async refresh(orderNumber: string): Promise<AdminShipmentView[]> {
    const order = await this.orderByNumber(orderNumber);
    const active = order.shipments.find((s) => s.isActive);
    if (active) await this.sync(active.id, "MANUAL");
    return this.listForOrder(order.orderNumber);
  }

  /** Staff: cancel the active parcel (at the courier when it supports it) so a new one can be booked. */
  async cancel(orderNumber: string, reason: string, actorId: string, req: Request): Promise<AdminShipmentView[]> {
    const order = await this.orderByNumber(orderNumber);
    const active = order.shipments.find((s) => s.isActive);
    if (!active) throw new AppError(HttpStatus.NOT_FOUND, "NOT_FOUND", "এই অর্ডারে কোনো চালু পার্সেল নেই।");
    if (active.status === "DELIVERED" || active.status === "PARTIALLY_DELIVERED") {
      throw new AppError(HttpStatus.CONFLICT, "SHIPMENT_NOT_ALLOWED", "ডেলিভারি হয়ে যাওয়া পার্সেল বাতিল করা যায় না।");
    }
    const provider = this.providers[active.courier];
    let atCourier = false;
    if (provider.cancelParcel && !isTerminalShipmentStatus(active.status)) {
      try {
        await provider.cancelParcel({ trackingId: active.trackingId }, reason);
        atCourier = true;
      } catch (e) {
        // A sandbox parcel is never picked up, and the RedX sandbox answers 5xx to cancels: close it on our side only.
        if (!active.sandbox) throw toAppError(e);
      }
    }
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, order.id);
      await tx.shipment.update({
        where: { id: active.id },
        data: { isActive: false, ...(isTerminalShipmentStatus(active.status) ? {} : { status: "CANCELLED" as const }) },
      });
      await tx.shipmentEvent.create({
        data: {
          shipmentId: active.id,
          status: "CANCELLED",
          messageBn: atCourier ? "পার্সেল বাতিল করা হয়েছে" : "আমাদের সিস্টেমে পার্সেল বাতিল (কুরিয়ার প্যানেলেও বাতিল করুন)",
          source: "MANUAL",
          dedupeKey: sha(`cancel:${active.id}:${now.toISOString()}`),
          occurredAt: now,
        },
      });
      await this.audit.record(
        {
          actorId,
          action: "shipment.cancel",
          entityType: "Order",
          entityId: order.id,
          metadata: { orderNumber: order.orderNumber, courier: active.courier, trackingId: active.trackingId, atCourier, reason },
          ...auditContext(req),
        },
        tx,
      );
    });
    this.events.emitChanged({ orderId: order.id, orderNumber: order.orderNumber });
    return this.listForOrder(order.orderNumber);
  }

  /**
   * Courier webhook: authenticated by a shared secret, then used ONLY as a trigger to re-read the parcel from the
   * courier API. Unknown parcels are acknowledged and ignored (the courier must not retry forever).
   */
  async webhook(courier: CourierCode, token: string | undefined, payload: Record<string, unknown>): Promise<{ ok: true }> {
    const expected = courier === "REDX" ? this.cfg.redx.webhookToken : this.cfg.steadfast.webhookToken;
    if (!tokenMatches(expected, token)) throw new AppError(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "invalid webhook token");
    const ids = (courier === "REDX" ? [payload.tracking_number, payload.tracking_id] : [payload.tracking_code, payload.consignment_id])
      .filter((v) => typeof v === "string" || typeof v === "number")
      .map((v) => String(v).trim().slice(0, 64))
      .filter(Boolean);
    if (!ids.length) return { ok: true };
    const s = await this.prisma.shipment.findFirst({
      where: { courier, isActive: true, OR: [{ trackingId: { in: ids } }, { consignmentId: { in: ids } }] },
      select: { id: true, lastSyncedAt: true },
    });
    if (!s) return { ok: true };
    if (s.lastSyncedAt && Date.now() - s.lastSyncedAt.getTime() < MIN_RESYNC_MS) return { ok: true };
    try {
      await this.sync(s.id, "WEBHOOK");
    } catch (e) {
      this.logger.warn({ courier, shipmentId: s.id, err: e instanceof Error ? e.message : String(e) }, "webhook-triggered sync failed");
    }
    return { ok: true };
  }

  /** Background job: re-read active, unfinished parcels not synced within the interval (bounded batch). */
  async syncDue(now = new Date()): Promise<{ checked: number; changed: number; failed: number }> {
    const cutoff = new Date(now.getTime() - this.cfg.syncIntervalMs);
    const due = await this.prisma.shipment.findMany({
      where: {
        isActive: true,
        status: { notIn: ["DELIVERED", "PARTIALLY_DELIVERED", "RETURNED", "CANCELLED"] },
        OR: [{ lastSyncedAt: null }, { lastSyncedAt: { lt: cutoff } }],
      },
      orderBy: { lastSyncedAt: "asc" },
      select: { id: true, courier: true },
      take: 50,
    });
    let changed = 0;
    let failed = 0;
    for (const s of due) {
      if (!this.providers[s.courier].isConfigured()) continue;
      try {
        if (await this.sync(s.id, "POLL")) changed++;
      } catch {
        failed++;
      }
    }
    return { checked: due.length, changed, failed };
  }
}
