import type { ConfigType } from "@nestjs/config";
import { IsBoolean, IsInt, IsOptional, IsString, IsUrl, Max, Min, MinLength } from "class-validator";
import * as path from "node:path";
import { defineModuleConfig } from "../../config/define-module-config";
import { EnvBoolean, EnvInt } from "../../config/env.transforms";

/** Environment for the commerce modules (A04). Documented in engineering/contracts/api-commerce.md. */
class CommerceEnv {
  /** Directory for uploaded images (local MediaStorage). Default: <backend>/uploads. */
  @IsOptional()
  @IsString()
  MEDIA_ROOT?: string;

  /** Optional Next.js revalidation webhook called (best effort) after catalogue/campaign changes. */
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ["http", "https"] })
  STOREFRONT_REVALIDATE_URL?: string;

  @IsOptional()
  @IsString()
  @MinLength(16)
  STOREFRONT_REVALIDATE_SECRET?: string;

  @IsOptional()
  @EnvBoolean()
  @IsBoolean()
  COOKIE_SECURE?: boolean;

  @IsOptional()
  @EnvInt()
  @IsInt()
  @Min(1)
  @Max(365)
  CART_TTL_DAYS?: number;

  @IsOptional()
  @IsString()
  NODE_ENV?: string;
}

export const commerceConfig = defineModuleConfig("commerce", CommerceEnv, (env) => ({
  mediaRoot: path.resolve(env.MEDIA_ROOT || path.join(process.cwd(), "uploads")),
  revalidateUrl: env.STOREFRONT_REVALIDATE_URL,
  revalidateSecret: env.STOREFRONT_REVALIDATE_SECRET,
  cookieSecure: env.COOKIE_SECURE ?? env.NODE_ENV === "production",
  cartTtlDays: env.CART_TTL_DAYS ?? 30,
}));
export type CommerceConfig = ConfigType<typeof commerceConfig>;
