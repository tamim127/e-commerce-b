import type { Request, Response } from "express";
import { AppError } from "../../common/contracts";
import type { IdempotencyService } from "../../common/idempotency.service";
import type { RedisService } from "../../common/redis/redis.service";
import type { AppConfig } from "../../config/app.config";
import type { OrdersConfig } from "./orders.config";
import { OrdersController } from "./orders.controller";
import type { OrdersService } from "./orders.service";

/**
 * Regression: POST /orders/track returned 500 "this.now is not a function" when the controller built
 * A03's FixedWindowLimiter (now an alias of AuthRateLimiter) with the old (limit, window, now, enabled) arguments.
 * The controller must construct its limiter and answer track() without throwing a non-AppError.
 */
describe("OrdersController.track", () => {
  const view = { orderNumber: "KB-000001-123456", total: 160, placedAt: new Date(0).toISOString() };
  const build = (limit: number, redisClient: unknown = null) => {
    const orders = { track: jest.fn().mockResolvedValue(view) } as unknown as OrdersService;
    const ctrl = new OrdersController(
      orders,
      {} as IdempotencyService,
      { trackOrderLimit: limit } as OrdersConfig,
      { throttle: { enabled: true } } as AppConfig,
      { client: redisClient, usable: () => null, reportSuccess: jest.fn(), reportFailure: jest.fn() } as unknown as RedisService,
    );
    return { ctrl, orders };
  };
  const req = { ip: "203.0.113.9" } as Request;
  const res = () => ({ setHeader: jest.fn() }) as unknown as Response & { setHeader: jest.Mock };

  it("returns the tracking view (no 500) and passes number + phone through", async () => {
    const { ctrl, orders } = build(10);
    await expect(ctrl.track({ orderNumber: view.orderNumber, phone: "01712345678" }, req, res())).resolves.toEqual(view);
    expect(orders.track).toHaveBeenCalledWith(view.orderNumber, "01712345678");
  });

  it("answers 429 RATE_LIMITED with Retry-After over the limit (memory path when Redis is not ready)", async () => {
    const { ctrl } = build(1, { status: "connecting" });
    const dto = { orderNumber: view.orderNumber, phone: "01712345678" };
    await ctrl.track(dto, req, res());
    const r = res();
    const err = await ctrl.track(dto, req, r).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).getStatus()).toBe(429);
    expect(r.setHeader).toHaveBeenCalledWith("Retry-After", expect.any(String));
  });
});
