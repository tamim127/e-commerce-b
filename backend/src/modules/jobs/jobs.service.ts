import { Inject, Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { RedisService } from "../../common/redis/redis.service";
import { appConfig, type AppConfig } from "../../config/app.config";
import { courierConfig, type CourierConfig } from "../courier/courier.config";
import { CourierService } from "../courier/courier.service";
import { OrdersService } from "../orders/orders.service";
import { ordersConfig, type OrdersConfig } from "../orders/orders.config";
import { RetentionService } from "./retention.service";

export type JobName = "expire-unpaid" | "cod-auto-cancel" | "retention" | "courier-sync";

const RETENTION_INTERVAL_MS = 6 * 3_600_000;

/**
 * In-process scheduler (no extra dependency). Every job is idempotent and bounded, and runs under a short Redis lock
 * (`SET NX PX`) so several API instances do not do the same work at once (without Redis: single instance, no lock).
 * Timers are unref'd and cleared on shutdown. Off when JOBS_ENABLED=false (default off in NODE_ENV=test).
 *
 * - expire-unpaid: cancels prepaid orders whose payment window passed (stock released), every ORDER_JOBS_INTERVAL_MINUTES.
 * - cod-auto-cancel: owner setting `codAutoCancelHours` (default OFF).
 * - courier-sync: re-reads active courier parcels not updated within COURIER_SYNC_INTERVAL_MINUTES (webhook safety net).
 * - retention: purges expired sessions/tokens, idempotency keys, abandoned guest carts, old outbox rows, every 6 h.
 */
@Injectable()
export class JobsService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(JobsService.name);
  private readonly timers = new Map<JobName, NodeJS.Timeout>();
  private stopped = false;
  private readonly owner = randomUUID();

  constructor(
    private readonly orders: OrdersService,
    private readonly retention: RetentionService,
    private readonly courier: CourierService,
    private readonly redis: RedisService,
    @Inject(appConfig.KEY) private readonly app: AppConfig,
    @Inject(ordersConfig.KEY) private readonly ordersCfg: OrdersConfig,
    @Inject(courierConfig.KEY) private readonly courierCfg: CourierConfig,
  ) {}

  onModuleInit(): void {
    if (!this.app.jobsEnabled) {
      this.logger.log("background jobs are disabled (JOBS_ENABLED=false or NODE_ENV=test)");
      return;
    }
    this.every("expire-unpaid", this.ordersCfg.jobsIntervalMs, 30_000);
    this.every("cod-auto-cancel", this.ordersCfg.jobsIntervalMs, 45_000);
    this.every("retention", RETENTION_INTERVAL_MS, 120_000);
    // Half the staleness window, so a parcel is re-read at most ~1.5 intervals after its last update.
    this.every("courier-sync", Math.max(60_000, Math.round(this.courierCfg.syncIntervalMs / 2)), 60_000);
    this.logger.log(
      `background jobs scheduled (orders every ${Math.round(this.ordersCfg.jobsIntervalMs / 60_000)} min, retention every 6 h)`,
    );
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
  }

  /** Runs a job once now (tests, ops). Returns what it did, or null when another instance holds the lock. */
  async runNow(name: JobName): Promise<unknown> {
    const lockMs = name === "retention" ? 30 * 60_000 : 4 * 60_000;
    if (!(await this.acquire(name, lockMs))) return null;
    try {
      switch (name) {
        case "expire-unpaid":
          return await this.orders.expireUnpaid();
        case "cod-auto-cancel":
          return await this.orders.autoCancelUnconfirmedCod();
        case "retention":
          return await this.retention.run();
        case "courier-sync":
          return await this.courier.syncDue();
      }
    } finally {
      await this.release(name);
    }
  }

  private every(name: JobName, intervalMs: number, firstDelayMs: number): void {
    const tick = (delay: number) => {
      const t = setTimeout(() => {
        void this.runNow(name)
          .catch((err: unknown) =>
            this.logger.error({ job: name, err: err instanceof Error ? err.message : String(err) }, "background job failed"),
          )
          .finally(() => {
            if (!this.stopped) tick(intervalMs);
          });
      }, delay);
      t.unref();
      this.timers.set(name, t);
    };
    tick(firstDelayMs);
  }

  private lockKey(name: JobName): string {
    return `${this.app.throttle.keyPrefix}job:${name}`;
  }

  private async acquire(name: JobName, ttlMs: number): Promise<boolean> {
    const client = this.redis.usable();
    if (!client) return true;
    try {
      const ok = (await client.set(this.lockKey(name), this.owner, "PX", ttlMs, "NX")) === "OK";
      this.redis.reportSuccess();
      return ok;
    } catch {
      this.redis.reportFailure();
      return true; // Redis trouble must not stop the shop's housekeeping; jobs are idempotent.
    }
  }

  private async release(name: JobName): Promise<void> {
    const client = this.redis.usable();
    if (!client) return;
    try {
      // Delete only our own lock.
      await client.eval(
        "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0",
        1,
        this.lockKey(name),
        this.owner,
      );
    } catch {
      this.redis.reportFailure();
    }
  }
}
