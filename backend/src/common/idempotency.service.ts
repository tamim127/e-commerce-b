import { createHash } from "node:crypto";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import type { Request } from "express";
import { Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AppError } from "./contracts";
import { DEFAULT_MESSAGES, ErrorCode } from "./error-codes";
import { prismaErrorCode } from "./all-exceptions.filter";

export const IDEMPOTENCY_HEADER = "idempotency-key";
/** Stored responses are replayable for 24 h; after that the key may be reused. */
export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
/** An IN_PROGRESS row older than this is considered abandoned (crashed process) and can be taken over. */
export const IDEMPOTENCY_LOCK_MS = 60 * 1000;
const KEY_FORMAT = /^[A-Za-z0-9_-]{8,128}$/;

/** Canonical JSON (sorted keys, undefined dropped) so the same body always hashes the same. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? "null" : canonicalJson(v))).join(",")}]`;
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

/** SHA-256 hex of the canonical request body (pass the DTO or `req.body`). */
export function hashRequest(body: unknown): string {
  return createHash("sha256")
    .update(canonicalJson(body ?? null))
    .digest("hex");
}

/** Reads and validates the `Idempotency-Key` header; throws 400 IDEMPOTENCY_KEY_REQUIRED when missing/invalid. */
export function requireIdempotencyKey(req: Request): string {
  const raw = req.headers[IDEMPOTENCY_HEADER];
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (!key || !KEY_FORMAT.test(key)) {
    throw new AppError(HttpStatus.BAD_REQUEST, ErrorCode.IDEMPOTENCY_KEY_REQUIRED, DEFAULT_MESSAGES.IDEMPOTENCY_KEY_REQUIRED, {
      fieldErrors: { "Idempotency-Key": "৮-১২৮ অক্ষরের একটি অনন্য কী (যেমন UUID) দিন।" },
    });
  }
  return key;
}

export interface IdempotencyOptions {
  userId?: string | null;
  /** HTTP status stored with the response (informational; the controller sets the real status). Default 201. */
  responseStatus?: number;
  /**
   * Returns the body to PERSIST (the caller of the first request still gets the full result). Use it to keep secrets such as
   * a one-time access token out of the database; the replay then returns the sanitised body.
   */
  sanitize?: (body: Prisma.InputJsonValue) => Prisma.InputJsonValue;
}

/**
 * Makes a money-moving write safe to retry.
 *
 * - First call with (scope, key): claims the key (unique constraint), runs `handler`, stores its JSON result.
 * - Same key + same requestHash after completion: returns the stored result without running `handler`.
 * - Same key + different requestHash: 409 IDEMPOTENCY_CONFLICT.
 * - Same key while the first call is still running: 409 IDEMPOTENCY_IN_PROGRESS (safe under concurrency:
 *   only one caller can insert the row).
 * - If `handler` throws, the claim is released so the client may retry with the same key.
 *
 * The handler's result must be JSON-serialisable (it is replayed from the DB as parsed JSON, so Dates come
 * back as ISO strings: return the API response DTO, not Prisma models).
 */
@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(private readonly prisma: PrismaService) {}

  async execute<T>(
    key: string,
    scope: string,
    requestHash: string,
    handler: () => Promise<T>,
    options: IdempotencyOptions = {},
  ): Promise<T> {
    const claimed = await this.claim(key, scope, requestHash, options.userId ?? null);
    if (!claimed.fresh) return claimed.body as T;

    let result: T;
    try {
      result = await handler();
    } catch (err) {
      await this.prisma.idempotencyKey.delete({ where: { id: claimed.id } }).catch((e: unknown) => {
        this.logger.warn({ err: e, scope }, "Could not release idempotency key after a failed handler");
      });
      throw err;
    }

    const body = JSON.parse(JSON.stringify(result ?? null)) as Prisma.InputJsonValue;
    const stored = options.sanitize ? options.sanitize(JSON.parse(JSON.stringify(body)) as Prisma.InputJsonValue) : body;
    await this.prisma.idempotencyKey.update({
      where: { id: claimed.id },
      data: {
        status: "COMPLETED",
        responseStatus: options.responseStatus ?? 201,
        responseBody: stored ?? Prisma.JsonNull,
        lockedUntil: null,
      },
    });
    return body as T;
  }

  private async claim(
    key: string,
    scope: string,
    requestHash: string,
    userId: string | null,
  ): Promise<{ fresh: true; id: string } | { fresh: false; body: unknown }> {
    const now = Date.now();
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const row = await this.prisma.idempotencyKey.create({
          data: {
            key,
            scope,
            requestHash,
            userId,
            status: "IN_PROGRESS",
            lockedUntil: new Date(now + IDEMPOTENCY_LOCK_MS),
            expiresAt: new Date(now + IDEMPOTENCY_TTL_MS),
          },
          select: { id: true },
        });
        return { fresh: true, id: row.id };
      } catch (err) {
        if (prismaErrorCode(err) !== "P2002") throw err;
      }

      const existing = await this.prisma.idempotencyKey.findUnique({ where: { scope_key: { scope, key } } });
      if (!existing) continue; // released between our insert and read: try again
      const expired = existing.expiresAt.getTime() <= now;
      const abandoned = existing.status !== "COMPLETED" && (!existing.lockedUntil || existing.lockedUntil.getTime() <= now);
      if (expired || abandoned) {
        // Remove only the exact row we looked at (another caller may have replaced it already).
        await this.prisma.idempotencyKey.deleteMany({ where: { id: existing.id, updatedAt: existing.updatedAt } });
        continue;
      }
      if (existing.requestHash !== requestHash) {
        throw new AppError(HttpStatus.CONFLICT, ErrorCode.IDEMPOTENCY_CONFLICT, DEFAULT_MESSAGES.IDEMPOTENCY_CONFLICT);
      }
      if (existing.status === "COMPLETED") return { fresh: false, body: existing.responseBody };
      throw new AppError(HttpStatus.CONFLICT, ErrorCode.IDEMPOTENCY_IN_PROGRESS, DEFAULT_MESSAGES.IDEMPOTENCY_IN_PROGRESS);
    }
    throw new AppError(HttpStatus.CONFLICT, ErrorCode.IDEMPOTENCY_IN_PROGRESS, DEFAULT_MESSAGES.IDEMPOTENCY_IN_PROGRESS);
  }

  /** Deletes expired keys. Call from a scheduled job or ops script; returns the number removed. */
  async purgeExpired(now = new Date()): Promise<number> {
    const { count } = await this.prisma.idempotencyKey.deleteMany({ where: { expiresAt: { lte: now } } });
    return count;
  }
}
