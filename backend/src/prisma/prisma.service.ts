import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool, type PoolConfig } from "pg";
import { appConfig, type AppConfig } from "../config/app.config";
import { PrismaClient } from "../generated/prisma/client";

/** pg pool options from the validated config (pool size, wait time, idle time and server-side timeouts). */
export function buildPoolConfig(db: AppConfig["db"]): PoolConfig {
  return {
    connectionString: db.connectionString,
    max: db.max,
    connectionTimeoutMillis: db.connectionTimeoutMs,
    idleTimeoutMillis: db.idleTimeoutMs,
    // Server-side limits: a runaway query or a transaction left open cannot hold a connection forever.
    ...(db.statementTimeoutMs > 0 ? { statement_timeout: db.statementTimeoutMs } : {}),
    // Session option sent in the startup packet (no extra round trip): -c max_parallel_workers_per_gather=N.
    options: `-c max_parallel_workers_per_gather=${db.maxParallelWorkersPerGather}`,
    ...(db.idleInTransactionTimeoutMs > 0 ? { idle_in_transaction_session_timeout: db.idleInTransactionTimeoutMs } : {}),
  };
}

/**
 * Single shared Prisma client (Prisma 7 requires a driver adapter). Owned by Agent 01.
 * The pg pool is created here (not inside the adapter) so the load-shedding guard can read its queue length.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  /** Exposed for health checks and load shedding (`waitingCount` = requests queued for a connection). */
  readonly pool: Pool;

  constructor(@Inject(appConfig.KEY) cfg: AppConfig) {
    const pool = new Pool(buildPoolConfig(cfg.db));
    // An idle client erroring (e.g. the database restarted) must not crash the process.
    pool.on("error", () => undefined);
    super({ adapter: new PrismaPg(pool, { disposeExternalPool: true }) });
    this.pool = pool;
  }
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
