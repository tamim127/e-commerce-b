import { Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  Throttle,
  ThrottlerGuard,
  type ThrottlerModuleOptions,
  type ThrottlerRequest,
  type ThrottlerStorage,
} from "@nestjs/throttler";
import type { Request } from "express";
import { appConfig, buildAppConfig, type AppConfig } from "../config/app.config";
import { clientIp, ipRateKey } from "./client-ip";
import { IS_PUBLIC_KEY } from "./contracts/auth";
import { isInternalCatalogueRequest } from "./internal-caller";

let snapshot: AppConfig | undefined;

/** Config read lazily at request time (decorators run at import time, before ConfigModule). */
function cfg(): AppConfig {
  snapshot ??= buildAppConfig(process.env);
  return snapshot;
}

/** Test helper: forget the cached snapshot after changing process.env. */
export function resetThrottleConfigCache(): void {
  snapshot = undefined;
}

/**
 * Auth-route limit (THROTTLE_AUTH_LIMIT per THROTTLE_AUTH_TTL_MS, default 5/min/IP). Use on login, register,
 * password reset: `@AuthThrottle() @Post("login")`. Overrides the global default for that handler.
 */
export const AuthThrottle = () =>
  Throttle({
    default: {
      limit: () => cfg().throttle.auth.limit,
      ttl: () => cfg().throttle.auth.ttlMs,
    },
  });

const routeLimit = (pick: (c: AppConfig) => { limit: number; ttlMs: number }) =>
  Throttle({ default: { limit: () => pick(cfg()).limit, ttl: () => pick(cfg()).ttlMs } });

/** POST /orders: per-IP cap (THROTTLE_ORDER_LIMIT per THROTTLE_ORDER_TTL_MS). Per-phone/email caps live in the orders service. */
export const OrderThrottle = () => routeLimit((c) => c.throttle.order);
/** POST /cart/coupon: coupon-guessing limit (THROTTLE_COUPON_LIMIT per THROTTLE_COUPON_TTL_MS). */
export const CouponThrottle = () => routeLimit((c) => c.throttle.coupon);
/** POST /cart/items (THROTTLE_CART_ADD_LIMIT per THROTTLE_CART_ADD_TTL_MS). */
export const CartAddThrottle = () => routeLimit((c) => c.throttle.cartAdd);

/**
 * Global throttler guard keyed by the client IP from `clientIp(req)` (= Express `req.ip`, which honours TRUST_PROXY;
 * FS-101 / DECISION_LOG D14). Never reads X-Forwarded-For directly.
 * Internal caller (D15): public catalogue GETs from the Next server with a valid `X-Internal-Caller` and no XFF are
 * counted in a separate bucket ("internal-caller", THROTTLE_INTERNAL_LIMIT per window) instead of the server's IP.
 */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storage: ThrottlerStorage,
    reflector: Reflector,
    @Inject(appConfig.KEY) private readonly app: AppConfig,
  ) {
    super(options, storage, reflector);
  }

  protected override getTracker(req: Record<string, unknown>): Promise<string> {
    // IPv6 clients share one bucket per /64 (a subscriber can rotate through the whole prefix).
    return Promise.resolve(ipRateKey(clientIp(req as unknown as Request)));
  }

  protected override handleRequest(props: ThrottlerRequest): Promise<boolean> {
    const { context } = props;
    const req = context.switchToHttp().getRequest<Request>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]) === true;
    if (isInternalCatalogueRequest(req, this.app.throttle.internal.secret, isPublic)) {
      return super.handleRequest({
        ...props,
        limit: this.app.throttle.internal.limit,
        getTracker: () => Promise.resolve("internal-caller"),
      });
    }
    return super.handleRequest(props);
  }
}
