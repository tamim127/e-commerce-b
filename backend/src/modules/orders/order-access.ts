import { HttpStatus } from "@nestjs/common";
import type { Request } from "express";
import { AppError, type AuthenticatedUser } from "../../common/contracts";
import type { PrismaService } from "../../prisma/prisma.service";
import { normalizeOrderNumber } from "./domain/order-number";
import { safeEqualHex, sha256Hex } from "./domain/security";
import { orderInclude, type OrderRow } from "./order-view";

/** Header carrying the one-time guest access token returned by `POST /orders`. */
export const ORDER_TOKEN_HEADER = "x-order-token";

/** Loose shape check before hitting the DB (also accepts imported/seeded numbers that predate the KB format). */
export const LOOKUP_PATTERN = /^[A-Z0-9][A-Z0-9-]{3,31}$/;

export const orderNotFound = () => new AppError(HttpStatus.NOT_FOUND, "NOT_FOUND", "অর্ডারটি পাওয়া যায়নি।");

export function orderTokenFrom(req: Request): string | undefined {
  const raw = req.headers[ORDER_TOKEN_HEADER];
  const v = Array.isArray(raw) ? raw[0] : raw;
  return v && v.length <= 200 ? v : undefined;
}

/** The order's owner (session) or a holder of its guest token may read it; everyone else gets 404. */
export function canAccessOrder(
  order: { userId: string | null; guestAccessTokenHash: string | null },
  user: AuthenticatedUser | undefined,
  token: string | undefined,
): boolean {
  if (user && order.userId === user.id) return true;
  if (token && order.guestAccessTokenHash) return safeEqualHex(sha256Hex(token), order.guestAccessTokenHash);
  return false;
}

export async function findAccessibleOrder(
  prisma: PrismaService,
  orderNumber: string,
  user: AuthenticatedUser | undefined,
  token: string | undefined,
): Promise<OrderRow> {
  const n = normalizeOrderNumber(orderNumber);
  if (!LOOKUP_PATTERN.test(n)) throw orderNotFound();
  const order = await prisma.order.findUnique({ where: { orderNumber: n }, include: orderInclude });
  if (!order || !canAccessOrder(order, user, token)) throw orderNotFound();
  return order;
}
