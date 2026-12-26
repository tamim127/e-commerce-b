-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "campaign_id" UUID;

-- CreateIndex
CREATE INDEX "order_items_campaign_id_idx" ON "order_items"("campaign_id");

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;
