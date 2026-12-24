import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query, Req, Res } from "@nestjs/common";
import { ApiCookieAuth, ApiHeader, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { AppError, CurrentUser, OptionalAuth, Public, RequirePermissions, type AuthenticatedUser } from "../../common/contracts";
import { hashRequest, IdempotencyService, requireIdempotencyKey } from "../../common/idempotency.service";
import { appConfig, type AppConfig } from "../../config/app.config";
import { RedisService } from "../../common/redis/redis.service";
import { ipRateKey } from "../../common/client-ip";
import { OrderThrottle } from "../../common/throttle";
import type { Prisma } from "../../generated/prisma/client";
import { TrackOrderLimiter } from "./track-limiter";
import { CreateOrderDto } from "../checkout/dto/checkout.dto";
import {
  AdminOrderListQueryDto,
  AdminOrderStatusDto,
  AdminRefundDto,
  CancelOrderDto,
  MyOrdersQueryDto,
  TrackOrderDto,
} from "./dto/orders.dto";
import { ORDER_TOKEN_HEADER, orderTokenFrom } from "./order-access";
import { ordersConfig, type OrdersConfig } from "./orders.config";
import { OrdersAdminService } from "./orders-admin.service";
import { OrdersService } from "./orders.service";

/** Removes the one-time `accessToken` from a response before it is persisted for idempotent replays. */
export function stripGuestToken(body: Prisma.InputJsonValue): Prisma.InputJsonValue {
  if (body && typeof body === "object" && !Array.isArray(body) && "accessToken" in body) {
    const { accessToken: _dropped, ...rest } = body as Record<string, Prisma.InputJsonValue>;
    void _dropped;
    return { ...rest, accessTokenRedacted: true };
  }
  return body;
}

@ApiTags("orders")
@Controller()
export class OrdersController {
  /** 10 lookups / 10 min / IP (API_CONTRACTS). Shared via Redis when REDIS_URL is set (D11), per-process fallback otherwise. */
  private readonly trackLimiter: TrackOrderLimiter;

  constructor(
    private readonly orders: OrdersService,
    private readonly idempotency: IdempotencyService,
    @Inject(ordersConfig.KEY) cfg: OrdersConfig,
    @Inject(appConfig.KEY) app: AppConfig,
    redis: RedisService,
  ) {
    // THROTTLE_ENABLED=false (A01 AppConfig.throttle) disables it, e.g. for QA sweeps.
    this.trackLimiter = new TrackOrderLimiter(
      () => redis.usable(),
      cfg.trackOrderLimit,
      10 * 60_000,
      app.throttle.enabled,
      Date.now,
      app.throttle.keyPrefix,
      { onSuccess: () => redis.reportSuccess(), onFailure: () => redis.reportFailure() },
    );
  }

  @Post("orders")
  @OrderThrottle()
  @OptionalAuth()
  @ApiHeader({ name: "Idempotency-Key", required: true })
  @ApiOperation({ summary: "Place an order from the server cart (guest or customer). Totals are computed by the server." })
  async place(@Body() dto: CreateOrderDto, @Req() req: Request, @CurrentUser() user?: AuthenticatedUser) {
    const key = requireIdempotencyKey(req);
    const hash = hashRequest({ body: dto, userId: user?.id ?? null, cart: req.cookies?.kb_cart ? hashRequest(req.cookies.kb_cart) : null });
    const result = await this.idempotency.execute(key, "POST /orders", hash, () => this.orders.place(dto, req, user), {
      userId: user?.id ?? null,
      responseStatus: 201,
      // The guest access token is a bearer secret: it is never written to idempotency_keys (replays re-issue it, below).
      sanitize: stripGuestToken,
    });
    return this.orders.reissueRedactedGuestToken(result);
  }

  @Get("orders/:orderNumber")
  @OptionalAuth()
  @ApiHeader({ name: ORDER_TOKEN_HEADER, required: false, description: "Guest access token from POST /orders" })
  @ApiOperation({ summary: "Order detail for its owner (session) or a guest holding the access token" })
  getOne(@Param("orderNumber") orderNumber: string, @Req() req: Request, @CurrentUser() user?: AuthenticatedUser) {
    return this.orders.getAccessible(orderNumber, user, orderTokenFrom(req));
  }

  @Get("orders/:orderNumber/payment-status")
  @OptionalAuth()
  @ApiHeader({ name: ORDER_TOKEN_HEADER, required: false })
  @ApiOperation({ summary: "Payment status from the server (never from redirect parameters)" })
  paymentStatus(@Param("orderNumber") orderNumber: string, @Req() req: Request, @CurrentUser() user?: AuthenticatedUser) {
    return this.orders.paymentStatus(orderNumber, user, orderTokenFrom(req));
  }

  @Post("orders/track")
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: "Public tracking by order number + phone (rate limited, minimal data)" })
  async track(@Body() dto: TrackOrderDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    // Counted per IP before the lookup, so failed guesses use up the budget too. Keys are hashed (no IP stored in Redis).
    const retryAfter = await this.trackLimiter.hit(`track:${ipRateKey(req.ip)}`);
    if (retryAfter > 0) {
      res.setHeader("Retry-After", String(retryAfter));
      throw new AppError(429, "RATE_LIMITED", "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।", { details: { retryAfter } });
    }
    return this.orders.track(dto.orderNumber, dto.phone);
  }

  @Get("me/orders")
  @ApiCookieAuth("kb_session")
  listMine(@Query() q: MyOrdersQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.orders.listMine(user.id, q.page, q.pageSize);
  }

  @Get("me/orders/:orderNumber")
  @ApiCookieAuth("kb_session")
  getMine(@Param("orderNumber") orderNumber: string, @CurrentUser() user: AuthenticatedUser) {
    return this.orders.getMine(user.id, orderNumber);
  }

  @Post("me/orders/:orderNumber/cancel")
  @HttpCode(200)
  @OptionalAuth()
  @ApiCookieAuth("kb_session")
  @ApiHeader({ name: ORDER_TOKEN_HEADER, required: false, description: "Guest access token from POST /orders" })
  @ApiOperation({ summary: "Customer cancels own order before processing (owner session or guest token); stock + coupon released" })
  cancelMine(
    @Param("orderNumber") orderNumber: string,
    @Body() dto: CancelOrderDto,
    @Req() req: Request,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.orders.cancelByCustomer(orderNumber, user, orderTokenFrom(req), dto.reason);
  }

  @Get("me/orders/:orderNumber/invoice")
  @OptionalAuth()
  @ApiCookieAuth("kb_session")
  @ApiHeader({ name: ORDER_TOKEN_HEADER, required: false })
  @ApiOperation({ summary: "Printable invoice (amount in Bangla words, tracking URL) for the owner or guest token holder" })
  invoice(
    @Param("orderNumber") orderNumber: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    res.setHeader("Cache-Control", "private, no-store");
    return this.orders.invoiceFor(orderNumber, user, orderTokenFrom(req));
  }
}

@ApiTags("admin-orders")
@ApiCookieAuth("kb_session")
@Controller("admin/orders")
export class AdminOrdersController {
  constructor(
    private readonly admin: OrdersAdminService,
    private readonly orders: OrdersService,
  ) {}

  @Get()
  @RequirePermissions("orders:read")
  list(@Query() q: AdminOrderListQueryDto) {
    return this.admin.list(q);
  }

  @Post("expire-unpaid")
  @HttpCode(200)
  @RequirePermissions("orders:write")
  @ApiOperation({ summary: "Cancel prepaid orders whose payment window expired (releases stock)" })
  expire(@CurrentUser() user: AuthenticatedUser) {
    return this.orders.expireUnpaid(new Date(), user.id);
  }

  @Get(":orderNumber/invoice")
  @RequirePermissions("orders:read")
  @ApiOperation({ summary: "Invoice / delivery label data for staff" })
  invoice(@Param("orderNumber") orderNumber: string, @Res({ passthrough: true }) res: Response) {
    res.setHeader("Cache-Control", "private, no-store");
    return this.orders.invoiceForStaff(orderNumber);
  }

  @Get(":orderNumber")
  @RequirePermissions("orders:read")
  detail(@Param("orderNumber") orderNumber: string) {
    return this.admin.detail(orderNumber);
  }

  @Post(":orderNumber/status")
  @HttpCode(200)
  @RequirePermissions("orders:write")
  status(
    @Param("orderNumber") orderNumber: string,
    @Body() dto: AdminOrderStatusDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.admin.changeStatus(orderNumber, dto.status, dto.note, dto.restock ?? false, user.id, req);
  }

  @Post(":orderNumber/cancel")
  @HttpCode(200)
  @RequirePermissions("orders:write")
  cancel(
    @Param("orderNumber") orderNumber: string,
    @Body() dto: CancelOrderDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.admin.cancel(orderNumber, dto.reason, user.id, req);
  }

  @Post(":orderNumber/refunds")
  @HttpCode(201)
  @RequirePermissions("orders:refund")
  refund(
    @Param("orderNumber") orderNumber: string,
    @Body() dto: AdminRefundDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.admin.refund(orderNumber, dto, user.id, req);
  }
}
