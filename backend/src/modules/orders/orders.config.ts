import type { ConfigType } from "@nestjs/config";
import { IsBoolean, IsInt, IsOptional, IsString, Matches, Max, Min, MinLength } from "class-validator";
import { defineModuleConfig } from "../../config/define-module-config";
import { EnvBoolean, EnvInt } from "../../config/env.transforms";

/** Environment for orders, checkout and payments (documented in backend/.env.example via A01 and engineering/PAYMENTS.md). */
class OrdersEnv {
  /** Order number prefix (business decision; default KB = KroyBela). */
  @Matches(/^[A-Za-z]{1,6}$/, { message: "ORDER_NUMBER_PREFIX must be 1-6 letters" })
  ORDER_NUMBER_PREFIX: string = "KB";

  @EnvBoolean()
  @IsBoolean()
  PAYMENT_COD_ENABLED: boolean = true;

  /** Dev/test only simulated gateway; refused when NODE_ENV=production regardless of this flag. */
  @EnvBoolean()
  @IsBoolean()
  PAYMENT_SANDBOX_ENABLED: boolean = false;

  /** HMAC secret for sandbox webhooks (>= 16 chars). Required when the sandbox is enabled. */
  @IsOptional()
  @IsString()
  @MinLength(16)
  PAYMENT_SANDBOX_SECRET?: string;

  /** Unpaid prepaid orders are cancelled (stock released) after this many minutes. */
  @EnvInt()
  @IsInt()
  @Min(5)
  @Max(7 * 24 * 60)
  PAYMENT_PENDING_TTL_MINUTES: number = 60;

  /** Order attempts one phone number or one email may make per ORDER_CONTACT_WINDOW_MINUTES (order spam, H2). */
  @EnvInt()
  @IsInt()
  @Min(1)
  ORDER_CONTACT_LIMIT: number = 6;

  @EnvInt()
  @IsInt()
  @Min(1)
  @Max(1440)
  ORDER_CONTACT_WINDOW_MINUTES: number = 60;

  /** How often the unpaid-order expiry and COD auto-cancel jobs run. */
  @EnvInt()
  @IsInt()
  @Min(1)
  @Max(1440)
  ORDER_JOBS_INTERVAL_MINUTES: number = 5;

  /** Track-order limit per IP per 10 minutes (API_CONTRACTS: 10/10min). */
  @EnvInt()
  @IsInt()
  @Min(1)
  TRACK_ORDER_LIMIT: number = 10;
}

export const ordersConfig = defineModuleConfig("orders", OrdersEnv, (env) => ({
  orderNumberPrefix: env.ORDER_NUMBER_PREFIX.toUpperCase(),
  codEnabled: env.PAYMENT_COD_ENABLED,
  sandboxEnabled: env.PAYMENT_SANDBOX_ENABLED,
  pendingTtlMinutes: env.PAYMENT_PENDING_TTL_MINUTES,
  trackOrderLimit: env.TRACK_ORDER_LIMIT,
  contactLimit: env.ORDER_CONTACT_LIMIT,
  contactWindowMs: env.ORDER_CONTACT_WINDOW_MINUTES * 60_000,
  jobsIntervalMs: env.ORDER_JOBS_INTERVAL_MINUTES * 60_000,
}));
export type OrdersConfig = ConfigType<typeof ordersConfig>;
