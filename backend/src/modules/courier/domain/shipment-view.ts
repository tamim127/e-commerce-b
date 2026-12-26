import type { CourierCode, Prisma, ShipmentStatus } from "../../../generated/prisma/client";
import { paisaToTaka, toPaisa } from "../../checkout/domain/totals";
import { COURIER_NAMES_BN, SHIPMENT_STATUS_LABELS_BN } from "./courier-status";

/** Shipment rows as read for views: events oldest first. */
export const shipmentInclude = {
  events: { orderBy: [{ occurredAt: "asc" as const }, { createdAt: "asc" as const }] },
} satisfies Prisma.ShipmentInclude;
export type ShipmentRow = Prisma.ShipmentGetPayload<{ include: typeof shipmentInclude }>;

export interface ShipmentEventView {
  status: ShipmentStatus | null;
  label: string;
  at: string;
}

/** What the customer sees (tracking page, my orders): no COD amount, area ids or staff data. */
export interface PublicShipmentView {
  courier: CourierCode;
  courierName: string;
  trackingId: string;
  sandbox: boolean;
  status: ShipmentStatus;
  statusLabel: string;
  updatedAt: string;
  events: ShipmentEventView[];
}

export interface AdminShipmentView extends PublicShipmentView {
  id: string;
  consignmentId: string | null;
  courierStatus: string | null;
  isActive: boolean;
  codAmount: number;
  deliveryCharge: number | null;
  deliveryAreaId: number | null;
  deliveryArea: string | null;
  weightGrams: number;
  lastSyncedAt: string | null;
  createdAt: string;
  events: Array<ShipmentEventView & { source: string; courierStatus: string | null; messageEn: string | null }>;
}

function eventLabel(e: ShipmentRow["events"][number]): string {
  return e.messageBn ?? e.messageEn ?? (e.status ? SHIPMENT_STATUS_LABELS_BN[e.status] : (e.courierStatus ?? ""));
}

export function toPublicShipmentView(s: ShipmentRow): PublicShipmentView {
  return {
    courier: s.courier,
    courierName: COURIER_NAMES_BN[s.courier],
    trackingId: s.trackingId,
    sandbox: s.sandbox,
    status: s.status,
    statusLabel: SHIPMENT_STATUS_LABELS_BN[s.status],
    updatedAt: s.updatedAt.toISOString(),
    events: s.events.map((e) => ({ status: e.status, label: eventLabel(e), at: e.occurredAt.toISOString() })),
  };
}

export function toAdminShipmentView(s: ShipmentRow): AdminShipmentView {
  return {
    ...toPublicShipmentView(s),
    id: s.id,
    consignmentId: s.consignmentId,
    courierStatus: s.courierStatus,
    isActive: s.isActive,
    codAmount: paisaToTaka(toPaisa(s.codAmount)),
    deliveryCharge: s.deliveryCharge === null ? null : paisaToTaka(toPaisa(s.deliveryCharge)),
    deliveryAreaId: s.deliveryAreaId,
    deliveryArea: s.deliveryArea,
    weightGrams: s.weightGrams,
    lastSyncedAt: s.lastSyncedAt?.toISOString() ?? null,
    createdAt: s.createdAt.toISOString(),
    events: s.events.map((e) => ({
      status: e.status,
      label: eventLabel(e),
      at: e.occurredAt.toISOString(),
      source: e.source,
      courierStatus: e.courierStatus,
      messageEn: e.messageEn,
    })),
  };
}

/** The shipment to show for an order: the active one, else the latest. */
export function currentShipment<T extends { isActive: boolean; createdAt: Date }>(rows: readonly T[]): T | null {
  return rows.find((r) => r.isActive) ?? [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
}
