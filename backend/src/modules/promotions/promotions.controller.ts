import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { CurrentUser, Public, RequirePermissions, type AuthenticatedUser } from "../../common/contracts";
import { PublicCacheService } from "../../common/public-cache.service";
import { CampaignsService } from "./campaigns.service";
import { CouponService } from "./coupon.service";
import {
  CampaignsQueryDto,
  CouponsQueryDto,
  CreateCampaignDto,
  CreateCouponDto,
  UpdateCampaignDto,
  UpdateCouponDto,
} from "./dto/promotions.dto";

const uuid = new ParseUUIDPipe();

@ApiTags("promotions")
@Controller("campaigns")
export class CampaignsController {
  constructor(
    private readonly campaigns: CampaignsService,
    private readonly cache: PublicCacheService,
  ) {}

  @Public()
  @Get("active")
  @Header("Cache-Control", "public, max-age=30, stale-while-revalidate=60")
  @ApiOperation({ summary: "Running flash sale (with priced products) and banners" })
  active() {
    // 15 s: a flash sale starting or ending is visible within that time even without an admin write.
    return this.cache.wrap("campaigns:active", ["catalog"], 15_000, () => this.campaigns.active());
  }
}

@ApiTags("admin-promotions")
@ApiCookieAuth("kb_session")
@Controller("admin/coupons")
export class AdminCouponsController {
  constructor(private readonly coupons: CouponService) {}

  @Get()
  @RequirePermissions("coupons:write")
  list(@Query() q: CouponsQueryDto) {
    return this.coupons.list(q);
  }

  @Get(":id")
  @RequirePermissions("coupons:write")
  get(@Param("id", uuid) id: string) {
    return this.coupons.get(id);
  }

  @Post()
  @RequirePermissions("coupons:write")
  create(@Body() dto: CreateCouponDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.coupons.create(dto, user, req);
  }

  @Patch(":id")
  @RequirePermissions("coupons:write")
  update(@Param("id", uuid) id: string, @Body() dto: UpdateCouponDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.coupons.update(id, dto, user, req);
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermissions("coupons:write")
  async remove(@Param("id", uuid) id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request): Promise<void> {
    await this.coupons.remove(id, user, req);
  }
}

@ApiTags("admin-promotions")
@ApiCookieAuth("kb_session")
@Controller("admin/campaigns")
export class AdminCampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get()
  @RequirePermissions("campaigns:write")
  list(@Query() q: CampaignsQueryDto) {
    return this.campaigns.list(q);
  }

  @Get(":id")
  @RequirePermissions("campaigns:write")
  get(@Param("id", uuid) id: string) {
    return this.campaigns.get(id);
  }

  @Post()
  @RequirePermissions("campaigns:write")
  create(@Body() dto: CreateCampaignDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.campaigns.create(dto, user, req);
  }

  @Patch(":id")
  @RequirePermissions("campaigns:write")
  update(@Param("id", uuid) id: string, @Body() dto: UpdateCampaignDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.campaigns.update(id, dto, user, req);
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermissions("campaigns:write")
  async remove(@Param("id", uuid) id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request): Promise<void> {
    await this.campaigns.remove(id, user, req);
  }
}
