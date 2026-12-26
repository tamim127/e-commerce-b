import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { NextFunction, Request, Response } from "express";

export const REQUEST_ID_HEADER = "x-request-id";
/** Incoming ids are accepted only when they are short and safe to log (prevents log injection). */
const SAFE_ID = /^[A-Za-z0-9._:-]{1,128}$/;

type WithId = IncomingMessage & { id?: unknown };

/** Returns the request id, assigning one (from a safe incoming X-Request-Id or a new UUID) if needed. */
export function resolveRequestId(req: IncomingMessage, res?: ServerResponse): string {
  const r = req as WithId;
  if (typeof r.id === "string" && r.id) return r.id;
  const incoming = req.headers[REQUEST_ID_HEADER];
  const candidate = Array.isArray(incoming) ? incoming[0] : incoming;
  const id = candidate && SAFE_ID.test(candidate) ? candidate : randomUUID();
  r.id = id;
  if (res && !res.headersSent) res.setHeader("X-Request-Id", id);
  return id;
}

/** Express middleware registered first in configureApp(): sets `req.id` and the `X-Request-Id` response header. */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  resolveRequestId(req, res);
  next();
}

/** Reads the id assigned by the middleware (or assigns one). Use it in services that log or store request ids. */
export function getRequestId(req: Request | IncomingMessage): string {
  return resolveRequestId(req);
}
