import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service";
import { readSetting } from "../../settings/setting-reader";
import type { SettingKey } from "../../settings/settings.registry";
import {
  WebhookVerificationError,
  type FetchStatusResult,
  type InitiateResult,
  type PaymentProvider,
  type PaymentProviderCode,
  type ProviderAvailability,
  type RefundResult,
  type VerifiedWebhookEvent,
} from "./payment-provider";

/** Wallet provider codes that work as manual "send money" (no merchant account). */
export const MANUAL_WALLET_PROVIDERS = ["BKASH", "NAGAD", "ROCKET"] as const;
export type ManualWalletProvider = (typeof MANUAL_WALLET_PROVIDERS)[number];

export const isManualWalletProvider = (code: string): code is ManualWalletProvider =>
  (MANUAL_WALLET_PROVIDERS as readonly string[]).includes(code);

/** Cache of the owner's wallet numbers: they change rarely and are read on every checkout page view. */
const CACHE_MS = 15_000;

/**
 * Manual mobile-wallet payment (bKash / Nagad / Rocket "Send Money"). There is no gateway and no money moves through
 * the system: the customer sends money to the store's personal wallet number, then submits their number and the
 * TrxID. The payment stays PENDING until staff check the wallet app and verify the proof; nothing here ever
 * reports PAID by itself. A wallet is offered only while the owner has entered its number (Settings → Payments).
 */
abstract class ManualWalletBase implements PaymentProvider {
  abstract readonly code: ManualWalletProvider;
  abstract readonly displayName: string;
  protected abstract readonly settingKey: SettingKey;

  private cached: { number: string | null; at: number } = { number: null, at: 0 };

  constructor(private readonly prisma: PrismaService) {}

  /** Reloads the store's wallet number when the cached value is stale (called before availability is read). */
  async refresh(): Promise<void> {
    if (Date.now() - this.cached.at < CACHE_MS && this.cached.at > 0) return;
    const value = await readSetting(this.prisma, this.settingKey);
    const number = typeof value === "string" && value.trim() !== "" ? value.trim() : null;
    this.cached = { number, at: Date.now() };
  }

  /** Forget the cached number (settings changed). */
  invalidate(): void {
    this.cached = { number: null, at: 0 };
  }

  /** The store's number for this wallet, or null when the owner has not entered one. */
  receiverNumber(): string | null {
    return this.cached.number;
  }

  availability(): ProviderAvailability {
    return this.cached.number ? { enabled: true, requiredEnv: [] } : { enabled: false, reason: "NOT_CONFIGURED", requiredEnv: [] };
  }

  async initiate(): Promise<InitiateResult> {
    // No gateway session: the order simply waits for the customer's proof and staff verification.
    return { status: "PENDING" };
  }

  verifyWebhook(): VerifiedWebhookEvent {
    throw new WebhookVerificationError(`${this.code} manual wallet has no webhooks`);
  }

  async fetchStatus(): Promise<FetchStatusResult> {
    return { status: "PENDING", raw: { note: "manual wallet: verified by staff" } };
  }

  async refund(): Promise<RefundResult> {
    // Like cash: staff send the money back from the wallet app and record it here.
    return { status: "SUCCEEDED" };
  }
}

@Injectable()
export class BkashPaymentProvider extends ManualWalletBase {
  readonly code = "BKASH" as const;
  readonly displayName = "bKash";
  protected readonly settingKey = "walletBkashNumber" as const;
  constructor(prisma: PrismaService) {
    super(prisma);
  }
}

@Injectable()
export class NagadPaymentProvider extends ManualWalletBase {
  readonly code = "NAGAD" as const;
  readonly displayName = "Nagad";
  protected readonly settingKey = "walletNagadNumber" as const;
  constructor(prisma: PrismaService) {
    super(prisma);
  }
}

@Injectable()
export class RocketPaymentProvider extends ManualWalletBase {
  readonly code = "ROCKET" as const;
  readonly displayName = "Rocket";
  protected readonly settingKey = "walletRocketNumber" as const;
  constructor(prisma: PrismaService) {
    super(prisma);
  }
}

export type ManualWalletAdapter = BkashPaymentProvider | NagadPaymentProvider | RocketPaymentProvider;
export type { PaymentProviderCode };
