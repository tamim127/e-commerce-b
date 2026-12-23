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
    res.status(n.status).json(body);
  }
}
