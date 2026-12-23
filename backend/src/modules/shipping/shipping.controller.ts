import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { CurrentUser, Public, RequirePermissions, type AuthenticatedUser } from "../../common/contracts";
import { CreateShippingMethodDto, UpdateShippingMethodDto } from "./dto/shipping.dto";
import { ShippingService } from "./shipping.service";

@ApiTags("shipping")
@Controller("shipping")
export class ShippingController {
  constructor(private readonly shipping: ShippingService) {}

  @Get("methods")
  @Public()
  @ApiOperation({ summary: "Active delivery methods (fees are UNCONFIRMED configuration)" })
  list() {
    return this.shipping.listActive();
  }
}

@ApiTags("admin-shipping")
@ApiCookieAuth("kb_session")
@Controller("admin/shipping-methods")
export class AdminShippingController {
  constructor(private readonly shipping: ShippingService) {}

  @Get()
  @RequirePermissions("settings:write")
  list() {
    return this.shipping.adminList();
  }

  @Get(":id")
  @RequirePermissions("settings:write")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.shipping.adminGet(id);
  }

  @Post()
  @RequirePermissions("settings:write")
  create(@Body() dto: CreateShippingMethodDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.shipping.create(dto, user.id, req);
  }

  @Patch(":id")
  @RequirePermissions("settings:write")
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateShippingMethodDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.shipping.update(id, dto, user.id, req);
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermissions("settings:write")
  async remove(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    await this.shipping.remove(id, user.id, req);
  }
}
