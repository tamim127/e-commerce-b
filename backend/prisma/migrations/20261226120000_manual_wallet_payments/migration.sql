-- AlterEnum
ALTER TYPE "PaymentProvider" ADD VALUE 'ROCKET';

-- CreateEnum
CREATE TYPE "PaymentWallet" AS ENUM ('BKASH', 'NAGAD', 'ROCKET');

-- CreateEnum
CREATE TYPE "PaymentProofPurpose" AS ENUM ('FULL_PAYMENT', 'DELIVERY_ADVANCE');

-- CreateEnum
CREATE TYPE "PaymentProofStatus" AS ENUM ('SUBMITTED', 'VERIFIED', 'REJECTED');

-- CreateTable
CREATE TABLE "payment_proofs" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "payment_id" UUID,
    "purpose" "PaymentProofPurpose" NOT NULL,
    "wallet" "PaymentWallet" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "sender_number" VARCHAR(20) NOT NULL,
    "receiver_number" VARCHAR(20) NOT NULL,
    "trx_id" VARCHAR(40) NOT NULL,
    "status" "PaymentProofStatus" NOT NULL DEFAULT 'SUBMITTED',
    "review_note" VARCHAR(300),
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payment_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_proofs_order_id_idx" ON "payment_proofs"("order_id");

-- CreateIndex
CREATE INDEX "payment_proofs_status_created_at_idx" ON "payment_proofs"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_proofs_wallet_trx_id_key" ON "payment_proofs"("wallet", "trx_id");

-- AddForeignKey
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
