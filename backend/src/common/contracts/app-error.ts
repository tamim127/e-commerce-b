import { HttpException } from "@nestjs/common";

/**
 * The one error type services throw for expected failures. The global exception filter (Agent 01)
 * serialises it as `{ code, message, fieldErrors?, requestId }`; `message` is user-safe Bengali text.
 * Codes are UPPER_SNAKE_CASE English (EMAIL_TAKEN, OUT_OF_STOCK, ...) and are the stable machine contract.
 */
export class AppError extends HttpException {
  readonly code: string;
  readonly fieldErrors?: Record<string, string>;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, options?: { fieldErrors?: Record<string, string>; details?: unknown }) {
    super({ code, message, fieldErrors: options?.fieldErrors }, status);
    this.code = code;
    this.fieldErrors = options?.fieldErrors;
    this.details = options?.details;
  }
}
