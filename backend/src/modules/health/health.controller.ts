import { Controller, Get, HttpStatus } from "@nestjs/common";
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { AppError, Public } from "../../common/contracts";
import { DEFAULT_MESSAGES, ErrorCode } from "../../common/error-codes";
import { RedisService, type RedisHealth } from "../../common/redis/redis.service";
import { PrismaService } from "../../prisma/prisma.service";

const DB_TIMEOUT_MS = 2000;
const REDIS_TIMEOUT_MS = 1000;

type DatabaseHealth = { status: "up"; latencyMs: number } | { status: "down" };

/** Served without the api/v1 prefix (see PREFIX_EXCLUDES in app.setup.ts). */
@ApiTags("health")
@Public()
@SkipThrottle()
@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /** Liveness: the process is up and serving HTTP. Never touches dependencies. */
  @Get()
  @ApiOkResponse({ schema: { example: { status: "ok", uptimeSeconds: 12 } } })
  live() {
    return { status: "ok", uptimeSeconds: Math.round(process.uptime()) };
  }

  /**
   * Readiness: the database answers `SELECT 1` within 2 s and, when REDIS_URL is configured, Redis answers PING
   * within 1 s. 503 NOT_READY otherwise. Redis without REDIS_URL is reported as `disabled` (dev/test only).
   */
  @Get("ready")
  @ApiOkResponse({
    schema: { example: { status: "ok", checks: { database: { status: "up", latencyMs: 3 }, redis: { status: "up", latencyMs: 1 } } } },
  })
  @ApiServiceUnavailableResponse({ description: "Database or configured Redis unreachable: `{ code: NOT_READY, details: { checks } }`" })
  async ready() {
    const [database, redis] = await Promise.all([this.pingDatabase(), this.redis.ping(REDIS_TIMEOUT_MS)]);
    const checks: { database: DatabaseHealth; redis: RedisHealth | { status: "down" } } = {
      database,
      // Never expose connection error text publicly.
      redis: redis.status === "down" ? { status: "down" } : redis,
    };
    if (database.status !== "up" || redis.status === "down") {
      throw new AppError(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.NOT_READY, DEFAULT_MESSAGES.NOT_READY, { details: { checks } });
    }
    return { status: "ok", checks };
  }

  private async pingDatabase(): Promise<DatabaseHealth> {
    const started = Date.now();
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("database ping timed out")), DB_TIMEOUT_MS);
        }),
      ]);
      return { status: "up", latencyMs: Date.now() - started };
    } catch {
      return { status: "down" };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
