-- CreateEnum
CREATE TYPE "CourierCode" AS ENUM ('REDX', 'STEADFAST');

-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('CREATED', 'PICKUP_PENDING', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'HOLD', 'DELIVERED', 'PARTIALLY_DELIVERED', 'RETURNING', 'RETURNED', 'CANCELLED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ShipmentEventSource" AS ENUM ('CREATE', 'WEBHOOK', 'POLL', 'MANUAL');

-- CreateTable
CREATE TABLE "shipments" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "courier" "CourierCode" NOT NULL,
    "sandbox" BOOLEAN NOT NULL DEFAULT false,
    "tracking_id" VARCHAR(64) NOT NULL,
    "consignment_id" VARCHAR(64),
    "status" "ShipmentStatus" NOT NULL DEFAULT 'CREATED',
    "courier_status" VARCHAR(64),
    "cod_amount" DECIMAL(12,2) NOT NULL,
    "delivery_charge" DECIMAL(12,2),
    "delivery_area_id" INTEGER,
    "delivery_area" VARCHAR(120),
    "weight_grams" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID,
    "last_synced_at" TIMESTAMPTZ(3),
    "delivered_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipment_events" (
    "id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "status" "ShipmentStatus",
    "courier_status" VARCHAR(64),
    "message_en" VARCHAR(500),
    "message_bn" VARCHAR(500),
    "source" "ShipmentEventSource" NOT NULL,
    "dedupe_key" VARCHAR(64) NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shipment_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "shipments_order_id_created_at_idx" ON "shipments"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "shipments_is_active_last_synced_at_idx" ON "shipments"("is_active", "last_synced_at");

-- CreateIndex
CREATE INDEX "shipments_courier_tracking_id_idx" ON "shipments"("courier", "tracking_id");

-- CreateIndex
CREATE INDEX "shipment_events_shipment_id_occurred_at_idx" ON "shipment_events"("shipment_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "shipment_events_shipment_id_dedupe_key_key" ON "shipment_events"("shipment_id", "dedupe_key");

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_events" ADD CONSTRAINT "shipment_events_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One active parcel per order (a replaced or cancelled parcel is set inactive first).
CREATE UNIQUE INDEX "shipments_one_active_per_order" ON "shipments"("order_id") WHERE "is_active";
