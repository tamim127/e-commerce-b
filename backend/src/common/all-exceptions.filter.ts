import { ArgumentsHost, Catch, HttpException, HttpStatus, Logger, type ExceptionFilter } from "@nestjs/common";
import type { Request, Response } from "express";
import { AppError } from "./contracts";
import { codeForStatus, DEFAULT_MESSAGES, ErrorCode } from "./error-codes";
import { resolveRequestId } from "./request-id";

/** The one error body shape of the API (see engineering/API_CONTRACTS.md). */
export interface ErrorBody {
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
  details?: unknown;
  requestId: string;
}

interface Normalized {
  status: number;
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
  details?: unknown;
}

const PRISMA_MAP: Record<string, { status: number; code: ErrorCode }> = {
  P2002: { status: HttpStatus.CONFLICT, code: ErrorCode.CONFLICT }, // unique constraint
  P2003: { status: HttpStatus.CONFLICT, code: ErrorCode.CONFLICT }, // foreign key constraint
  P2025: { status: HttpStatus.NOT_FOUND, code: ErrorCode.NOT_FOUND }, // record to update/delete not found
};

/** Duck-typed so it works regardless of which copy of the generated client threw it. */
export function prismaErrorCode(err: unknown): string | undefined {
  if (!(err instanceof Error) || err.name !== "PrismaClientKnownRequestError") return undefined;
  const code = (err as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

/**
 * Database saturation as seen by the app: no pool connection within DB_POOL_TIMEOUT_MS (pg "timeout exceeded when trying to
 * connect", Prisma P2024), server-side statement timeout (SQLSTATE 57014) or "too many connections" (53300). These are
 * overload, not bugs: answered 503 + Retry-After (like the load-shedding guard) so browsers, Cloudflare and the Next server
 * back off instead of treating them as an application crash.
 */
export function isDatabaseOverload(err: unknown, depth = 0): boolean {
  if (!err || typeof err !== "object" || depth > 3) return false;
  const e = err as { code?: unknown; message?: unknown; cause?: unknown; meta?: unknown };
  if (e.code === "P2024" || e.code === "57014" || e.code === "53300") return true;
  const message = typeof e.message === "string" ? e.message : "";
  if (
    /timeout exceeded when trying to connect|Timed out fetching a new connection|canceling statement due to statement timeout|too many clients already/i.test(
      message,
    )
  )
    return true;
  return isDatabaseOverload(e.cause, depth + 1);
}

/** Seconds sent in Retry-After with an overload 503 (same default as LOAD_SHED_RETRY_AFTER_S). */
export const OVERLOAD_RETRY_AFTER_S = 3;

function isBodyParserError(err: unknown): err is Error & { status: number; type: string } {
  return (
    err instanceof Error && typeof (err as { type?: unknown }).type === "string" && typeof (err as { status?: unknown }).status === "number"
  );
}

/** Maps anything thrown into status + `{ code, message, fieldErrors?, details? }`. Never leaks internals. */
export function normalizeException(exception: unknown): Normalized {
  if (exception instanceof AppError) {
    return {
      status: exception.getStatus(),
      code: exception.code,
      message: exception.message,
      fieldErrors: exception.fieldErrors,
      details: exception.details,
    };
  }
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const code = codeForStatus(status);
    // Plain Nest exceptions carry English developer messages: always replace with the Bengali default.
    return { status, code, message: DEFAULT_MESSAGES[code] };
  }
  const prismaCode = prismaErrorCode(exception);
  if (prismaCode && PRISMA_MAP[prismaCode]) {
    const { status, code } = PRISMA_MAP[prismaCode];
    return { status, code, message: DEFAULT_MESSAGES[code] };
  }
  if (isBodyParserError(exception) && exception.status >= 400 && exception.status < 500) {
    const code = exception.type === "entity.parse.failed" ? ErrorCode.BAD_REQUEST : codeForStatus(exception.status);
    return { status: exception.status, code, message: DEFAULT_MESSAGES[code] };
  }
  if (isDatabaseOverload(exception)) {
    return { status: HttpStatus.SERVICE_UNAVAILABLE, code: ErrorCode.SERVICE_UNAVAILABLE, message: DEFAULT_MESSAGES.SERVICE_UNAVAILABLE };
  }
  return { status: HttpStatus.INTERNAL_SERVER_ERROR, code: ErrorCode.INTERNAL, message: DEFAULT_MESSAGES.INTERNAL };
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger("ExceptionFilter");

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== "http") throw exception;
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const requestId = resolveRequestId(req, res);
    const n = normalizeException(exception);

    if (n.status >= 500) {
      this.logger.error(
        { err: exception instanceof Error ? exception : new Error(String(exception)), requestId, method: req.method, path: req.path },
        "Unhandled error",
      );
    }

    if (res.headersSent) return;
    const body: ErrorBody = { code: n.code, message: n.message, requestId };
    if (n.fieldErrors && Object.keys(n.fieldErrors).length) body.fieldErrors = n.fieldErrors;
    if (n.details !== undefined) body.details = n.details;
    if (n.status === HttpStatus.SERVICE_UNAVAILABLE && !res.getHeader("Retry-After")) {
      const configured = (exception as { retryAfterSeconds?: unknown }).retryAfterSeconds;
      res.setHeader("Retry-After", String(typeof configured === "number" && configured > 0 ? configured : OVERLOAD_RETRY_AFTER_S));
    }
    res.status(n.status).json(body);
  }
}
