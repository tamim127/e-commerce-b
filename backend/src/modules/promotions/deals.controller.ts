import { Body, Controller, Delete, Get, HttpCode, Put, Req, Res } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { CurrentUser, Public, RequirePermissions, type AuthenticatedUser } from "../../common/contracts";
import { PublicCacheService } from "../../common/public-cache.service";
import { DealsService } from "./deals.service";
import { SetDailyDealDto } from "./dto/deals.dto";

@ApiTags("promotions")
@Controller("deals")
export class DealsController {
  constructor(
    private readonly deals: DealsService,
    private readonly cache: PublicCacheService,
  ) {}

  @Public()
  @Get("today")
  @ApiOperation({ summary: "Today's deal (null when none is running)" })
  async today(@Res() res: Response): Promise<void> {
    // A null body would be sent empty, so the JSON is written directly (the client reads `null`).
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
    res.status(200).json(await this.cache.wrap("deals:today", ["catalog"], 15_000, () => this.deals.today()));
  }
}

@ApiTags("admin-promotions")
@ApiCookieAuth("kb_session")
@Controller("admin/deals")
export class AdminDealsController {
  constructor(private readonly deals: DealsService) {}

  @Get("today")
  @RequirePermissions("campaigns:write")
  current() {
    return this.deals.current();
  }

  @Put("today")
  @RequirePermissions("campaigns:write")
  set(@Body() dto: SetDailyDealDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.deals.set(dto, user, req);
  }

  @Delete("today")
  @HttpCode(204)
  @RequirePermissions("campaigns:write")
  async clear(@CurrentUser() user: AuthenticatedUser, @Req() req: Request): Promise<void> {
    await this.deals.clear(user, req);
  }
}
