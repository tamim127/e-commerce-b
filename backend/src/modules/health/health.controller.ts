import { Controller, Get, HttpStatus } from "@nestjs/common";
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { AppError, Public } from "../../common/contracts";
import { DEFAULT_MESSAGES, ErrorCode } from "../../common/error-codes";
import { PrismaService } from "../../prisma/prisma.service";

const DB_TIMEOUT_MS = 2000;

/** Served without the api/v1 prefix (see PREFIX_EXCLUDES in app.setup.ts). */
@ApiTags("health")
@Public()
@SkipThrottle()
@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Liveness: the process is up and serving HTTP. Never touches dependencies. */
  @Get()
  @ApiOkResponse({ schema: { example: { status: "ok", uptimeSeconds: 12 } } })
  live() {
    return { status: "ok", uptimeSeconds: Math.round(process.uptime()) };
  }

  /** Readiness: the database answers `SELECT 1` within 2 s. 503 NOT_READY otherwise. */
  @Get("ready")
  @ApiOkResponse({ schema: { example: { status: "ok", checks: { database: { status: "up", latencyMs: 3 } } } } })
  @ApiServiceUnavailableResponse({ description: "Database unreachable: `{ code: NOT_READY, details: { checks } }`" })
  async ready() {
    const started = Date.now();
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("database ping timed out")), DB_TIMEOUT_MS);
        }),
      ]);
      return { status: "ok", checks: { database: { status: "up", latencyMs: Date.now() - started } } };
    } catch {
      throw new AppError(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.NOT_READY, DEFAULT_MESSAGES.NOT_READY, {
        details: { checks: { database: { status: "down" } } },
      });
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
