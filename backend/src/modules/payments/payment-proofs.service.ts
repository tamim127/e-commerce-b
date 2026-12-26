import { HttpStatus, Injectable } from "@nestjs/common";
import { AppError } from "../../common/contracts";
import { Prisma, type PaymentProof, type PaymentProofPurpose, type PaymentWallet } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { paisaToDecimalString, toPaisa } from "../checkout/domain/totals";
import { lockOrder } from "../orders/order-transitions";
import { normalizePhone } from "../auth/phone.util";
import { PaymentsService } from "./payments.service";
import { isManualWalletProvider, type ManualWalletProvider } from "./providers/manual-wallet.provider";

type Tx = Prisma.TransactionClient;

/** A customer's wallet number: Bangladeshi mobile, 11 digits (12 for Rocket's check digit). */
export const SENDER_NUMBER = /^01[3-9][0-9]{8,9}$/;
/** bKash/Nagad/Rocket transaction ids are 8-12 letters and digits; allow a little more room. */
export const TRX_ID = /^[A-Z0-9]{6,20}$/;

export const PROVIDER_TO_WALLET: Record<ManualWalletProvider, PaymentWallet> = { BKASH: "BKASH", NAGAD: "NAGAD", ROCKET: "ROCKET" };

export interface ProofInput {
  senderNumber: string;
  trxId: string;
}

export interface PaymentProofView {
  id: string;
  purpose: PaymentProofPurpose;
  wallet: PaymentWallet;
  amount: number;
  senderNumber: string;
  receiverNumber: string;
  trxId: string;
  status: "SUBMITTED" | "VERIFIED" | "REJECTED";
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

const fieldError = (field: string, message: string) =>
  new AppError(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", message, { fieldErrors: { [field]: message } });

/** Validates and normalises what the customer typed; the error keys match the checkout form (`proof.*`). */
export function normaliseProofInput(raw: { senderNumber?: unknown; trxId?: unknown }): ProofInput {
  const senderNumber = typeof raw.senderNumber === "string" ? normalizePhone(raw.senderNumber) : "";
  if (!SENDER_NUMBER.test(senderNumber))
    throw fieldError("proof.senderNumber", "আপনার বিকাশ/নগদ/রকেট নম্বর সঠিকভাবে লিখুন (যেমন 01712345678)।");
  const trxId = typeof raw.trxId === "string" ? raw.trxId.replace(/\s+/g, "").toUpperCase() : "";
  if (!TRX_ID.test(trxId)) throw fieldError("proof.trxId", "TrxID সঠিকভাবে লিখুন (৬–২০টি অক্ষর বা সংখ্যা, যেমন 8N7A6D5EE4)।");
  return { senderNumber, trxId };
}

export function toProofView(p: PaymentProof): PaymentProofView {
  return {
    id: p.id,
    purpose: p.purpose,
    wallet: p.wallet,
    amount: Number(p.amount),
    senderNumber: p.senderNumber,
    receiverNumber: p.receiverNumber,
    trxId: p.trxId,
    status: p.status,
    reviewNote: p.reviewNote,
    reviewedAt: p.reviewedAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
  };
}

/**
 * Manual wallet payments: records what the customer says they sent and lets staff verify or reject it.
 * A proof never moves money or marks anything paid on its own; only `verify` (staff, after checking the wallet app) does.
 */
@Injectable()
export class PaymentProofsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly audit: AuditService,
  ) {}

  /** Wallet enum for a provider code, or null when the provider is not a manual wallet. */
  walletFor(provider: string): PaymentWallet | null {
    return isManualWalletProvider(provider) ? PROVIDER_TO_WALLET[provider] : null;
  }

  /** Provider code for a wallet enum (BKASH -> "BKASH"). */
  providerFor(wallet: PaymentWallet): ManualWalletProvider {
    return wallet;
  }

  /** The store's number for a wallet; throws 422 when the owner has not set one (the wallet is then not offered). */
  async receiverFor(wallet: PaymentWallet): Promise<string> {
    await this.payments.provider(wallet).refresh?.();
    const receiver = this.payments.walletReceiver(wallet);
    if (!receiver) {
      throw new AppError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        "PAYMENT_METHOD_UNAVAILABLE",
        "এই পেমেন্ট পদ্ধতিটি এখন চালু নেই। অন্য একটি পদ্ধতি বেছে নিন।",
        {
          details: { method: wallet.toLowerCase(), reason: "NOT_CONFIGURED" },
        },
      );
    }
    return receiver;
  }

  /** One TrxID can back one proof per wallet: a reused id is refused with a clear message. */
  async assertTrxFree(db: Tx | PrismaService, wallet: PaymentWallet, trxId: string): Promise<void> {
    const used = await db.paymentProof.findUnique({ where: { wallet_trxId: { wallet, trxId } }, select: { id: true } });
    if (used) {
      throw new AppError(HttpStatus.CONFLICT, "TRX_ALREADY_USED", "এই TrxID আগেই ব্যবহার করা হয়েছে। আপনার সঠিক TrxID দিন।", {
        fieldErrors: { "proof.trxId": "এই TrxID আগেই ব্যবহার করা হয়েছে।" },
      });
    }
  }

  /** Stores a proof inside the caller's transaction (order placement or resubmission). */
  async createInTx(
    tx: Tx,
    p: {
      orderId: string;
      paymentId: string | null;
      purpose: PaymentProofPurpose;
      wallet: PaymentWallet;
      amountPaisa: number;
      receiver: string;
      input: ProofInput;
    },
  ): Promise<PaymentProof> {
    await this.assertTrxFree(tx, p.wallet, p.input.trxId);
    return tx.paymentProof.create({
      data: {
        orderId: p.orderId,
        paymentId: p.paymentId,
        purpose: p.purpose,
        wallet: p.wallet,
        amount: paisaToDecimalString(p.amountPaisa),
        senderNumber: p.input.senderNumber,
        receiverNumber: p.receiver,
        trxId: p.input.trxId,
      },
    });
  }

  /** Turns a unique-index race on (wallet, TrxID) into the same friendly 409. */
  static mapUniqueViolation(err: unknown): never | void {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002" &&
      String(err.meta?.modelName ?? "") === "PaymentProof"
    ) {
      throw new AppError(HttpStatus.CONFLICT, "TRX_ALREADY_USED", "এই TrxID আগেই ব্যবহার করা হয়েছে। আপনার সঠিক TrxID দিন।", {
        fieldErrors: { "proof.trxId": "এই TrxID আগেই ব্যবহার করা হয়েছে।" },
      });
    }
  }

  async forOrder(orderId: string): Promise<PaymentProofView[]> {
    const rows = await this.prisma.paymentProof.findMany({ where: { orderId }, orderBy: { createdAt: "asc" } });
    return rows.map(toProofView);
  }

  /** Staff confirmed in the wallet app that the money arrived. A full payment becomes PAID and confirms the order. */
  async verify(proofId: string, actorId: string): Promise<PaymentProofView> {
    const proof = await this.prisma.paymentProof.findUnique({ where: { id: proofId } });
    if (!proof) throw new AppError(HttpStatus.NOT_FOUND, "NOT_FOUND", "পেমেন্টের তথ্য পাওয়া যায়নি।");
    const updated = await this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, proof.orderId);
      const claimed = await tx.paymentProof.updateMany({
        where: { id: proofId, status: "SUBMITTED" },
        data: { status: "VERIFIED", reviewedById: actorId, reviewedAt: new Date(), reviewNote: null },
      });
      if (claimed.count === 0) {
        throw new AppError(HttpStatus.CONFLICT, "CONFLICT", "এই পেমেন্ট আগেই যাচাই বা বাতিল করা হয়েছে।");
      }
      if (proof.purpose === "FULL_PAYMENT" && proof.paymentId) {
        const r = await this.payments.applyProviderStatus(tx, proof.paymentId, "PAID", "MANUAL_VERIFY", toPaisa(proof.amount), actorId);
        if (!r.changed && r.status !== "PAID") {
          throw new AppError(HttpStatus.CONFLICT, "CONFLICT", "এই অর্ডারের পেমেন্ট এখন যাচাই করা যাচ্ছে না। অর্ডারের অবস্থা দেখুন।", {
            details: { note: r.note },
          });
        }
      }
      await this.audit.record(
        {
          actorId,
          action: "payment.proof.verify",
          entityType: "PaymentProof",
          entityId: proofId,
          metadata: { orderId: proof.orderId, purpose: proof.purpose, wallet: proof.wallet, amount: Number(proof.amount) },
        },
        tx,
      );
      return tx.paymentProof.findUniqueOrThrow({ where: { id: proofId } });
    });
    return toProofView(updated);
  }

  /** Staff could not find the payment. A full payment fails (the customer can send a new proof); a delivery advance can be resent. */
  async reject(proofId: string, actorId: string, note: string | undefined): Promise<PaymentProofView> {
    const proof = await this.prisma.paymentProof.findUnique({ where: { id: proofId } });
    if (!proof) throw new AppError(HttpStatus.NOT_FOUND, "NOT_FOUND", "পেমেন্টের তথ্য পাওয়া যায়নি।");
    const reason = (note ?? "").trim().slice(0, 300) || null;
    const updated = await this.prisma.$transaction(async (tx) => {
      await lockOrder(tx, proof.orderId);
      const claimed = await tx.paymentProof.updateMany({
        where: { id: proofId, status: "SUBMITTED" },
        data: { status: "REJECTED", reviewedById: actorId, reviewedAt: new Date(), reviewNote: reason },
      });
      if (claimed.count === 0) {
        throw new AppError(HttpStatus.CONFLICT, "CONFLICT", "এই পেমেন্ট আগেই যাচাই বা বাতিল করা হয়েছে।");
      }
      if (proof.purpose === "FULL_PAYMENT" && proof.paymentId) {
        await this.payments.applyProviderStatus(tx, proof.paymentId, "FAILED", "SYSTEM", undefined, actorId);
        await tx.payment.update({
          where: { id: proof.paymentId },
          data: { failureCode: "PROOF_REJECTED", failureMessage: reason ?? "পেমেন্ট যাচাই করা যায়নি। সঠিক TrxID দিয়ে আবার চেষ্টা করুন।" },
        });
      }
      await this.audit.record(
        {
          actorId,
          action: "payment.proof.reject",
          entityType: "PaymentProof",
          entityId: proofId,
          metadata: { orderId: proof.orderId, purpose: proof.purpose, wallet: proof.wallet, reason },
        },
        tx,
      );
      return tx.paymentProof.findUniqueOrThrow({ where: { id: proofId } });
    });
    return toProofView(updated);
  }

  /** True when COD orders must pay the delivery charge in advance and at least one wallet number is set. */
  async codAdvanceActive(): Promise<boolean> {
    if ((await this.payments.codAdvanceMode()) !== "delivery") return false;
    const views = await this.payments.listMethods();
    return views.some((m) => m.provider === "COD" && m.advance);
  }

  /** Proofs waiting for staff (dashboard count). */
  pendingCount(): Promise<number> {
    return this.prisma.paymentProof.count({ where: { status: "SUBMITTED" } });
  }
}
