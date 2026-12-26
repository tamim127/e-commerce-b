-- CreateEnum
CREATE TYPE "StockAlertStatus" AS ENUM ('PENDING', 'NOTIFIED');

-- AlterEnum
ALTER TYPE "CampaignType" ADD VALUE 'DAILY_DEAL';

-- AlterTable
ALTER TABLE "coupons" ADD COLUMN     "first_order_only" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "is_public" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "stock_alerts" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "variant_id" UUID,
    "user_id" UUID,
    "email" VARCHAR(254) NOT NULL,
    "status" "StockAlertStatus" NOT NULL DEFAULT 'PENDING',
    "notified_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "stock_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stock_alerts_product_id_status_idx" ON "stock_alerts"("product_id", "status");

-- CreateIndex
CREATE INDEX "stock_alerts_variant_id_idx" ON "stock_alerts"("variant_id");

-- CreateIndex
CREATE INDEX "stock_alerts_user_id_idx" ON "stock_alerts"("user_id");

-- CreateIndex
CREATE INDEX "stock_alerts_email_idx" ON "stock_alerts"("email");

-- CreateIndex
CREATE INDEX "stock_alerts_status_created_at_idx" ON "stock_alerts"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "stock_alerts_with_variant" ON "stock_alerts"("product_id", "variant_id", "email") WHERE (variant_id IS NOT NULL);

-- CreateIndex
CREATE UNIQUE INDEX "stock_alerts_without_variant" ON "stock_alerts"("product_id", "email") WHERE (variant_id IS NULL);

-- AddForeignKey
ALTER TABLE "stock_alerts" ADD CONSTRAINT "stock_alerts_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_alerts" ADD CONSTRAINT "stock_alerts_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_alerts" ADD CONSTRAINT "stock_alerts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
