import type { ConfigType } from "@nestjs/config";
import { IsBoolean, IsInt, IsOptional, IsString, Max, Min, MinLength } from "class-validator";
import { defineModuleConfig } from "../../config/define-module-config";
import { EnvBoolean, EnvInt } from "../../config/env.transforms";

/**
 * Courier credentials and switches. Secrets come only from the environment (backend/.env, deploy/local-tunnel/.env.live).
 *
 * Safety:
 * - RedX defaults to its SANDBOX host. The live host is used only with REDX_SANDBOX=false AND a REDX_LIVE_TOKEN.
 * - Steadfast has no sandbox: every created consignment is a real parcel on the owner's verified account. Creating one
 *   is refused unless STEADFAST_CREATE_ENABLED=true AND NODE_ENV=production. Status reads are always allowed.
 */
class CourierEnv {
  @EnvBoolean()
  @IsBoolean()
  REDX_SANDBOX: boolean = true;

  @IsOptional()
  @IsString()
  REDX_SANDBOX_TOKEN?: string;

  @IsOptional()
  @IsString()
  REDX_LIVE_TOKEN?: string;

  /** RedX pickup store id (GET /pickup/stores). Optional: RedX uses the account's default store when omitted. */
  @IsOptional()
  @EnvInt()
  @IsInt()
  @Min(1)
  REDX_PICKUP_STORE_ID?: number;

  /** Secret in the RedX callback URL (?token=...). Webhook is refused while unset. */
  @IsOptional()
  @IsString()
  @MinLength(24)
  REDX_WEBHOOK_TOKEN?: string;

  @IsOptional()
  @IsString()
  STEADFAST_API_KEY?: string;

  @IsOptional()
  @IsString()
  STEADFAST_SECRET_KEY?: string;

  @EnvBoolean()
  @IsBoolean()
  STEADFAST_CREATE_ENABLED: boolean = false;

  /** Bearer token Steadfast sends with its webhook (set in the Steadfast portal). Webhook is refused while unset. */
  @IsOptional()
  @IsString()
  @MinLength(24)
  STEADFAST_WEBHOOK_TOKEN?: string;

  /** How often active parcels are re-read from the courier (webhooks make it faster; polling is the safety net). */
  @EnvInt()
  @IsInt()
  @Min(2)
  @Max(720)
  COURIER_SYNC_INTERVAL_MINUTES: number = 15;

  /** Default parcel weight when staff leave it empty. */
  @EnvInt()
  @IsInt()
  @Min(50)
  @Max(30_000)
  COURIER_DEFAULT_WEIGHT_GRAMS: number = 500;
}

export const REDX_SANDBOX_BASE = "https://sandbox.redx.com.bd/v1.0.0-beta";
export const REDX_LIVE_BASE = "https://openapi.redx.com.bd/v1.0.0-beta";
export const STEADFAST_BASE = "https://portal.packzy.com/api/v1";

export const courierConfig = defineModuleConfig("courier", CourierEnv, (env) => {
  const redxSandbox = env.REDX_SANDBOX || !env.REDX_LIVE_TOKEN;
  const redxToken = redxSandbox ? env.REDX_SANDBOX_TOKEN : env.REDX_LIVE_TOKEN;
  return {
    redx: {
      sandbox: redxSandbox,
      baseUrl: redxSandbox ? REDX_SANDBOX_BASE : REDX_LIVE_BASE,
      token: redxToken?.trim() || null,
      pickupStoreId: env.REDX_PICKUP_STORE_ID ?? null,
      webhookToken: env.REDX_WEBHOOK_TOKEN ?? null,
    },
    steadfast: {
      baseUrl: STEADFAST_BASE,
      apiKey: env.STEADFAST_API_KEY?.trim() || null,
      secretKey: env.STEADFAST_SECRET_KEY?.trim() || null,
      createEnabled: env.STEADFAST_CREATE_ENABLED && process.env.NODE_ENV === "production",
      webhookToken: env.STEADFAST_WEBHOOK_TOKEN ?? null,
    },
    syncIntervalMs: env.COURIER_SYNC_INTERVAL_MINUTES * 60_000,
    defaultWeightGrams: env.COURIER_DEFAULT_WEIGHT_GRAMS,
  };
});
export type CourierConfig = ConfigType<typeof courierConfig>;
