import { registerAs } from "@nestjs/config";
import type { ClassConstructor } from "class-transformer";
import { validateEnv } from "./validate-env";

/**
 * The pattern every module follows to add its own environment variables.
 *
 * ```ts
 * // src/modules/payments/payments.config.ts
 * class PaymentsEnv {
 *   @IsIn(["sandbox", "cod"]) PAYMENT_PROVIDER_DEFAULT = "cod";
 *   @IsOptional() @IsString() SSLCOMMERZ_STORE_ID?: string;
 * }
 * export const paymentsConfig = defineModuleConfig("payments", PaymentsEnv, (env) => ({
 *   defaultProvider: env.PAYMENT_PROVIDER_DEFAULT,
 *   sslcommerzStoreId: env.SSLCOMMERZ_STORE_ID,
 * }));
 * export type PaymentsConfig = ConfigType<typeof paymentsConfig>;
 *
 * // payments.module.ts
 * imports: [ConfigModule.forFeature(paymentsConfig)]
 * // payments.service.ts
 * constructor(@Inject(paymentsConfig.KEY) private readonly cfg: PaymentsConfig) {}
 * ```
 *
 * The env class is validated when the module is instantiated, so a bad value fails the boot with a list
 * of every problem. Document every new key in backend/.env.example (A01 owns it: ask via SHARED_EDITS.md).
 */
export function defineModuleConfig<E extends object, R extends Record<string, unknown>>(
  namespace: string,
  envClass: ClassConstructor<E>,
  map: (env: E) => R,
) {
  return registerAs(namespace, () => map(validateEnv(envClass, process.env, namespace)));
}
