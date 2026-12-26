import type { CourierCode, OrderStatus, ShipmentStatus } from "../../../generated/prisma/client";

/**
 * Courier status codes -> our ShipmentStatus.
 * - RedX: webhook "MAPPED_STATUS" table of the RedX OpenAPI page, plus "pickup-pending" (parcel info sample) and "cancelled"
 *   (PATCH /parcels new_value). A code we do not know maps to null: the shipment keeps its last known status.
 * - Steadfast: delivery_status values of the Steadfast API v1 document.
 */
const REDX: Readonly<Record<string, ShipmentStatus>> = {
  "pickup-pending": "PICKUP_PENDING",
  "ready-for-delivery": "IN_TRANSIT",
  "agent-area-change": "IN_TRANSIT",
  "delivery-in-progress": "OUT_FOR_DELIVERY",
  "agent-hold": "HOLD",
  delivered: "DELIVERED",
  // Paid out to the merchant after delivery.
  paid: "DELIVERED",
  "agent-returning": "RETURNING",
  returned: "RETURNED",
  cancelled: "CANCELLED",
};

const STEADFAST: Readonly<Record<string, ShipmentStatus>> = {
  in_review: "CREATED",
  pending: "IN_TRANSIT",
  hold: "HOLD",
  delivered_approval_pending: "DELIVERED",
  delivered: "DELIVERED",
  partial_delivered_approval_pending: "PARTIALLY_DELIVERED",
  partial_delivered: "PARTIALLY_DELIVERED",
  cancelled_approval_pending: "RETURNING",
  // "Consignment is cancelled and balance updated": the parcel goes back to the merchant.
  cancelled: "RETURNED",
  unknown_approval_pending: "UNKNOWN",
  unknown: "UNKNOWN",
};

export function mapCourierStatus(courier: CourierCode, code: string | null | undefined): ShipmentStatus | null {
  if (!code) return null;
  const key = code.trim().toLowerCase();
  const table = courier === "REDX" ? REDX : STEADFAST;
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : null;
}

/** Final parcel states: no more syncing. */
const TERMINAL: ReadonlySet<ShipmentStatus> = new Set(["DELIVERED", "PARTIALLY_DELIVERED", "RETURNED", "CANCELLED"]);

export function isTerminalShipmentStatus(s: ShipmentStatus): boolean {
  return TERMINAL.has(s);
}

/** Parcel states in which the goods are with the courier (order counts as SHIPPED). */
const WITH_COURIER: ReadonlySet<ShipmentStatus> = new Set([
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "HOLD",
  "DELIVERED",
  "PARTIALLY_DELIVERED",
  "RETURNING",
]);

/**
 * Order transitions a parcel update may make on its own (forward only, never cancel/return: a returned parcel needs a
 * staff decision about restocking). Returns the statuses to step through, in order, from the order's current status.
 */
export function orderStepsForShipment(order: OrderStatus, shipment: ShipmentStatus): OrderStatus[] {
  const steps: OrderStatus[] = [];
  let cur = order;
  if (cur === "CONFIRMED" && (shipment === "CREATED" || shipment === "PICKUP_PENDING" || WITH_COURIER.has(shipment))) {
    steps.push("PROCESSING");
    cur = "PROCESSING";
  }
  if (cur === "PROCESSING" && WITH_COURIER.has(shipment)) {
    steps.push("SHIPPED");
    cur = "SHIPPED";
  }
  if (cur === "SHIPPED" && shipment === "DELIVERED") steps.push("DELIVERED");
  return steps;
}

export const SHIPMENT_STATUS_LABELS_BN: Readonly<Record<ShipmentStatus, string>> = {
  CREATED: "কুরিয়ারে বুকিং হয়েছে",
  PICKUP_PENDING: "কুরিয়ার পিকআপের অপেক্ষায়",
  IN_TRANSIT: "কুরিয়ারের কাছে, পথে আছে",
  OUT_FOR_DELIVERY: "ডেলিভারির জন্য বের হয়েছে",
  HOLD: "কুরিয়ারে সাময়িক হোল্ড",
  DELIVERED: "পৌঁছে গেছে",
  PARTIALLY_DELIVERED: "আংশিক ডেলিভারি হয়েছে",
  RETURNING: "ফেরত আসছে",
  RETURNED: "ফেরত এসেছে",
  CANCELLED: "পার্সেল বাতিল",
  UNKNOWN: "অবস্থা জানা যাচ্ছে না",
};

export const COURIER_NAMES_BN: Readonly<Record<CourierCode, string>> = {
  REDX: "রেডএক্স (RedX)",
  STEADFAST: "স্টেডফাস্ট (Steadfast)",
};
