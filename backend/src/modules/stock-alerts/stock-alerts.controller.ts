import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { CurrentUser, OptionalAuth, RequirePermissions, type AuthenticatedUser } from "../../common/contracts";
import { AdminStockAlertsQueryDto, SubscribeStockAlertDto } from "./dto/stock-alerts.dto";
import { StockAlertsService } from "./stock-alerts.service";

/** Per client IP (`clientIp(req)` via the global ClientIpThrottlerGuard, D14/D15): 10 subscriptions per 10 minutes. */
export const STOCK_ALERT_RATE_LIMIT = { limit: 10, windowMs: 10 * 60 * 1000 } as const;

const uuid = new ParseUUIDPipe();

@ApiTags("stock-alerts")
@ApiCookieAuth("kb_session")
@Controller()
export class StockAlertsController {
  constructor(private readonly alerts: StockAlertsService) {}

  @OptionalAuth()
  @Post("products/:productId/stock-alerts")
  @HttpCode(202)
  @Header("Cache-Control", "no-store")
  @Throttle({ default: { limit: STOCK_ALERT_RATE_LIMIT.limit, ttl: STOCK_ALERT_RATE_LIMIT.windowMs } })
  @ApiOperation({
    summary: "Back-in-stock alert. Guests send `email`; signed-in customers use the account email. Idempotent; 10/10 min/IP",
  })
  subscribe(@Param("productId", uuid) productId: string, @Body() dto: SubscribeStockAlertDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.alerts.subscribe(productId, dto, user);
  }

  @Get("me/stock-alerts")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "The customer's back-in-stock alerts (account or account email)" })
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.alerts.listMine(user);
  }

  @Delete("me/stock-alerts/:id")
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id", uuid) id: string): Promise<void> {
    await this.alerts.removeMine(user, id);
  }
}

@ApiTags("admin-stock-alerts")
@ApiCookieAuth("kb_session")
@Controller("admin/stock-alerts")
export class AdminStockAlertsController {
  constructor(private readonly alerts: StockAlertsService) {}

  @Get()
  @RequirePermissions("products:read")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Back-in-stock alerts (paged; filter by status, productId)" })
  list(@Query() q: AdminStockAlertsQueryDto) {
    return this.alerts.adminList(q);
  }
}
