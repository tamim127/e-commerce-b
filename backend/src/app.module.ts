import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";
import { appConfig, buildAppConfig, type AppConfig } from "./config/app.config";
import { buildLoggerParams } from "./common/logger.config";
import { CommonModule } from "./common/common.module";
import { RedisModule } from "./common/redis/redis.module";
import { ResilientThrottlerStorage } from "./common/redis/throttler-storage";
import { ClientIpThrottlerGuard } from "./common/throttle";
import { PrismaModule } from "./prisma/prisma.module";
import { HealthModule } from "./modules/health/health.module";
import { AuditModule } from "./modules/audit/audit.module";
import { AdminDashboardModule } from "./modules/admin-dashboard/admin-dashboard.module";
import { CommunicationModule } from "./modules/communication/communication.module";
import { ContentModule } from "./modules/content/content.module";
import { SettingsModule } from "./modules/settings/settings.module";
import { AuthModule } from "./modules/auth/auth.module";
import { MailModule } from "./modules/mail/mail.module";
import { RolesModule } from "./modules/roles/roles.module";
import { UsersModule } from "./modules/users/users.module";
import { OrdersModule } from "./modules/orders/orders.module";
import { CommerceModule } from "./modules/catalog/commerce.module";
import { JobsModule } from "./modules/jobs/jobs.module";
import { CourierModule } from "./modules/courier/courier.module";

/** Infrastructure (Agent 01). Do not edit from other modules. */
const infrastructure = [
  ConfigModule.forRoot({
    isGlobal: true,
    cache: true,
    envFilePath: [".env"],
    load: [appConfig],
    // Fail fast on boot: throws EnvValidationError listing every invalid/missing core key.
    validate: (env) => {
      buildAppConfig(env);
      return env;
    },
  }),
  LoggerModule.forRootAsync({ inject: [appConfig.KEY], useFactory: (cfg: AppConfig) => buildLoggerParams(cfg) }),
  RedisModule,
  ThrottlerModule.forRootAsync({
    imports: [RedisModule],
    inject: [appConfig.KEY, ResilientThrottlerStorage],
    // Redis-backed counters when REDIS_URL is set (shared across instances), in-memory otherwise (D11).
    useFactory: (cfg: AppConfig, storage: ResilientThrottlerStorage) => ({
      storage,
      throttlers: [{ name: "default", ttl: cfg.throttle.global.ttlMs, limit: cfg.throttle.global.limit }],
      skipIf: () => !cfg.throttle.enabled,
      errorMessage: "RATE_LIMITED",
    }),
  }),
  PrismaModule,
  CommonModule,
];

/**
 * Feature modules: ONE line per module. Agents add their own line here (shared-edit protocol: log it in
 * engineering/SHARED_EDITS.md). Keep the list alphabetical after Health/Audit to avoid edit collisions.
 */
// prettier-ignore
const features = [
  HealthModule,
  AuditModule,
  AdminDashboardModule,
  CommunicationModule,
  ContentModule,
  SettingsModule,
  AuthModule,
  MailModule,
  RolesModule,
  UsersModule,
  OrdersModule,
  CommerceModule,
  JobsModule,
  CourierModule,
];

@Module({
  imports: [...infrastructure, ...features],
  providers: [{ provide: APP_GUARD, useClass: ClientIpThrottlerGuard }],
})
export class AppModule {}
